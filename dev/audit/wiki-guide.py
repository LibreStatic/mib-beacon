#!/usr/bin/env python3
"""Build and validate the browser-audit-backed Markdown wiki.

The publisher is intentionally stricter than a successful process exit from the
browser runner.  It requires schema-v3 coverage, an explicit passing entry for
every required feature/path pair, a complete route/viewport/theme matrix, and a
passing screenshot-bearing scenario for every guide workflow.

Nothing is written until a complete wiki has been generated and validated in a
staging directory.  ``publish --final`` also stages the README update and rolls
both changes back if either atomic replacement fails.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import os
import re
import shutil
import stat
import sys
import tempfile
from dataclasses import dataclass
from pathlib import Path, PurePosixPath
from typing import Any, Iterable, Mapping, Sequence
from urllib.parse import unquote, urlsplit

try:
    from PIL import Image, ImageDraw, ImageFont, ImageOps, PngImagePlugin
except ImportError as error:  # pragma: no cover - exercised only on misconfigured hosts
    raise SystemExit(
        "Pillow is required. Install it in the audit Python environment before publishing."
    ) from error


ROOT = Path(__file__).resolve().parents[2]
# The browser audit stores one report per tested commit: <COVERAGE_ROOT>/<commit>/coverage.json.
COVERAGE_ROOT = Path("docs/audits/ui-browser")
DEFAULT_WIKI = Path("docs/wiki")
DEFAULT_README = Path("README.md")

README_WIKI_TARGET = "docs/wiki/index.md"
README_QUICK_LINK = (
    "- **Browser UI guide:** "
    "[`docs/wiki/index.md`](docs/wiki/index.md)"
)

PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"
MIN_SCREENSHOT_WIDTH = 320
MIN_SCREENSHOT_HEIGHT = 200
CALLOUT_FILL = (255, 212, 0, 255)
CALLOUT_INK = (17, 17, 17, 255)
CALLOUT_HALO = (255, 255, 255, 255)

ROUTES = (
    "browse",
    "live-mibs",
    "results",
    "agents",
    "traps",
    "tools",
    "mibs",
    "settings",
)
VIEWPORTS = ("phone", "tablet", "desktop")
THEMES = ("light", "dark")

# Keep this manifest explicit.  A new browser-exposed feature must be added here
# before an audit can be used to publish documentation for it.
REQUIRED_FEATURE_MANIFEST: Mapping[str, tuple[str, ...]] = {
    "route-browse": ("matrix",),
    "route-live-mibs": ("matrix",),
    "route-query": ("matrix",),
    "route-agents": ("matrix",),
    "route-traps": ("matrix",),
    "route-tools": ("matrix",),
    "route-mib-catalog": ("matrix",),
    "route-settings": ("matrix",),
    "responsive-layout": ("matrix",),
    "theme-rendering": ("matrix",),
    "accessibility-names": ("matrix",),
    "scrolling-and-overflow": ("matrix",),
    "phone-more-navigation": ("success", "cancel"),
    "command-palette": ("success", "keyboard", "cancel"),
    "keyboard-shortcuts": ("success", "keyboard", "cancel"),
    "pane-resizing": ("success", "keyboard"),
    "packet-console": ("success", "cancel", "download"),
    "browse-search": ("success", "validation"),
    "browse-tree": ("success", "keyboard"),
    "browse-actions": ("success", "cancel"),
    "live-mibs": ("success", "validation", "cancel"),
    "query-get": ("success", "failure"),
    "query-get-next": ("success",),
    "query-get-bulk": ("success",),
    "query-walk": ("success", "cancel"),
    "query-set": ("success", "validation", "cancel"),
    "query-table-view": ("success",),
    "query-saved-work": ("success", "cancel"),
    "query-exports": ("download",),
    "agent-profiles": ("success", "validation", "cancel"),
    "agent-groups": ("success", "cancel"),
    "traps-receiver": ("success", "failure", "cancel"),
    "traps-sender": ("success", "validation", "cancel"),
    "traps-capture": ("success",),
    "traps-persistence": ("success", "cancel"),
    "traps-exports": ("download",),
    "tools-navigation": ("success",),
    "tools-graphs": ("success", "validation", "cancel", "download"),
    "tools-watches": ("success", "validation"),
    "tools-discovery": ("success", "validation", "cancel"),
    "tools-compare": ("success", "validation", "download"),
    "tools-ports": ("success", "cancel"),
    "tools-switch-map": ("success", "cancel"),
    "tools-cisco-snapshot": ("success", "cancel"),
    "tools-reachability": ("success", "failure", "cancel"),
    "monitoring-exports": ("success", "validation", "download"),
    "mib-import": ("success", "validation", "cancel"),
    "mib-workspace": ("success", "validation", "cancel", "download"),
    "settings-appearance": ("success", "validation"),
    "settings-language": ("success", "cancel"),
    "settings-runtime": ("success",),
    "settings-live-mibs": ("success", "cancel"),
    "settings-tools": ("success", "validation"),
    "settings-updates": ("success",),
    "settings-notifications": ("success", "validation"),
    "settings-layout": ("success", "cancel"),
    "settings-privacy": ("success", "cancel"),
    "settings-cache": ("success", "validation"),
    "settings-sources": ("success", "validation", "cancel"),
    "settings-transfer": ("success", "validation"),
    "settings-activity-about": ("success",),
    "settings-diagnostics": ("download",),
    "websocket-failure": ("failure",),
    "login": ("success", "failure"),
}


class WikiGuideError(RuntimeError):
    """Base class for deterministic, user-facing publication failures."""


class CoverageGateError(WikiGuideError):
    """The audit report cannot authorize publication."""


class ValidationError(WikiGuideError):
    """Generated or already-published documentation is invalid."""


@dataclass(frozen=True)
class Callout:
    """Normalized bubble and arrow-target coordinates for one numbered step."""

    bubble: tuple[float, float]
    target: tuple[float, float]


@dataclass(frozen=True)
class PageSpec:
    slug: str
    title: str
    summary: str
    scenario_id: str
    steps: tuple[str, ...]
    expected: str
    callouts: tuple[Callout, ...]


def _callouts(*coordinates: tuple[float, float, float, float]) -> tuple[Callout, ...]:
    return tuple(Callout((bx, by), (tx, ty)) for bx, by, tx, ty in coordinates)


PAGE_SPECS: tuple[PageSpec, ...] = (
    PageSpec(
        "setup",
        "Browser setup",
        "Prepare the browser runtime and the local SNMP fixture before testing network workflows.",
        "settings-all-sections",
        (
            "Open **Settings** from the main navigation.",
            "Review the runtime and connection settings used by the browser build.",
            "Confirm the localhost SNMP fixture details before starting a workflow.",
        ),
        "The browser is connected and the local fixture settings are ready for use.",
        _callouts((0.07, 0.12, 0.12, 0.24), (0.92, 0.24, 0.72, 0.30), (0.92, 0.72, 0.64, 0.63)),
    ),
    PageSpec(
        "browsing-mibs",
        "Browse OIDs and MIBs",
        "Search the catalog, inspect matching nodes, and open the selected OID.",
        "browse-search",
        (
            "Open **Browse**.",
            "Enter a name, numeric OID, or description in the search field.",
            "Select the matching node's **Open** action to inspect it in context.",
        ),
        "The selected node is visible with its name, numeric OID, and available actions.",
        _callouts((0.07, 0.12, 0.12, 0.20), (0.92, 0.15, 0.54, 0.20), (0.92, 0.58, 0.73, 0.44)),
    ),
    PageSpec(
        "live-mibs",
        "Use Live MIBs",
        "Choose an agent, select a scope, and inspect continuously refreshed values.",
        "live-mibs-scan",
        (
            "Open **Live MIBs**.",
            "Select an existing agent, or use **New profile** when no target is configured.",
            "Choose the MIB scope and start the live view.",
        ),
        "A clear prerequisite prompt or a live value grid remains fully reachable.",
        _callouts((0.08, 0.12, 0.15, 0.20), (0.91, 0.20, 0.72, 0.28), (0.91, 0.72, 0.65, 0.58)),
    ),
    PageSpec(
        "agents",
        "Manage agent profiles",
        "Create reusable SNMP connection profiles and correct validation errors in place.",
        "agent-profile-success",
        (
            "Open **Agents** and select **New profile**.",
            "Enter the profile name, host, port, SNMP version, and credentials.",
            "Save the profile; correct any highlighted required field before retrying.",
        ),
        "A valid profile is available to dependent workflows without leaving the page.",
        _callouts((0.08, 0.12, 0.20, 0.20), (0.91, 0.26, 0.56, 0.36), (0.91, 0.76, 0.68, 0.72)),
    ),
    PageSpec(
        "queries",
        "Run SNMP queries",
        "Execute an operation against the local fixture and inspect returned varbinds.",
        "query-read-operations",
        (
            "Open **Operation** and enter the host, port, credentials, and OID.",
            "Choose **Get** (or another supported operation) and run it.",
            "Inspect the returned varbinds and use their row actions when needed.",
        ),
        "The result pane reports the completed operation and its returned varbinds.",
        _callouts((0.08, 0.13, 0.38, 0.27), (0.91, 0.30, 0.67, 0.34), (0.91, 0.76, 0.60, 0.66)),
    ),
    PageSpec(
        "traps",
        "Receive and send traps",
        "Use the receiver and composer while keeping destination and OID validation visible.",
        "trap-sender-capture",
        (
            "Open **Traps**, then choose the receive or send workflow.",
            "For sending, select **Compose trap** and enter the destination and trap OID.",
            "Add varbinds as needed, then send after all validation messages are resolved.",
        ),
        "The receiver state or composed notification is shown with actionable validation.",
        _callouts((0.08, 0.13, 0.20, 0.21), (0.91, 0.28, 0.61, 0.35), (0.91, 0.77, 0.68, 0.70)),
    ),
    PageSpec(
        "tools",
        "Use network tools",
        "Open a focused tool, supply its target inputs, and inspect or export its result.",
        "tools-discovery-success",
        (
            "Open **Tools** and choose the required tool, such as **Discovery**.",
            "Enter the target range and the applicable profile or ad-hoc credentials.",
            "Start the operation and inspect the result or save the discovered agent.",
        ),
        "The selected tool finishes with a reachable result and its supported follow-up actions.",
        _callouts((0.08, 0.13, 0.18, 0.20), (0.91, 0.30, 0.58, 0.38), (0.91, 0.77, 0.66, 0.68)),
    ),
    PageSpec(
        "settings",
        "Configure Settings",
        "Change appearance and runtime preferences and verify that the selected value persists.",
        "settings-appearance-validation",
        (
            "Open **Settings** and locate **Appearance & accessibility**.",
            "Choose the light, dark, or system theme.",
            "Navigate away and return to confirm that the preference remains selected.",
        ),
        "The chosen theme is applied immediately and persists for later browser sessions.",
        _callouts((0.08, 0.13, 0.28, 0.22), (0.91, 0.33, 0.59, 0.38), (0.91, 0.78, 0.66, 0.65)),
    ),
    PageSpec(
        "responsive-navigation",
        "Navigate on phone and tablet",
        "Reach compact destinations through More and keep long views accessible by scrolling.",
        "phone-more-success",
        (
            "On a phone-sized viewport, select the **More** tab.",
            "Choose **Live MIBs**, **Agent profiles**, **MIBs**, or **Settings**.",
            "Scroll the destination view when its controls extend beyond the viewport.",
        ),
        "Every compact destination and required control remains reachable without horizontal overflow.",
        _callouts((0.13, 0.87, 0.82, 0.92), (0.87, 0.20, 0.62, 0.47), (0.87, 0.72, 0.58, 0.76)),
    ),
    PageSpec(
        "troubleshooting",
        "Troubleshoot browser workflows",
        "Use inline diagnostics first, then verify the local fixture and WebSocket connection.",
        "mib-import-validation",
        (
            "Reproduce the problem from the same route and keep the validation message visible.",
            "For MIB imports, review parser diagnostics and correct the highlighted source text.",
            "If network workflows still fail, verify the localhost fixture and browser WebSocket service.",
        ),
        "Validation remains actionable; unexpected console, network, or WebSocket failures require a new audit finding.",
        _callouts((0.08, 0.13, 0.48, 0.30), (0.91, 0.38, 0.58, 0.50), (0.91, 0.78, 0.63, 0.70)),
    ),
)


@dataclass(frozen=True)
class CoverageState:
    path: Path
    data: Mapping[str, Any]
    scenarios: Mapping[str, Mapping[str, Any]]
    sha256: str

    @property
    def audit_dir(self) -> Path:
        return self.path.parent


@dataclass(frozen=True)
class BuildResult:
    page_count: int
    asset_count: int
    files: tuple[str, ...]


@dataclass(frozen=True)
class MarkdownDocument:
    logical_path: Path
    physical_path: Path
    content: str


def _sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _json_object(path: Path) -> Mapping[str, Any]:
    try:
        value = json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError as error:
        raise CoverageGateError(f"coverage file does not exist: {path}") from error
    except (OSError, UnicodeError, json.JSONDecodeError) as error:
        raise CoverageGateError(f"cannot read coverage JSON {path}: {error}") from error
    if not isinstance(value, dict):
        raise CoverageGateError("coverage.json must contain a JSON object")
    return value


def required_matrix_scenario_ids() -> tuple[str, ...]:
    return tuple(
        f"route-{route}-{viewport}-{theme}"
        for viewport in VIEWPORTS
        for theme in THEMES
        for route in ROUTES
    )


def required_workflow_scenario_ids() -> tuple[str, ...]:
    return tuple(spec.scenario_id for spec in PAGE_SPECS)


def validate_coverage_gate(path: Path) -> CoverageState:
    """Require a complete, explicit browser audit before publication."""

    path = path.resolve()
    data = _json_object(path)
    errors: list[str] = []

    schema = data.get("schemaVersion")
    if not isinstance(schema, int) or schema < 3:
        errors.append("schemaVersion must be 3 or newer")
    if data.get("status") != "pass":
        errors.append(f"overall status is {data.get('status')!r}, not 'pass'")
    if data.get("firstDefect") is not None:
        errors.append("firstDefect must be null")
    for key in ("defects", "fixtureBlocks", "coverageGaps"):
        value = data.get(key)
        if not isinstance(value, list):
            errors.append(f"{key} must be an explicit JSON array")
        elif value:
            errors.append(f"{key} is not empty")
    if not isinstance(data.get("planFingerprint"), str) or not re.fullmatch(
        r"[0-9a-f]{64}", str(data.get("planFingerprint", ""))
    ):
        errors.append("planFingerprint must be an explicit SHA-256 hex digest")

    raw_scenarios = data.get("scenarios")
    scenario_map: dict[str, Mapping[str, Any]] = {}
    if not isinstance(raw_scenarios, list) or not raw_scenarios:
        errors.append("scenarios must be a non-empty JSON array")
        raw_scenarios = []
    for index, scenario in enumerate(raw_scenarios):
        if not isinstance(scenario, dict):
            errors.append(f"scenarios[{index}] is not an object")
            continue
        scenario_id = scenario.get("id")
        if not isinstance(scenario_id, str) or not scenario_id:
            errors.append(f"scenarios[{index}] has no non-empty id")
            continue
        if scenario_id in scenario_map:
            errors.append(f"duplicate scenario id: {scenario_id}")
            continue
        scenario_map[scenario_id] = scenario
        if scenario.get("status") != "pass":
            errors.append(f"scenario {scenario_id!r} is not an explicit pass")

    planned_count = data.get("plannedScenarioCount")
    if not isinstance(planned_count, int) or planned_count != len(raw_scenarios):
        errors.append(
            "plannedScenarioCount must equal the number of explicit scenario entries"
        )

    feature_coverage = data.get("featureCoverage")
    if not isinstance(feature_coverage, dict):
        errors.append("featureCoverage must be an explicit JSON object")
        feature_coverage = {}
    for feature, required_paths in REQUIRED_FEATURE_MANIFEST.items():
        feature_entry = feature_coverage.get(feature)
        paths = feature_entry.get("paths") if isinstance(feature_entry, dict) else None
        if not isinstance(paths, dict):
            errors.append(f"missing featureCoverage entry for {feature}")
            continue
        for path_kind in required_paths:
            path_entry = paths.get(path_kind)
            label = f"{feature}/{path_kind}"
            if not isinstance(path_entry, dict):
                errors.append(f"missing required feature path {label}")
                continue
            if path_entry.get("status") != "pass":
                errors.append(f"required feature path {label} is not an explicit pass")
            planned = path_entry.get("plannedScenarios")
            statuses = path_entry.get("scenarioStatuses")
            if not isinstance(planned, list) or not planned or not all(
                isinstance(item, str) and item for item in planned
            ):
                errors.append(f"required feature path {label} has no planned scenarios")
                continue
            if not isinstance(statuses, list) or len(statuses) != len(planned) or any(
                status != "pass" for status in statuses
            ):
                errors.append(f"required feature path {label} lacks explicit pass statuses")
            for scenario_id in planned:
                scenario = scenario_map.get(scenario_id)
                if scenario is None or scenario.get("status") != "pass":
                    errors.append(
                        f"required feature path {label} references non-passing scenario {scenario_id!r}"
                    )

    matrix_coverage = data.get("matrixCoverage")
    if not isinstance(matrix_coverage, dict):
        errors.append("matrixCoverage must be an explicit JSON object")
        matrix_coverage = {}
    for route in ROUTES:
        route_entry = matrix_coverage.get(route)
        if not isinstance(route_entry, dict):
            errors.append(f"matrixCoverage is missing route {route!r}")
            continue
        for viewport in VIEWPORTS:
            for theme in THEMES:
                cell = f"{viewport}/{theme}"
                if route_entry.get(cell) != "pass":
                    errors.append(f"matrix cell {route}/{cell} is not an explicit pass")

    for scenario_id in required_matrix_scenario_ids():
        scenario = scenario_map.get(scenario_id)
        if scenario is None or scenario.get("status") != "pass":
            errors.append(f"required matrix scenario {scenario_id!r} is not an explicit pass")

    for scenario_id in required_workflow_scenario_ids():
        scenario = scenario_map.get(scenario_id)
        if scenario is None or scenario.get("status") != "pass":
            errors.append(f"wiki workflow scenario {scenario_id!r} is not an explicit pass")
            continue
        evidence = scenario.get("evidence")
        if not isinstance(evidence, dict) or not isinstance(evidence.get("screenshot"), str):
            errors.append(f"wiki workflow scenario {scenario_id!r} has no screenshot evidence")

    if errors:
        rendered = "\n".join(f"- {message}" for message in sorted(set(errors)))
        raise CoverageGateError(f"browser audit does not authorize wiki publication:\n{rendered}")
    return CoverageState(path, data, scenario_map, _sha256(path))


def _safe_evidence_path(state: CoverageState, scenario_id: str) -> tuple[str, Path]:
    scenario = state.scenarios[scenario_id]
    evidence = scenario.get("evidence")
    assert isinstance(evidence, dict)  # guaranteed by validate_coverage_gate
    raw_relative = evidence.get("screenshot")
    assert isinstance(raw_relative, str)
    posix = PurePosixPath(raw_relative)
    if posix.is_absolute() or not posix.parts or ".." in posix.parts:
        raise ValidationError(
            f"scenario {scenario_id!r} has an unsafe screenshot path: {raw_relative!r}"
        )
    audit_dir = state.audit_dir.resolve()
    raw_dir = (audit_dir / "raw").resolve()
    source = (audit_dir / Path(*posix.parts)).resolve()
    if not source.is_relative_to(raw_dir):
        raise ValidationError(
            f"scenario {scenario_id!r} screenshot is outside raw audit evidence"
        )
    if source.is_symlink() or not source.is_file():
        raise ValidationError(
            f"scenario {scenario_id!r} screenshot evidence does not exist: {source}"
        )
    return posix.as_posix(), source


def _inspect_image(
    path: Path,
    *,
    require_png: bool = False,
    minimum: tuple[int, int] = (1, 1),
) -> tuple[int, int, str, Mapping[str, Any]]:
    try:
        signature = path.read_bytes()[:16]
    except OSError as error:
        raise ValidationError(f"cannot read image {path}: {error}") from error
    if require_png and not signature.startswith(PNG_SIGNATURE):
        raise ValidationError(f"image does not have a PNG signature: {path}")
    try:
        with Image.open(path) as probe:
            image_format = probe.format or ""
            width, height = probe.size
            info = dict(probe.info)
            probe.verify()
        with Image.open(path) as decoded:
            decoded.load()
    except Exception as error:
        raise ValidationError(f"invalid image {path}: {error}") from error
    if require_png and image_format != "PNG":
        raise ValidationError(f"image is not decoded as PNG: {path}")
    if width < minimum[0] or height < minimum[1]:
        raise ValidationError(
            f"image {path} is {width}x{height}; minimum is {minimum[0]}x{minimum[1]}"
        )
    return width, height, image_format, info


def _relative_luminance(color: tuple[int, int, int, int]) -> float:
    channels = []
    for value in color[:3]:
        normalized = value / 255
        channels.append(
            normalized / 12.92
            if normalized <= 0.04045
            else ((normalized + 0.055) / 1.055) ** 2.4
        )
    return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2]


def _contrast_ratio(
    first: tuple[int, int, int, int], second: tuple[int, int, int, int]
) -> float:
    lighter, darker = sorted(
        (_relative_luminance(first), _relative_luminance(second)), reverse=True
    )
    return (lighter + 0.05) / (darker + 0.05)


def _font(size: int) -> ImageFont.ImageFont | ImageFont.FreeTypeFont:
    try:
        return ImageFont.truetype("DejaVuSans-Bold.ttf", size=size)
    except OSError:  # Pillow installations without the bundled DejaVu font
        return ImageFont.load_default(size=max(10, size))


def _pixel(point: tuple[float, float], width: int, height: int) -> tuple[float, float]:
    x, y = point
    if not (0 <= x <= 1 and 0 <= y <= 1):
        raise ValidationError(f"callout coordinate must be normalized: {point!r}")
    return x * width, y * height


def _arrow_head(
    end: tuple[float, float], start: tuple[float, float], length: float, spread: float
) -> tuple[tuple[float, float], tuple[float, float], tuple[float, float]]:
    dx, dy = end[0] - start[0], end[1] - start[1]
    distance = math.hypot(dx, dy) or 1
    ux, uy = dx / distance, dy / distance
    px, py = -uy, ux
    base_x, base_y = end[0] - ux * length, end[1] - uy * length
    return (
        end,
        (base_x + px * spread, base_y + py * spread),
        (base_x - px * spread, base_y - py * spread),
    )


def annotate_screenshot(source: Path, target: Path, spec: PageSpec) -> tuple[int, int]:
    """Write a deterministic PNG with one high-contrast arrow/bubble per step."""

    if len(spec.steps) != len(spec.callouts) or not spec.steps:
        raise ValidationError(f"{spec.slug} must define exactly one callout per step")
    if _contrast_ratio(CALLOUT_FILL, CALLOUT_INK) < 7:
        raise ValidationError("configured callout colors are not high contrast")
    width, height, _format, _info = _inspect_image(
        source,
        require_png=True,
        minimum=(MIN_SCREENSHOT_WIDTH, MIN_SCREENSHOT_HEIGHT),
    )
    with Image.open(source) as opened:
        canvas = ImageOps.exif_transpose(opened).convert("RGBA")

    draw = ImageDraw.Draw(canvas)
    scale = max(1, min(width, height) / 700)
    radius = max(18, min(40, int(24 * scale)))
    outer_line = max(7, int(9 * scale))
    inner_line = max(3, int(4 * scale))
    font = _font(max(16, int(radius * 1.08)))

    for number, callout in enumerate(spec.callouts, 1):
        bubble = _pixel(callout.bubble, width, height)
        target_point = _pixel(callout.target, width, height)
        draw.line((bubble, target_point), fill=CALLOUT_INK, width=outer_line)
        draw.line((bubble, target_point), fill=CALLOUT_HALO, width=inner_line)
        outer_head = _arrow_head(
            target_point, bubble, max(22, radius * 1.15), max(11, radius * 0.62)
        )
        inner_head = _arrow_head(
            target_point, bubble, max(15, radius * 0.82), max(7, radius * 0.38)
        )
        draw.polygon(outer_head, fill=CALLOUT_INK)
        draw.polygon(inner_head, fill=CALLOUT_HALO)

        box = (
            bubble[0] - radius,
            bubble[1] - radius,
            bubble[0] + radius,
            bubble[1] + radius,
        )
        draw.ellipse(box, fill=CALLOUT_FILL, outline=CALLOUT_INK, width=max(3, radius // 7))
        label = str(number)
        text_box = draw.textbbox((0, 0), label, font=font, stroke_width=0)
        text_width = text_box[2] - text_box[0]
        text_height = text_box[3] - text_box[1]
        draw.text(
            (
                bubble[0] - text_width / 2 - text_box[0],
                bubble[1] - text_height / 2 - text_box[1],
            ),
            label,
            font=font,
            fill=CALLOUT_INK,
        )

    png_info = PngImagePlugin.PngInfo()
    png_info.add_text("wiki-guide-page", spec.slug)
    png_info.add_text("wiki-guide-scenario", spec.scenario_id)
    png_info.add_text(
        "wiki-guide-callouts", ",".join(str(index) for index in range(1, len(spec.steps) + 1))
    )
    target.parent.mkdir(parents=True, exist_ok=True)
    temporary = target.with_name(f".{target.name}.tmp")
    try:
        canvas.save(
            temporary,
            format="PNG",
            pnginfo=png_info,
            optimize=False,
            compress_level=9,
        )
        os.chmod(temporary, 0o644)
        os.replace(temporary, target)
    finally:
        temporary.unlink(missing_ok=True)
    return width, height


def _page_markdown(spec: PageSpec) -> str:
    numbered_steps = "\n".join(
        f"{index}. {step}" for index, step in enumerate(spec.steps, 1)
    )
    return "\n".join(
        (
            "<!-- Generated by dev/audit/wiki-guide.py. -->",
            f"# {spec.title}",
            "",
            spec.summary,
            "",
            f"![Numbered {spec.title} workflow](assets/{spec.slug}.png)",
            "",
            f"The screenshot callouts **1–{len(spec.steps)}** match the steps below.",
            "",
            "## Steps",
            "",
            numbered_steps,
            "",
            "## Expected result",
            "",
            spec.expected,
            "",
            "## Related",
            "",
            "- [Browser UI guide index](index.md)",
            "- [Troubleshooting](troubleshooting.md)",
            "",
        )
    )


def _index_markdown(state: CoverageState) -> str:
    links = "\n".join(
        f"- [{spec.title}]({spec.slug}.md) — {spec.summary}" for spec in PAGE_SPECS
    )
    tested_commit = state.data.get("testedCommit")
    attestation = (
        f"`{tested_commit}`" if isinstance(tested_commit, str) and tested_commit else "the recorded audit revision"
    )
    return "\n".join(
        (
            "<!-- Generated by dev/audit/wiki-guide.py. -->",
            "# Browser UI guide",
            "",
            "This guide documents the browser-exposed MIB Beacon workflows that passed the complete UI audit.",
            "",
            f"Publication was gated by the passing browser audit for {attestation}.",
            "",
            "## Guide pages",
            "",
            links,
            "",
            "## Conventions",
            "",
            "- Numbered screenshot callouts match the numbered steps on each page.",
            "- Browser instructions apply to phone, tablet, and desktop layouts in light and dark themes.",
            "- Electron and native mobile behavior is outside this browser guide.",
            "",
        )
    )


def _write_text(path: Path, content: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content, encoding="utf-8", newline="\n")
    os.chmod(path, 0o644)


def build_wiki(stage: Path, state: CoverageState) -> BuildResult:
    """Generate a complete wiki tree in a new, empty staging directory."""

    if stage.exists() and any(stage.iterdir()):
        raise ValidationError(f"staging directory is not empty: {stage}")
    stage.mkdir(parents=True, exist_ok=True)
    assets = stage / "assets"
    assets.mkdir()
    manifest_pages: list[dict[str, Any]] = []

    for spec in PAGE_SPECS:
        source_relative, source = _safe_evidence_path(state, spec.scenario_id)
        target = assets / f"{spec.slug}.png"
        width, height = annotate_screenshot(source, target, spec)
        _write_text(stage / f"{spec.slug}.md", _page_markdown(spec))
        manifest_pages.append(
            {
                "asset": f"assets/{spec.slug}.png",
                "assetSha256": _sha256(target),
                "callouts": list(range(1, len(spec.steps) + 1)),
                "height": height,
                "page": f"{spec.slug}.md",
                "scenario": spec.scenario_id,
                "sourceEvidence": source_relative,
                "sourceSha256": _sha256(source),
                "width": width,
            }
        )

    _write_text(stage / "index.md", _index_markdown(state))
    manifest = {
        "coverageSha256": state.sha256,
        "pages": manifest_pages,
        "schemaVersion": 1,
    }
    _write_text(
        assets / "manifest.json",
        json.dumps(manifest, indent=2, sort_keys=True, ensure_ascii=False) + "\n",
    )
    files = tuple(
        sorted(path.relative_to(stage).as_posix() for path in stage.rglob("*") if path.is_file())
    )
    return BuildResult(len(PAGE_SPECS) + 1, len(PAGE_SPECS), files)


FENCED_CODE_RE = re.compile(r"^\s*(```|~~~)")
INLINE_LINK_RE = re.compile(
    r"(?P<image>!)?\[[^\]]*\]\(\s*(?P<target><[^>]+>|[^\s)]+)(?:\s+[^)]*)?\)"
)
REFERENCE_TARGET_RE = re.compile(r"^\s*\[[^\]]+\]:\s*(?P<target><[^>]+>|\S+)", re.M)
HEADING_RE = re.compile(r"^\s{0,3}#{1,6}\s+(.+?)\s*#*\s*$", re.M)


def _without_fenced_code(markdown: str) -> str:
    visible: list[str] = []
    fence: str | None = None
    for line in markdown.splitlines():
        marker = FENCED_CODE_RE.match(line)
        if marker:
            token = marker.group(1)
            if fence is None:
                fence = token
            elif token == fence:
                fence = None
            visible.append("")
        elif fence is None:
            visible.append(line)
        else:
            visible.append("")
    return "\n".join(visible)


def _markdown_targets(markdown: str) -> Iterable[tuple[bool, str]]:
    visible = _without_fenced_code(markdown)
    for match in INLINE_LINK_RE.finditer(visible):
        target = match.group("target")
        yield bool(match.group("image")), target[1:-1] if target.startswith("<") else target
    for match in REFERENCE_TARGET_RE.finditer(visible):
        target = match.group("target")
        yield False, target[1:-1] if target.startswith("<") else target


def _heading_slug(value: str) -> str:
    value = re.sub(r"!??\[([^\]]+)\]\([^)]*\)", r"\1", value)
    value = re.sub(r"[`*_~]", "", value).strip().lower()
    value = re.sub(r"[^\w\- ]", "", value, flags=re.UNICODE)
    return re.sub(r"[\s\-]+", "-", value).strip("-")


def _anchors(markdown: str) -> set[str]:
    anchors: set[str] = set()
    counts: dict[str, int] = {}
    for heading in HEADING_RE.findall(_without_fenced_code(markdown)):
        base = _heading_slug(heading)
        count = counts.get(base, 0)
        counts[base] = count + 1
        anchors.add(base if count == 0 else f"{base}-{count}")
    return anchors


def _logical_to_physical(logical: Path, logical_wiki: Path, physical_wiki: Path) -> Path:
    if logical == logical_wiki or logical.is_relative_to(logical_wiki):
        return physical_wiki / logical.relative_to(logical_wiki)
    return logical


def _read_document_content(
    logical: Path,
    physical: Path,
    documents: Mapping[Path, MarkdownDocument],
) -> str:
    existing = documents.get(logical)
    if existing is not None:
        return existing.content
    try:
        return physical.read_text(encoding="utf-8")
    except (OSError, UnicodeError) as error:
        raise ValidationError(f"cannot read linked Markdown file {physical}: {error}") from error


def _validate_markdown_documents(
    root: Path,
    logical_wiki: Path,
    physical_wiki: Path,
    documents: Sequence[MarkdownDocument],
) -> None:
    document_map = {document.logical_path: document for document in documents}
    failures: list[str] = []
    checked_images: set[Path] = set()
    root = root.resolve()

    for document in documents:
        for is_image, raw_target in _markdown_targets(document.content):
            parsed = urlsplit(raw_target)
            if parsed.scheme or parsed.netloc:
                continue
            decoded_path = unquote(parsed.path)
            if decoded_path.startswith("/"):
                failures.append(f"{document.logical_path}: absolute local target {raw_target!r}")
                continue
            logical_target = (
                document.logical_path
                if not decoded_path
                else (document.logical_path.parent / decoded_path)
            ).resolve()
            if not logical_target.is_relative_to(root):
                failures.append(f"{document.logical_path}: target escapes repository: {raw_target!r}")
                continue
            physical_target = _logical_to_physical(logical_target, logical_wiki, physical_wiki)
            if physical_target.is_symlink() or not physical_target.exists():
                failures.append(f"{document.logical_path}: missing local target {raw_target!r}")
                continue
            if parsed.fragment:
                if not physical_target.is_file() or physical_target.suffix.lower() != ".md":
                    failures.append(
                        f"{document.logical_path}: fragment target is not Markdown: {raw_target!r}"
                    )
                else:
                    target_content = _read_document_content(
                        logical_target, physical_target, document_map
                    )
                    fragment = unquote(parsed.fragment).lower()
                    if fragment not in _anchors(target_content):
                        failures.append(
                            f"{document.logical_path}: missing heading fragment {raw_target!r}"
                        )
            if is_image and physical_target not in checked_images:
                checked_images.add(physical_target)
                try:
                    _inspect_image(physical_target)
                except ValidationError as error:
                    failures.append(f"{document.logical_path}: {error}")

    if failures:
        raise ValidationError(
            "local Markdown validation failed:\n"
            + "\n".join(f"- {failure}" for failure in sorted(set(failures)))
        )


def _ordered_steps(markdown: str) -> tuple[int, ...]:
    match = re.search(r"^## Steps\s*$\n(?P<body>.*?)(?=^##\s|\Z)", markdown, re.M | re.S)
    if not match:
        return ()
    return tuple(
        int(number)
        for number in re.findall(r"^\s*(\d+)\.\s+", match.group("body"), re.M)
    )


def _expected_wiki_files() -> set[str]:
    expected = {"index.md", "assets/manifest.json"}
    for spec in PAGE_SPECS:
        expected.add(f"{spec.slug}.md")
        expected.add(f"assets/{spec.slug}.png")
    return expected


def _quick_links_bounds(lines: Sequence[str]) -> tuple[int, int]:
    starts = [index for index, line in enumerate(lines) if re.fullmatch(r"##\s+Quick links\s*", line, re.I)]
    if len(starts) != 1:
        raise ValidationError("README must contain exactly one '## Quick links' section")
    start = starts[0]
    end = next(
        (index for index in range(start + 1, len(lines)) if re.match(r"^##\s+", lines[index])),
        len(lines),
    )
    return start, end


def render_final_readme(content: str) -> str:
    """Return an idempotent README with one canonical wiki Quick link."""

    lines = content.splitlines()
    start, end = _quick_links_bounds(lines)
    for index, line in enumerate(lines):
        if README_WIKI_TARGET in line and not start < index < end:
            raise ValidationError(
                "README already references docs/wiki/index.md outside Quick links"
            )
    section = [line for line in lines[start + 1 : end] if README_WIKI_TARGET not in line]
    while section and not section[-1].strip():
        section.pop()
    insertion = next(
        (index for index, line in enumerate(section) if re.match(r"^- \*\*License:\*\*", line)),
        len(section),
    )
    section.insert(insertion, README_QUICK_LINK)
    section.append("")
    rendered_lines = [*lines[: start + 1], *section, *lines[end:]]
    rendered = "\n".join(rendered_lines).rstrip() + "\n"
    validate_readme_quick_link(rendered)
    return rendered


def validate_readme_quick_link(content: str) -> None:
    lines = content.splitlines()
    start, end = _quick_links_bounds(lines)
    matching_lines = [index for index, line in enumerate(lines) if line == README_QUICK_LINK]
    if len(matching_lines) != 1 or not start < matching_lines[0] < end:
        raise ValidationError(
            "README must contain exactly one canonical browser guide entry in Quick links"
        )
    destinations = [
        target
        for _is_image, target in _markdown_targets(content)
        if urlsplit(target).path == README_WIKI_TARGET
    ]
    if len(destinations) != 1:
        raise ValidationError(
            "README must link to docs/wiki/index.md exactly once"
        )
    if any(
        README_WIKI_TARGET in line and index != matching_lines[0]
        for index, line in enumerate(lines)
    ):
        raise ValidationError(
            "README contains an additional docs/wiki/index.md reference"
        )


def validate_wiki(
    root: Path,
    wiki: Path,
    state: CoverageState,
    *,
    final: bool = False,
    readme: Path | None = None,
    readme_content: str | None = None,
) -> BuildResult:
    """Validate the staged or published wiki and optionally the final README."""

    root = root.resolve()
    wiki = wiki.resolve()
    logical_wiki = (root / DEFAULT_WIKI).resolve() if wiki.name.startswith("wiki-guide-") else wiki
    # Callers staging under an arbitrary temporary name pass a path outside the
    # repository; its logical publication location is always docs/wiki.
    if not wiki.is_relative_to(root):
        logical_wiki = (root / DEFAULT_WIKI).resolve()
    if wiki.is_symlink() or not wiki.is_dir():
        raise ValidationError(f"wiki directory does not exist or is a symlink: {wiki}")

    actual_files = {
        path.relative_to(wiki).as_posix() for path in wiki.rglob("*") if path.is_file()
    }
    expected_files = _expected_wiki_files()
    if actual_files != expected_files:
        missing = sorted(expected_files - actual_files)
        unexpected = sorted(actual_files - expected_files)
        raise ValidationError(
            f"wiki file set mismatch; missing={missing!r}, unexpected={unexpected!r}"
        )
    if any(path.is_symlink() for path in wiki.rglob("*")):
        raise ValidationError("wiki staging tree must not contain symlinks")

    try:
        manifest = json.loads((wiki / "assets/manifest.json").read_text(encoding="utf-8"))
    except (OSError, UnicodeError, json.JSONDecodeError) as error:
        raise ValidationError(f"invalid wiki asset manifest: {error}") from error
    if not isinstance(manifest, dict) or manifest.get("schemaVersion") != 1:
        raise ValidationError("wiki asset manifest must use schemaVersion 1")
    if manifest.get("coverageSha256") != state.sha256:
        raise ValidationError("wiki asset manifest does not match coverage.json")
    manifest_pages = manifest.get("pages")
    if not isinstance(manifest_pages, list) or len(manifest_pages) != len(PAGE_SPECS):
        raise ValidationError("wiki asset manifest does not contain every workflow page")
    manifest_by_page = {
        entry.get("page"): entry for entry in manifest_pages if isinstance(entry, dict)
    }

    documents: list[MarkdownDocument] = []
    failures: list[str] = []
    for path in sorted(wiki.glob("*.md")):
        content = path.read_text(encoding="utf-8")
        logical = logical_wiki / path.relative_to(wiki)
        documents.append(MarkdownDocument(logical.resolve(), path.resolve(), content))

    for spec in PAGE_SPECS:
        page_name = f"{spec.slug}.md"
        page = wiki / page_name
        asset = wiki / "assets" / f"{spec.slug}.png"
        entry = manifest_by_page.get(page_name)
        if not isinstance(entry, dict):
            failures.append(f"manifest is missing {page_name}")
            continue
        expected_numbers = tuple(range(1, len(spec.steps) + 1))
        markdown = page.read_text(encoding="utf-8")
        if _ordered_steps(markdown) != expected_numbers:
            failures.append(f"{page_name} steps are not contiguous {expected_numbers!r}")
        if f"](assets/{spec.slug}.png)" not in markdown:
            failures.append(f"{page_name} does not reference its workflow image")
        try:
            width, height, _format, info = _inspect_image(
                asset,
                require_png=True,
                minimum=(MIN_SCREENSHOT_WIDTH, MIN_SCREENSHOT_HEIGHT),
            )
        except ValidationError as error:
            failures.append(str(error))
            continue
        metadata_numbers = tuple(
            int(value)
            for value in str(info.get("wiki-guide-callouts", "")).split(",")
            if value
        )
        expected_manifest = {
            "asset": f"assets/{spec.slug}.png",
            "assetSha256": _sha256(asset),
            "callouts": list(expected_numbers),
            "height": height,
            "page": page_name,
            "scenario": spec.scenario_id,
            "width": width,
        }
        for key, expected in expected_manifest.items():
            if entry.get(key) != expected:
                failures.append(f"manifest {page_name} field {key!r} is invalid")
        if info.get("wiki-guide-page") != spec.slug:
            failures.append(f"{asset.name} has incorrect page metadata")
        if info.get("wiki-guide-scenario") != spec.scenario_id:
            failures.append(f"{asset.name} has incorrect scenario metadata")
        if metadata_numbers != expected_numbers:
            failures.append(f"{asset.name} callouts do not match Markdown steps")
        source_relative, source = _safe_evidence_path(state, spec.scenario_id)
        if entry.get("sourceEvidence") != source_relative:
            failures.append(f"manifest {page_name} sourceEvidence is invalid")
        if entry.get("sourceSha256") != _sha256(source):
            failures.append(f"manifest {page_name} sourceSha256 is invalid")

    if failures:
        raise ValidationError(
            "wiki content validation failed:\n"
            + "\n".join(f"- {failure}" for failure in sorted(set(failures)))
        )

    if final:
        readme = (readme or root / DEFAULT_README).resolve()
        if readme_content is None:
            try:
                readme_content = readme.read_text(encoding="utf-8")
            except (OSError, UnicodeError) as error:
                raise ValidationError(f"cannot read README {readme}: {error}") from error
        validate_readme_quick_link(readme_content)
        documents.append(MarkdownDocument(readme, readme, readme_content))

    _validate_markdown_documents(root, logical_wiki, wiki, documents)
    return BuildResult(len(PAGE_SPECS) + 1, len(PAGE_SPECS), tuple(sorted(actual_files)))


def _resolved_under(root: Path, value: Path, label: str) -> Path:
    root = root.resolve()
    candidate = value if value.is_absolute() else root / value
    candidate = candidate.resolve()
    if not candidate.is_relative_to(root):
        raise WikiGuideError(f"{label} must be inside repository root {root}: {candidate}")
    return candidate


def _prospective_readme(readme: Path) -> str:
    try:
        return render_final_readme(readme.read_text(encoding="utf-8"))
    except (OSError, UnicodeError) as error:
        raise ValidationError(f"cannot read README {readme}: {error}") from error


def dry_run(
    root: Path,
    coverage: Path,
    *,
    final: bool = False,
    readme: Path | None = None,
) -> BuildResult:
    state = validate_coverage_gate(coverage)
    root = root.resolve()
    readme = (readme or root / DEFAULT_README).resolve()
    with tempfile.TemporaryDirectory(prefix="wiki-guide-dry-run-") as temporary:
        stage = Path(temporary) / "wiki-guide-stage"
        build_wiki(stage, state)
        readme_content = _prospective_readme(readme) if final else None
        return validate_wiki(
            root,
            stage,
            state,
            final=final,
            readme=readme,
            readme_content=readme_content,
        )


def _write_atomic_candidate(path: Path, content: str) -> Path:
    descriptor, name = tempfile.mkstemp(prefix=f".{path.name}.wiki-guide-", dir=path.parent)
    candidate = Path(name)
    try:
        with os.fdopen(descriptor, "w", encoding="utf-8", newline="\n") as handle:
            handle.write(content)
            handle.flush()
            os.fsync(handle.fileno())
        mode = stat.S_IMODE(path.stat().st_mode) if path.exists() else 0o644
        os.chmod(candidate, mode)
        return candidate
    except Exception:
        candidate.unlink(missing_ok=True)
        raise


def _restore_file(path: Path, content: bytes, mode: int) -> None:
    descriptor, name = tempfile.mkstemp(prefix=f".{path.name}.rollback-", dir=path.parent)
    candidate = Path(name)
    try:
        with os.fdopen(descriptor, "wb") as handle:
            handle.write(content)
            handle.flush()
            os.fsync(handle.fileno())
        os.chmod(candidate, mode)
        os.replace(candidate, path)
    finally:
        candidate.unlink(missing_ok=True)


def _atomic_install(
    stage: Path,
    wiki: Path,
    *,
    readme: Path | None = None,
    readme_content: str | None = None,
) -> None:
    if wiki.is_symlink():
        raise ValidationError(f"refusing to replace symlinked wiki directory: {wiki}")
    wiki.parent.mkdir(parents=True, exist_ok=True)
    backup_parent = Path(tempfile.mkdtemp(prefix=f".{wiki.name}.backup-", dir=wiki.parent))
    backup_wiki = backup_parent / wiki.name
    old_wiki_moved = False
    new_wiki_installed = False
    readme_candidate: Path | None = None
    old_readme: bytes | None = None
    old_readme_mode = 0o644
    readme_installed = False
    try:
        if readme is not None:
            if readme_content is None:
                raise ValidationError("final publication requires staged README content")
            old_readme = readme.read_bytes()
            old_readme_mode = stat.S_IMODE(readme.stat().st_mode)
            readme_candidate = _write_atomic_candidate(readme, readme_content)
        if wiki.exists():
            if not wiki.is_dir():
                raise ValidationError(f"wiki target is not a directory: {wiki}")
            os.replace(wiki, backup_wiki)
            old_wiki_moved = True
        os.replace(stage, wiki)
        new_wiki_installed = True
        if readme_candidate is not None and readme is not None:
            os.replace(readme_candidate, readme)
            readme_installed = True
    except Exception:
        if readme_installed and readme is not None and old_readme is not None:
            _restore_file(readme, old_readme, old_readme_mode)
        if new_wiki_installed and wiki.exists():
            shutil.rmtree(wiki)
        if old_wiki_moved and backup_wiki.exists():
            os.replace(backup_wiki, wiki)
        raise
    finally:
        if readme_candidate is not None:
            readme_candidate.unlink(missing_ok=True)
        shutil.rmtree(backup_parent, ignore_errors=True)


def publish(
    root: Path,
    coverage: Path,
    wiki: Path,
    *,
    final: bool = False,
    readme: Path | None = None,
) -> BuildResult:
    """Stage, validate, then atomically install the wiki and optional README link."""

    root = root.resolve()
    state = validate_coverage_gate(coverage)
    readme = (readme or root / DEFAULT_README).resolve()
    wiki.parent.mkdir(parents=True, exist_ok=True)
    readme_content = _prospective_readme(readme) if final else None
    with tempfile.TemporaryDirectory(prefix=".wiki-guide-stage-", dir=wiki.parent) as temporary:
        stage = Path(temporary) / "wiki-guide-stage"
        build_wiki(stage, state)
        result = validate_wiki(
            root,
            stage,
            state,
            final=final,
            readme=readme,
            readme_content=readme_content,
        )
        _atomic_install(
            stage,
            wiki,
            readme=readme if final else None,
            readme_content=readme_content,
        )
    return result


def _common_arguments(parser: argparse.ArgumentParser) -> None:
    parser.add_argument(
        "--root",
        type=Path,
        default=ROOT,
        help=f"repository root (default: {ROOT})",
    )
    parser.add_argument(
        "--coverage",
        type=Path,
        help=(
            "coverage JSON, relative to root (default: the only report under "
            f"{COVERAGE_ROOT}/<commit>/)"
        ),
    )
    parser.add_argument(
        "--wiki",
        type=Path,
        default=DEFAULT_WIKI,
        help=f"wiki directory, relative to root by default ({DEFAULT_WIKI})",
    )
    parser.add_argument(
        "--readme",
        type=Path,
        default=DEFAULT_README,
        help=f"README path, relative to root by default ({DEFAULT_README})",
    )


def parse_args(argv: Sequence[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Publish and validate the browser-audit-backed Markdown wiki."
    )
    subparsers = parser.add_subparsers(dest="mode", required=True)

    dry = subparsers.add_parser(
        "dry-run",
        help="gate, build, and validate in a temporary directory without writing the repository",
    )
    _common_arguments(dry)
    dry.add_argument(
        "--final",
        action="store_true",
        help="also stage and validate the prospective README Quick links entry",
    )

    validate = subparsers.add_parser(
        "validate", help="validate the already-published wiki against coverage"
    )
    _common_arguments(validate)
    validate.add_argument(
        "--final",
        action="store_true",
        help="require exactly one canonical README Quick links entry",
    )

    publish_parser = subparsers.add_parser(
        "publish", help="stage, validate, and atomically replace the wiki"
    )
    _common_arguments(publish_parser)
    publish_parser.add_argument(
        "--final",
        action="store_true",
        help="atomically publish the wiki and canonical README Quick links entry",
    )
    return parser.parse_args(argv)


def _summary(mode: str, result: BuildResult, *, final: bool) -> str:
    return json.dumps(
        {
            "assets": result.asset_count,
            "files": list(result.files),
            "final": final,
            "mode": mode,
            "pages": result.page_count,
            "status": "pass",
        },
        indent=2,
        sort_keys=True,
    )


def default_coverage(root: Path) -> Path:
    """Return the stored report, refusing to guess between several commits."""
    reports = sorted((root / COVERAGE_ROOT).glob("*/coverage.json"))
    if len(reports) != 1:
        raise ValidationError(
            f"expected one report under {COVERAGE_ROOT}/<commit>/, "
            f"found {len(reports)}; pass --coverage"
        )
    return reports[0].relative_to(root)


def main(argv: Sequence[str] | None = None) -> int:
    args = parse_args(argv)
    try:
        root = args.root.resolve()
        coverage = _resolved_under(
            root, args.coverage or default_coverage(root), "coverage"
        )
        wiki = _resolved_under(root, args.wiki, "wiki")
        readme = _resolved_under(root, args.readme, "README")
        if args.mode == "dry-run":
            result = dry_run(root, coverage, final=args.final, readme=readme)
        elif args.mode == "validate":
            state = validate_coverage_gate(coverage)
            result = validate_wiki(
                root, wiki, state, final=args.final, readme=readme
            )
        else:
            result = publish(
                root,
                coverage,
                wiki,
                final=args.final,
                readme=readme,
            )
    except WikiGuideError as error:
        print(f"wiki-guide: {error}", file=sys.stderr)
        return 2
    print(_summary(args.mode, result, final=args.final))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
