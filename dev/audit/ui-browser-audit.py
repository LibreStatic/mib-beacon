#!/usr/bin/env python3
"""Sequential, evidence-producing browser audit for the MIB Beacon web UI.

The default policy is deliberately *not* fail-fast: every independently
executable scenario gets a fresh browser context, every defect gets its own
evidence bundle, and the process exits non-zero until the entire declared
feature inventory passes.  ``--fail-fast`` remains available for focused local
debugging, but is never the publication policy.

Local fixture contract
----------------------
The default success-path fixture is a net-snmp agent at 127.0.0.1:1611 using a
v2c community supplied through ``MIB_BEACON_AUDIT_FIXTURE_COMMUNITY`` (default
``public``).  It is sufficient for catalog, Get/GetNext/GetBulk/Walk, basic
discovery, ifTable, packet capture, and local trap workflows.  Stateful Set,
slow cancellation, switch-map/LLDP, and Cisco enterprise workflows require a
programmable fixture and are marked ``blocked-fixture`` unless
``MIB_BEACON_AUDIT_FIXTURE_MODE=programmable`` is set.  A blocked scenario is
never reported as a pass and keeps the audit exit status non-zero.

The target web server must expose the appliance EngineAPI WebSocket at
``/api/v1/tenants/<id>/engine/socket`` behind sign-in: set
``MIB_BEACON_AUDIT_USERNAME`` and ``MIB_BEACON_AUDIT_PASSWORD``.  All external network activity is constrained to the configured
localhost base URL and the explicitly configured local fixture.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import time
import zipfile
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable, Literal
from urllib.parse import urlparse

from playwright.sync_api import (
    Browser,
    BrowserContext,
    Download,
    Page,
    Playwright,
    WebSocket,
    WebSocketRoute,
    sync_playwright,
)


ROOT = Path(__file__).resolve().parents[2]
DEFAULT_BASE = os.environ.get("MIB_BEACON_AUDIT_BASE", "http://127.0.0.1:8899")
OUTPUT_ROOT = ROOT / "docs/audits/ui-browser"
# The tree whose build is under test. It differs from ROOT when a newer runner audits a
# clean export of a commit.
SOURCE = Path(os.environ.get("MIB_BEACON_AUDIT_SOURCE") or ROOT).resolve()
ROUTES = (
    ("browse", "Browse"),
    ("live-mibs", "Live MIBs"),
    ("results", "Query"),
    ("agents", "Agents"),
    ("traps", "Receive"),
    ("tools", "Graphs"),
    ("mibs", "Import MIBs"),
    ("settings", "Appearance"),
)
VIEWPORTS = {
    "phone": {"width": 390, "height": 844},
    "tablet": {"width": 820, "height": 900},
    "desktop": {"width": 1280, "height": 800},
}
# Sizes used by individual layout scenarios only; the route matrix skips them.
LAYOUT_VIEWPORTS = {
    "portrait-fold": {"width": 820, "height": 1180},
    "square-fold": {"width": 840, "height": 800},
}
THEMES = ("light", "dark")
APP_ERROR_MARKERS = (
    "unknown method:",
    "undefined is not a function",
    "cannot read properties of undefined",
    "unhandled promise rejection",
)

PathKind = Literal[
    "matrix",
    "success",
    "validation",
    "cancel",
    "failure",
    "keyboard",
    "download",
]

# This is the publication gate, not merely a list used to decorate the report.
# Every required feature/path pair must have one or more planned scenarios, and
# all scenarios claiming that pair must pass.  Adding a browser feature without
# extending this inventory therefore leaves the audit incomplete rather than
# silently claiming coverage.
FEATURE_REQUIREMENTS: dict[str, tuple[PathKind, ...]] = {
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

ROUTE_FEATURES = {
    "browse": "route-browse",
    "live-mibs": "route-live-mibs",
    "results": "route-query",
    "agents": "route-agents",
    "traps": "route-traps",
    "tools": "route-tools",
    "mibs": "route-mib-catalog",
    "settings": "route-settings",
}

AUDIT_MIB_NAME = "MIB-BEACON-AUDIT-MIB"
AUDIT_MIB_TEXT = """MIB-BEACON-AUDIT-MIB DEFINITIONS ::= BEGIN
IMPORTS enterprises, OBJECT-TYPE FROM SNMPv2-SMI;
mibBeaconAudit OBJECT IDENTIFIER ::= { enterprises 55556 }
mibBeaconAuditValue OBJECT-TYPE
    SYNTAX INTEGER (0..2147483647)
    MAX-ACCESS read-only
    STATUS current
    DESCRIPTION "Deterministic browser audit fixture object."
    ::= { mibBeaconAudit 1 }
END
"""


@dataclass(frozen=True)
class FixtureConfig:
    host: str = os.environ.get("MIB_BEACON_AUDIT_FIXTURE_HOST", "127.0.0.1")
    port: str = os.environ.get("MIB_BEACON_AUDIT_FIXTURE_PORT", "1611")
    community: str = os.environ.get("MIB_BEACON_AUDIT_FIXTURE_COMMUNITY", "public")
    trap_port: str = os.environ.get("MIB_BEACON_AUDIT_TRAP_PORT", "1162")
    mode: str = os.environ.get("MIB_BEACON_AUDIT_FIXTURE_MODE", "static")
    profile_name: str = os.environ.get(
        "MIB_BEACON_AUDIT_PROFILE_NAME", "UI Audit Local Fixture"
    )
    second_profile_name: str = os.environ.get(
        "MIB_BEACON_AUDIT_SECOND_PROFILE_NAME", "UI Audit Local Fixture B"
    )

    @property
    def programmable(self) -> bool:
        return self.mode == "programmable"

    def public_report(self) -> dict[str, object]:
        return {
            "host": self.host,
            "port": self.port,
            "trapPort": self.trap_port,
            "mode": self.mode,
            "communitySource": "MIB_BEACON_AUDIT_FIXTURE_COMMUNITY",
            "communityConfigured": bool(self.community),
            "profileName": self.profile_name,
            "secondProfileName": self.second_profile_name,
            "programmableCapabilitiesRequired": [
                "safe writable scalar for Set",
                "slow/cancellable Walk and tool operations",
                "BRIDGE-MIB/LLDP switch topology",
                "Cisco enterprise inventory/configuration OIDs",
            ],
        }


@dataclass
class Scenario:
    id: str
    title: str
    route: str
    viewport: str
    theme: str
    expected: str
    run: Callable[[Page], dict[str, object] | None]
    features: tuple[str, ...] = field(default_factory=tuple)
    path: PathKind = "success"
    steps: tuple[str, ...] = field(default_factory=tuple)
    fixture: Literal["browser", "static-snmp", "programmable-snmp"] = "browser"
    capture_pass: bool = True
    allow_console: tuple[str, ...] = field(default_factory=tuple)
    allow_network: tuple[str, ...] = field(default_factory=tuple)
    allow_websocket_failure: bool = False
    prepare_context: Callable[[BrowserContext], None] | None = None
    signed_out: bool = False


class AuditFailure(AssertionError):
    pass


class FixtureUnavailable(AuditFailure):
    """A required deterministic fixture capability is not configured."""


class HarnessFailure(RuntimeError):
    """The runner could not create or drive a browser context."""


def git_snapshot() -> dict[str, object]:
    """Return the exact source state that the browser can have exercised.

    HEAD alone is not sufficient for local audits: a built server can include
    tracked or untracked worktree changes.  Keep the commit for CI comparison,
    but make the worktree state and a reproducible status fingerprint explicit
    in every report.
    """

    commit = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=SOURCE, text=True).strip()
    status = subprocess.check_output(
        ["git", "status", "--porcelain=v1", "--untracked-files=all"],
        cwd=SOURCE,
        text=True,
    )
    changed_paths = [line[3:] for line in status.splitlines() if len(line) >= 4]
    dirty = bool(changed_paths)
    return {
        "commit": commit,
        "state": "dirty" if dirty else "clean",
        "statusFingerprint": hashlib.sha256(status.encode()).hexdigest() if dirty else None,
        "changedPathCount": len(changed_paths),
    }


def assert_commit_freshness(snapshot: dict[str, object]) -> None:
    """Require a clean, expected revision when CI supplies one."""

    expected = os.environ.get("MIB_BEACON_AUDIT_COMMIT") or os.environ.get("GITHUB_SHA")
    if not expected:
        return
    if snapshot["state"] != "clean":
        raise AuditFailure(
            "cannot attest MIB_BEACON_AUDIT_COMMIT from a dirty worktree; "
            "build and audit a clean checkout instead"
        )
    if snapshot["commit"] != expected:
        raise AuditFailure(f"tested commit {snapshot['commit']} does not match expected {expected}")


class Audit:
    def __init__(
        self,
        base_url: str,
        output: Path,
        fixture: FixtureConfig,
        *,
        overwrite: bool = False,
        fail_fast: bool = False,
    ):
        self.base_url = base_url.rstrip("/")
        self.output = output
        self.raw = output / "raw"
        self.fixture = fixture
        self.fail_fast = fail_fast
        snapshot = git_snapshot()
        assert_commit_freshness(snapshot)
        if output.exists() and any(output.iterdir()):
            if not overwrite:
                raise RuntimeError(
                    f"audit output already exists at {output}; preserve it or rerun with --overwrite"
                )
            shutil.rmtree(output)
        self.output.mkdir(parents=True, exist_ok=True)
        self.raw.mkdir(parents=True, exist_ok=True)
        self.report: dict[str, object] = {
            "schemaVersion": 3,
            "startedAt": datetime.now(timezone.utc).isoformat(),
            "testedCommit": snapshot["commit"],
            "runnerSha256": hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
            "testedWorktree": {
                "state": snapshot["state"],
                "statusFingerprint": snapshot["statusFingerprint"],
                "changedPathCount": snapshot["changedPathCount"],
            },
            "baseUrl": self.base_url,
            "fixture": fixture.public_report(),
            "executionPolicy": (
                "first-reproducible-defect" if fail_fast else "continue-through-all-defects"
            ),
            "exitPolicy": "nonzero-until-every-required-feature-path-passes",
            "status": "running",
            "plannedScenarioCount": 0,
            "planFingerprint": None,
            "scenarios": [],
            "defects": [],
            "fixtureBlocks": [],
            "firstDefect": None,
            "featureCoverage": {},
            "matrixCoverage": {},
            "coverageGaps": [],
        }
        self.console: list[dict[str, str]] = []
        self.network: list[dict[str, str | int]] = []
        self.websockets: list[dict[str, object]] = []
        self.downloads: list[dict[str, object]] = []
        self.current: Scenario | None = None
        self.planned_scenarios: list[Scenario] = []
        self._write_checkpoint()

    def set_plan(self, planned: list[Scenario]) -> None:
        ids = [item.id for item in planned]
        if len(ids) != len(set(ids)):
            duplicate = next(item for item in ids if ids.count(item) > 1)
            raise HarnessFailure(f"duplicate audit scenario id: {duplicate}")
        self.planned_scenarios = planned
        normalized = [self._scenario_fields(item) for item in planned]
        self.report["plannedScenarioCount"] = len(planned)
        self.report["planFingerprint"] = hashlib.sha256(
            json.dumps(normalized, sort_keys=True).encode()
        ).hexdigest()
        self._write_checkpoint()

    def attach(self, page: Page) -> None:
        page.on(
            "console",
            lambda message: self.console.append(
                {"type": message.type, "text": message.text}
            )
            if message.type in {"error", "warning"}
            else None,
        )
        page.on(
            "pageerror",
            lambda error: self.console.append(
                {"type": "pageerror", "text": str(error)}
            ),
        )
        page.on(
            "requestfailed",
            lambda request: self.network.append(
                {
                    "kind": "requestfailed",
                    "url": request.url,
                    "error": request.failure or "unknown",
                }
            ),
        )
        page.on(
            "response",
            lambda response: self.network.append(
                {"kind": "response", "url": response.url, "status": response.status}
            )
            if response.status >= 400
            else None,
        )

        def on_websocket(socket: WebSocket) -> None:
            record: dict[str, object] = {
                "url": socket.url,
                "openedAt": datetime.now(timezone.utc).isoformat(),
                "closed": False,
                "error": None,
                "framesSent": 0,
                "framesReceived": 0,
                "bytesSent": 0,
                "bytesReceived": 0,
            }
            self.websockets.append(record)

            def count(direction: str, payload: str | bytes) -> None:
                size = len(payload.encode()) if isinstance(payload, str) else len(payload)
                count_key = "framesSent" if direction == "sent" else "framesReceived"
                bytes_key = "bytesSent" if direction == "sent" else "bytesReceived"
                record[count_key] = int(record[count_key]) + 1
                record[bytes_key] = int(record[bytes_key]) + size

            socket.on("framesent", lambda payload: count("sent", payload))
            socket.on("framereceived", lambda payload: count("received", payload))
            socket.on(
                "close",
                lambda: record.update(
                    {
                        "closed": True,
                        "closedAt": datetime.now(timezone.utc).isoformat(),
                    }
                ),
            )
            socket.on("socketerror", lambda error: record.update({"error": str(error)}))

        page.on("websocket", on_websocket)
        page.on(
            "download",
            lambda download: self.downloads.append(
                {
                    "suggestedFilename": download.suggested_filename,
                    "startedAt": datetime.now(timezone.utc).isoformat(),
                }
            ),
        )

    def run(self, page: Page, scenario: Scenario) -> bool:
        self.current = scenario
        self.console = []
        self.network = []
        self.websockets = []
        self.downloads = []
        started = datetime.now(timezone.utc).isoformat()
        slot = len(self.report["scenarios"])  # type: ignore[arg-type]
        self.report["scenarios"].append(  # type: ignore[union-attr]
            {
                **self._scenario_fields(scenario),
                "status": "running",
                "startedAt": started,
            }
        )
        self._write_checkpoint()
        try:
            self._assert_fixture_available(scenario)
            observed = scenario.run(page) or {}
            page.wait_for_timeout(100)
            self._assert_no_runtime_errors(page, scenario)
            result = {
                **self._scenario_fields(scenario),
                "status": "pass",
                "startedAt": started,
                "finishedAt": datetime.now(timezone.utc).isoformat(),
                "observed": observed,
                "evidence": {},
                "evidenceErrors": {},
            }
            self.report["scenarios"][slot] = result  # type: ignore[index]
            self._write_checkpoint()
            if scenario.capture_pass:
                self._capture_pass(page, scenario, result)
            return True
        except Exception as error:
            self._capture_failure(page, scenario, slot, started, error)
            return False
        finally:
            self.current = None

    def record_harness_failure(self, scenario: Scenario, error: Exception) -> None:
        started = datetime.now(timezone.utc).isoformat()
        slot = len(self.report["scenarios"])  # type: ignore[arg-type]
        self.report["scenarios"].append(  # type: ignore[union-attr]
            {
                **self._scenario_fields(scenario),
                "status": "running",
                "startedAt": started,
            }
        )
        failure = {
            **self._scenario_fields(scenario),
            "status": "harness-error",
            "startedAt": started,
            "finishedAt": datetime.now(timezone.utc).isoformat(),
            "error": str(error),
            "evidence": {},
            "evidenceErrors": {},
        }
        self.report["scenarios"][slot] = failure  # type: ignore[index]
        self.report["defects"].append(failure)  # type: ignore[union-attr]
        if self.report["firstDefect"] is None:
            self.report["firstDefect"] = failure
        self._write_reproduction(scenario, failure, None)
        self._write_checkpoint()

    @staticmethod
    def _scenario_fields(scenario: Scenario) -> dict[str, object]:
        fields: dict[str, object] = asdict(scenario)
        fields.pop("run", None)
        fields.pop("prepare_context", None)
        fields["features"] = list(scenario.features)
        fields["steps"] = list(scenario.steps)
        return fields

    def _assert_fixture_available(self, scenario: Scenario) -> None:
        if scenario.fixture == "programmable-snmp" and not self.fixture.programmable:
            raise FixtureUnavailable(
                "scenario requires MIB_BEACON_AUDIT_FIXTURE_MODE=programmable; "
                "the default static net-snmp fixture cannot prove this workflow"
            )
        if scenario.fixture in {"static-snmp", "programmable-snmp"}:
            if not self.fixture.host or not self.fixture.port or not self.fixture.community:
                raise FixtureUnavailable(
                    "SNMP fixture host, port, and community must all be configured"
                )

    @staticmethod
    def _allowed(value: object, patterns: tuple[str, ...]) -> bool:
        rendered = value if isinstance(value, str) else json.dumps(value, sort_keys=True)
        return any(re.search(pattern, rendered, re.I) for pattern in patterns)

    def _assert_no_runtime_errors(self, page: Page, scenario: Scenario) -> None:
        body = page.locator("body").inner_text().lower()
        marker = next((item for item in APP_ERROR_MARKERS if item in body), None)
        if marker:
            raise AuditFailure(f"application rendered error marker: {marker}")
        console_errors = [
            item
            for item in self.console
            if item["type"] != "warning" and not self._allowed(item, scenario.allow_console)
        ]
        if console_errors:
            raise AuditFailure(f"unexpected browser error: {console_errors[0]['text']}")
        failed = [
            item
            for item in self.network
            if (
                item["kind"] == "requestfailed"
                or (item["kind"] == "response" and int(item["status"]) >= 500)
            )
            and not self._allowed(item, scenario.allow_network)
        ]
        if failed:
            raise AuditFailure(f"unexpected network failure: {failed[0]}")

        if not self.websockets and not (scenario.signed_out and scenario.path == "failure"):
            raise AuditFailure("application did not open the required EngineAPI socket connection")
        # Full-document navigation intentionally closes the previous page-owned
        # socket before the next document opens one.  Preserve those events as
        # evidence, but only treat an earlier socket as failed when it emitted a
        # socket error; an unexplained close is a failure only for the latest
        # connection used by the scenario.
        socket_failures = [
            item
            for index, item in enumerate(self.websockets)
            if item.get("error") or (item.get("closed") and index == len(self.websockets) - 1)
        ]
        if socket_failures and not scenario.allow_websocket_failure:
            raise AuditFailure(f"unexpected WebSocket failure: {socket_failures[0]}")

    @staticmethod
    def _assert_page_layout(page: Page) -> dict[str, object]:
        layout = page.locator("html").evaluate(
            r"""node => {
              const selector = [
                'button', 'a[href]', 'input', 'textarea', 'select',
                '[role=button]', '[role=tab]', '[role=menuitem]', '[role=radio]',
                '[role=checkbox]', '[role=slider]', '[role=link]'
              ].join(',');
              const visible = el => {
                const s = getComputedStyle(el), b = el.getBoundingClientRect();
                return s.display !== 'none' && s.visibility !== 'hidden' && s.opacity !== '0'
                  && b.width > 0 && b.height > 0 && !el.closest('[inert]');
              };
              const labelText = el => {
                const labelled = (el.getAttribute('aria-labelledby') || '').split(/\s+/)
                  .filter(Boolean).map(id => document.getElementById(id)?.innerText || '').join(' ');
                const explicit = el.id ? document.querySelector(`label[for="${CSS.escape(el.id)}"]`)?.innerText : '';
                return (el.getAttribute('aria-label') || labelled || explicit ||
                  el.closest('label')?.innerText || el.innerText || el.getAttribute('placeholder') ||
                  el.getAttribute('title') || (el.tagName === 'INPUT' ? el.value : '') || '').trim();
              };
              const controls = [...document.querySelectorAll(selector)].filter(visible);
              const unnamed = controls.filter(el => !labelText(el)).map(el => ({
                tag: el.tagName, role: el.getAttribute('role'), html: el.outerHTML.slice(0, 180)
              }));
              const horizontalLeaks = controls.filter(el => {
                const b = el.getBoundingClientRect();
                if (b.left >= -1 && b.right <= innerWidth + 1) return false;
                let parent = el.parentElement;
                while (parent && parent !== document.body) {
                  const s = getComputedStyle(parent);
                  if (/(auto|scroll)/.test(s.overflowX) && parent.scrollWidth > parent.clientWidth + 1)
                    return false;
                  parent = parent.parentElement;
                }
                return true;
              }).map(el => labelText(el) || el.tagName);
              const fixedLeaks = [...document.querySelectorAll('*')].filter(el => {
                if (!visible(el)) return false;
                const s = getComputedStyle(el);
                if (!['fixed', 'sticky'].includes(s.position)) return false;
                const b = el.getBoundingClientRect();
                return b.right < 0 || b.left > innerWidth || b.bottom < 0 || b.top > innerHeight;
              }).slice(0, 10).map(el => labelText(el) || el.tagName);
              return {
                viewportWidth: innerWidth,
                viewportHeight: innerHeight,
                documentWidth: node.scrollWidth,
                documentHeight: node.scrollHeight,
                visibleControlCount: controls.length,
                unnamed,
                horizontalLeaks,
                fixedLeaks,
              };
            }"""
        )
        if layout["documentWidth"] > layout["viewportWidth"] + 1:
            raise AuditFailure(f"document has horizontal overflow: {layout}")
        if layout["unnamed"]:
            raise AuditFailure(f"visible interactive controls without names: {layout['unnamed'][:3]}")
        if layout["horizontalLeaks"]:
            raise AuditFailure(
                f"interactive controls clip outside responsive width: {layout['horizontalLeaks'][:3]}"
            )
        if layout["fixedLeaks"]:
            raise AuditFailure(f"fixed controls are unreachable: {layout['fixedLeaks'][:3]}")
        reachability = assert_required_content_reachable(page)
        return {**layout, "reachability": reachability}

    def _capture_pass(
        self, page: Page, scenario: Scenario, result: dict[str, object]
    ) -> None:
        slug = re.sub(r"[^a-z0-9-]+", "-", scenario.id.lower()).strip("-")
        pass_dir = self.raw / "passes"
        pass_dir.mkdir(parents=True, exist_ok=True)
        artifacts = (
            (
                "screenshot",
                pass_dir / f"{slug}.png",
                lambda path: page.screenshot(path=str(path), full_page=True),
            ),
            (
                "accessibility",
                pass_dir / f"{slug}-aria.txt",
                lambda path: path.write_text(page.locator("body").aria_snapshot()),
            ),
            (
                "events",
                pass_dir / f"{slug}-events.json",
                lambda path: path.write_text(json.dumps(self._event_bundle(page), indent=2) + "\n"),
            ),
        )
        for name, path, operation in artifacts:
            self._capture_artifact(result, name, path, operation)

    def _capture_failure(
        self,
        page: Page,
        scenario: Scenario,
        slot: int,
        started: str,
        error: Exception,
    ) -> None:
        slug = re.sub(r"[^a-z0-9-]+", "-", scenario.id.lower()).strip("-")
        screenshot = self.raw / f"{slug}.png"
        html = self.raw / f"{slug}.html"
        aria = self.raw / f"{slug}-aria.txt"
        events = self.raw / f"{slug}-events.json"
        reproduction = self.raw / f"{slug}-reproduction.md"
        status = "blocked-fixture" if isinstance(error, FixtureUnavailable) else "fail"
        failure: dict[str, object] = {
            **self._scenario_fields(scenario),
            "status": status,
            "startedAt": started,
            "finishedAt": datetime.now(timezone.utc).isoformat(),
            "error": str(error),
            "evidence": {},
            "evidenceErrors": {},
        }
        self.report["scenarios"][slot] = failure  # type: ignore[index]
        if status == "blocked-fixture":
            self.report["fixtureBlocks"].append(failure)  # type: ignore[union-attr]
        else:
            self.report["defects"].append(failure)  # type: ignore[union-attr]
            if self.report["firstDefect"] is None:
                self.report["firstDefect"] = failure
        self._write_checkpoint()

        self._capture_artifact(
            failure,
            "screenshot",
            screenshot,
            lambda path: page.screenshot(path=str(path), full_page=True),
        )
        self._capture_artifact(failure, "html", html, lambda path: path.write_text(page.content()))
        self._capture_artifact(
            failure,
            "accessibility",
            aria,
            lambda path: path.write_text(page.locator("body").aria_snapshot()),
        )
        self._capture_artifact(
            failure,
            "events",
            events,
            lambda path: path.write_text(json.dumps(self._event_bundle(page), indent=2) + "\n"),
        )
        self._write_reproduction(scenario, failure, page, reproduction)

    def _capture_artifact(
        self,
        result: dict[str, object],
        name: str,
        path: Path,
        operation: Callable[[Path], object],
    ) -> None:
        try:
            operation(path)
            result["evidence"][name] = str(path.relative_to(self.output))  # type: ignore[index]
        except Exception as capture_error:
            result["evidenceErrors"][name] = str(capture_error)  # type: ignore[index]
        self._write_checkpoint()

    def _write_reproduction(
        self,
        scenario: Scenario,
        failure: dict[str, object],
        page: Page | None,
        path: Path | None = None,
    ) -> None:
        slug = re.sub(r"[^a-z0-9-]+", "-", scenario.id.lower()).strip("-")
        path = path or self.raw / f"{slug}-reproduction.md"
        numbered = [f"{index}. {step}" for index, step in enumerate(scenario.steps, 1)]
        if not numbered:
            numbered = [f"1. Open `{self.base_url}/#/{scenario.route}`.", "2. Run the scenario."]
        policy = (
            "The optional fail-fast policy stopped later scenarios."
            if self.fail_fast
            else "The default policy continued with a fresh context for later scenarios."
        )
        content = "\n".join(
            [
                f"# Audit finding: {scenario.title}",
                "",
                f"- Scenario: `{scenario.id}`",
                f"- Route: `{scenario.route}`",
                f"- Viewport: `{scenario.viewport}`",
                f"- Theme: `{scenario.theme}`",
                f"- Fixture: `{scenario.fixture}`",
                f"- Expected: {scenario.expected}",
                f"- Observed: {failure['error']}",
                f"- URL: `{page.url if page else 'context creation failed'}`",
                "",
                "## Exact steps",
                "",
                *numbered,
                "",
                policy,
                "",
            ]
        )
        self._capture_artifact(failure, "reproduction", path, lambda target: target.write_text(content))

    def _event_bundle(self, page: Page) -> dict[str, object]:
        client = page.evaluate(
            """() => ({
              blobs: globalThis.__mibBeaconAudit?.blobs ?? [],
              shares: globalThis.__mibBeaconAudit?.shares ?? [],
              clipboard: globalThis.__mibBeaconAudit?.clipboard ?? []
            })"""
        )
        return {
            "console": self.console,
            "network": self.network,
            "websockets": self.websockets,
            "downloads": self.downloads,
            "clientArtifacts": client,
        }

    def mark_remaining_after_fail_fast(self) -> None:
        executed = {item["id"] for item in self.report["scenarios"]}  # type: ignore[index]
        for scenario in self.planned_scenarios:
            if scenario.id not in executed:
                self.report["scenarios"].append(  # type: ignore[union-attr]
                    {
                        **self._scenario_fields(scenario),
                        "status": "not-tested-after-first-defect",
                    }
                )
        self._write_checkpoint()

    def _refresh_coverage(self) -> None:
        results = self.report["scenarios"]  # type: ignore[assignment]
        feature_coverage: dict[str, dict[str, object]] = {}
        gaps: list[dict[str, str]] = []
        for feature, paths in FEATURE_REQUIREMENTS.items():
            path_coverage: dict[str, object] = {}
            for path in paths:
                planned = [
                    scenario.id
                    for scenario in self.planned_scenarios
                    if feature in scenario.features and scenario.path == path
                ]
                entries = [item for item in results if item.get("id") in planned]
                statuses = [str(item.get("status")) for item in entries]
                if not planned:
                    status = "not-planned"
                elif len(entries) < len(planned) or any(
                    value in {"running", "not-tested-after-first-defect"} for value in statuses
                ):
                    status = "incomplete"
                elif statuses and all(value == "pass" for value in statuses):
                    status = "pass"
                elif any(value == "blocked-fixture" for value in statuses):
                    status = "blocked-fixture"
                else:
                    status = "fail"
                path_coverage[path] = {
                    "status": status,
                    "plannedScenarios": planned,
                    "scenarioStatuses": statuses,
                }
                if status != "pass":
                    gaps.append({"feature": feature, "path": path, "status": status})
            feature_coverage[feature] = {"paths": path_coverage}
        self.report["featureCoverage"] = feature_coverage
        self.report["coverageGaps"] = gaps

        matrix: dict[str, object] = {}
        by_id = {item.get("id"): item for item in results}
        for route, _identity in ROUTES:
            route_matrix: dict[str, str] = {}
            for viewport in VIEWPORTS:
                for theme in THEMES:
                    scenario_id = f"route-{route}-{viewport}-{theme}"
                    route_matrix[f"{viewport}/{theme}"] = str(
                        by_id.get(scenario_id, {}).get("status", "not-run")
                    )
            matrix[route] = route_matrix
        self.report["matrixCoverage"] = matrix

    def _write_checkpoint(self) -> None:
        self._refresh_coverage()
        coverage = self.output / "coverage.json"
        coverage.write_text(json.dumps(self.report, indent=2) + "\n")
        scenarios = self.report["scenarios"]  # type: ignore[assignment]
        rows = [
            f"| {item['id']} | {item['viewport']} | {item['theme']} | {item['status']} |"
            for item in scenarios
        ]
        defect = self.report.get("firstDefect")
        defects = self.report.get("defects", [])
        fixture_blocks = self.report.get("fixtureBlocks", [])
        feature_rows = []
        for feature, coverage_entry in self.report["featureCoverage"].items():  # type: ignore[union-attr]
            for path, path_entry in coverage_entry["paths"].items():
                feature_rows.append(
                    f"| {feature} | {path} | {path_entry['status']} |"
                )
        report_lines = [
            "# Browser UI audit",
            "",
            f"Status: **{self.report['status']}**",
            f"Tested commit: `{self.report['testedCommit']}`",
            "Tested worktree: "
            f"**{self.report['testedWorktree']['state']}**"
            f" ({self.report['testedWorktree']['changedPathCount']} changed paths)",
            f"Base URL: `{self.report['baseUrl']}`",
            f"Execution policy: **{self.report['executionPolicy']}**",
            f"Fixture mode: **{self.report['fixture']['mode']}**",  # type: ignore[index]
            f"Defects: **{len(defects)}** · fixture blocks: **{len(fixture_blocks)}**",
            "",
            "| Scenario | Viewport | Theme | Status |",
            "| --- | --- | --- | --- |",
            *rows,
            "",
            "## Required feature paths",
            "",
            "| Feature | Path | Status |",
            "| --- | --- | --- |",
            *feature_rows,
        ]
        if defect:
            reproduction_path = defect["evidence"].get("reproduction")
            report_lines.extend(
                [
                    "",
                    "## First defect",
                    "",
                    f"- **Scenario:** `{defect['id']}`",
                    f"- **Observed:** {defect['error']}",
                    *(
                        [
                            f"- **Evidence:** [{reproduction_path}]({reproduction_path})"
                        ]
                        if reproduction_path
                        else ["- **Evidence:** capture pending or unavailable; see coverage.json." ]
                    ),
                    (
                        "- Later scenarios were not executed because `--fail-fast` was selected."
                        if self.fail_fast
                        else "- Later scenarios continued in isolated browser contexts."
                    ),
                ]
            )
        if fixture_blocks:
            report_lines.extend(
                [
                    "",
                    "## Fixture limitations",
                    "",
                    *[
                        f"- `{item['id']}`: {item['error']}"
                        for item in fixture_blocks
                    ],
                ]
            )
        (self.output / "report.md").write_text("\n".join(report_lines) + "\n")

    def finalize(self) -> bool:
        self._refresh_coverage()
        statuses = [str(item.get("status")) for item in self.report["scenarios"]]  # type: ignore[union-attr]
        passed = (
            len(statuses) == len(self.planned_scenarios)
            and all(status == "pass" for status in statuses)
            and not self.report["coverageGaps"]
        )
        self.report["status"] = "pass" if passed else "fail"
        self.report["finishedAt"] = datetime.now(timezone.utc).isoformat()
        self._write_checkpoint()
        return passed


def open_route(page: Page, base: str, route: str) -> None:
    response = page.goto(f"{base}/#/{route}", wait_until="domcontentloaded")
    if response is not None and response.status >= 500:
        raise HarnessFailure(f"application route returned HTTP {response.status}")


def assert_route(
    page: Page, base: str, route: str, identity: str, theme: str
) -> dict[str, object]:
    open_route(page, base, route)
    if urlparse(page.url).fragment != f"/{route}":
        raise AuditFailure(f"route identity changed to {page.url}")
    # "Query" and "Agents" also label navigation entries, so those two must be the heading.
    target = (
        page.get_by_role("heading", name=identity, exact=True)
        if identity in ("Query", "Agents")
        else page.get_by_text(identity, exact=False)
    )
    target.filter(visible=True).first.wait_for(timeout=10_000)
    page.wait_for_timeout(200)
    layout = Audit._assert_page_layout(page)
    theme_observation = page.evaluate(
        """expected => ({
          stored: localStorage.getItem('mibbeacon:theme'),
          mediaDark: matchMedia('(prefers-color-scheme: dark)').matches,
          expected
        })""",
        theme,
    )
    if theme_observation["stored"] != theme:
        raise AuditFailure(f"requested theme was not persisted: {theme_observation}")
    if theme_observation["mediaDark"] != (theme == "dark"):
        raise AuditFailure(f"browser color scheme does not match matrix theme: {theme_observation}")
    return {"url": page.url, "layout": layout, "theme": theme_observation}


def assert_required_content_reachable(page: Page) -> dict[str, object]:
    result = page.locator("body").evaluate(
        r"""body => {
          const selector = [
            'button', 'a[href]', 'input', 'textarea', 'select',
            '[role=button]', '[role=tab]', '[role=menuitem]', '[role=radio]',
            '[role=checkbox]', '[role=slider]', '[role=link]'
          ].join(',');
          const visible = el => {
            const s = getComputedStyle(el), b = el.getBoundingClientRect();
            return s.display !== 'none' && s.visibility !== 'hidden' && b.width > 0 && b.height > 0
              && !el.disabled && el.getAttribute('aria-disabled') !== 'true' && !el.closest('[inert]');
          };
          const name = el => (el.getAttribute('aria-label') || el.innerText ||
            el.getAttribute('placeholder') || el.getAttribute('title') || el.tagName).trim();
          const controls = [...document.querySelectorAll(selector)].filter(visible);
          const containers = [body, ...document.querySelectorAll('*')].filter(el => {
            const s = getComputedStyle(el);
            return /(auto|scroll)/.test(`${s.overflowY} ${s.overflowX}`) &&
              (el.scrollHeight > el.clientHeight + 2 || el.scrollWidth > el.clientWidth + 2);
          });
          const failures = [];
          let checked = 0;
          for (const container of containers) {
            const candidates = controls.filter(el => container === body || container.contains(el));
            const last = candidates.at(-1);
            if (!last) continue;
            const oldTop = container.scrollTop, oldLeft = container.scrollLeft;
            last.scrollIntoView({block: 'center', inline: 'nearest'});
            const b = last.getBoundingClientRect();
            const x = Math.max(0, Math.min(innerWidth - 1, b.left + b.width / 2));
            const y = Math.max(0, Math.min(innerHeight - 1, b.top + b.height / 2));
            const hits = document.elementsFromPoint(x, y);
            const reachable = b.right >= 0 && b.left <= innerWidth && b.bottom >= 0 && b.top <= innerHeight
              && hits.some(hit => hit === last || last.contains(hit) || hit.contains(last));
            checked += 1;
            if (!reachable) failures.push(name(last));
            container.scrollTop = oldTop;
            container.scrollLeft = oldLeft;
            if (failures.length >= 5) break;
          }
          return {ok: failures.length === 0, checkedContainers: checked, failures};
        }"""
    )
    if not result["ok"]:
        raise AuditFailure(f"required controls are unreachable: {result['failures']}")
    return result


AUDIT_INIT_SCRIPT = r"""
(() => {
  const audit = globalThis.__mibBeaconAudit = {blobs: [], shares: [], clipboard: []};
  const originalCreate = URL.createObjectURL.bind(URL);
  URL.createObjectURL = blob => {
    const url = originalCreate(blob);
    audit.blobs.push({url, type: blob?.type ?? '', size: blob?.size ?? -1, at: Date.now()});
    return url;
  };
  try {
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async payload => { audit.shares.push({...payload, at: Date.now()}); }
    });
  } catch {}
  try {
    const clipboard = navigator.clipboard ?? {};
    Object.defineProperty(clipboard, 'writeText', {
      configurable: true,
      value: async value => { audit.clipboard.push({value: String(value), at: Date.now()}); }
    });
    if (!navigator.clipboard)
      Object.defineProperty(navigator, 'clipboard', {configurable: true, value: clipboard});
  } catch {}
})();
"""


def context_for(
    browser: Browser,
    viewport: str,
    theme: str,
    prepare: Callable[[BrowserContext], None] | None = None,
    storage_state: object | None = None,
) -> BrowserContext:
    size = VIEWPORTS.get(viewport) or LAYOUT_VIEWPORTS[viewport]
    context = browser.new_context(
        viewport=size,
        color_scheme=theme,
        reduced_motion="reduce",
        is_mobile=viewport == "phone",
        has_touch=viewport != "desktop",
        accept_downloads=True,
        storage_state=storage_state,
    )
    context.add_init_script(
        script=(
            "globalThis.__MIBBEACON_MOTION_MODE__ = 'capture';"
            f"localStorage.setItem('mibbeacon:theme', {json.dumps(theme)});"
            "localStorage.setItem('mibbeacon:density', 'auto');"
            "localStorage.setItem('mibbeacon:motion:v1', JSON.stringify({mode:'reduce'}));"
            + AUDIT_INIT_SCRIPT
        )
    )
    if prepare:
        prepare(context)
    return context


def route_scenarios(base: str) -> list[Scenario]:
    planned: list[Scenario] = []
    for viewport in VIEWPORTS:
        for theme in THEMES:
            for route, identity in ROUTES:
                planned.append(
                    Scenario(
                        id=f"route-{route}-{viewport}-{theme}",
                        title=f"{identity} route · {viewport} · {theme}",
                        route=route,
                        viewport=viewport,
                        theme=theme,
                        expected=(
                            "Route identity, theme, accessible names, scrolling, clipping, and "
                            "horizontal overflow all pass at this matrix cell."
                        ),
                        run=lambda page, r=route, i=identity, t=theme: assert_route(
                            page, base, r, i, t
                        ),
                        features=(
                            ROUTE_FEATURES[route],
                            "responsive-layout",
                            "theme-rendering",
                            "accessibility-names",
                            "scrolling-and-overflow",
                        ),
                        path="matrix",
                        steps=(
                            f"Open #/{route} directly.",
                            f"Apply the {theme} theme in a {viewport} viewport.",
                            "Inspect every visible interactive name and scroll container.",
                            "Check document width, clipped controls, and fixed navigation reachability.",
                        ),
                        capture_pass=False,
                    )
                )
    return planned


def visible(locator: Any) -> Any:
    """Wait for and return the first visible match, ignoring hidden RN-web duplicates."""

    candidate = locator.filter(visible=True).first
    try:
        candidate.wait_for(timeout=10_000)
    except Exception as error:
        raise AuditFailure(
            f"expected a visible control, but no matching node became visible: {locator}"
        ) from error
    return candidate


def wait_enabled(page: Page, locator: Any, timeout_ms: int = 5_000) -> Any:
    """Wait for an already-rendered control to become enabled after async registration."""

    candidate = visible(locator)
    deadline = time.monotonic() + timeout_ms / 1_000
    while time.monotonic() < deadline:
        if candidate.is_enabled():
            return candidate
        page.wait_for_timeout(100)
    return candidate


def fill_fixture_target(page: Page, fixture: FixtureConfig) -> None:
    host = page.get_by_label("Host", exact=True)
    # Query folds the target form away after a run; Edit brings it back.
    edit = page.get_by_role("button", name="Edit", exact=True)
    host.or_(edit).filter(visible=True).first.wait_for()
    if not host.filter(visible=True).count():
        visible(edit).click()
    visible(host).fill(fixture.host)
    port = page.get_by_label("Port", exact=True)
    if port.count():
        visible(port).fill(fixture.port)
    community = page.get_by_label("Community", exact=True)
    if community.count():
        visible(community).fill(fixture.community)


def sign_in_if_asked(page: Page, base: str) -> None:
    """Signs in to a server build when credentials are supplied in the environment."""
    username = os.environ.get("MIB_BEACON_AUDIT_USERNAME")
    password = os.environ.get("MIB_BEACON_AUDIT_PASSWORD")
    if not username or not password:
        return
    page.goto(base, wait_until="domcontentloaded")
    # A context that already carries the session opens the workbench directly.
    username_field = page.get_by_label("Username")
    signed_in = page.get_by_role("button", name=re.compile(r"^(Sign out|Server menu)$"))
    username_field.or_(signed_in).first.wait_for(timeout=30_000)
    if not username_field.count():
        return
    page.get_by_label("Username").fill(username)
    page.get_by_label("Password").fill(password)
    page.get_by_text("Sign in", exact=True).last.click()
    page.get_by_label("Username").wait_for(state="detached", timeout=30_000)
    create = page.get_by_text("Create tenant", exact=True)
    try:
        create.wait_for(timeout=3_000)
    except Exception:
        return
    page.get_by_label("Tenant name").fill("layout-audit")
    create.click()
    create.wait_for(state="detached", timeout=60_000)


def signed_in_state(browser: Browser, base: str) -> object | None:
    """Signs in once; every scenario starts from a fresh context with that session."""
    if not os.environ.get("MIB_BEACON_AUDIT_USERNAME"):
        return None
    context = browser.new_context()
    try:
        sign_in_if_asked(context.new_page(), base)
        return context.storage_state()
    finally:
        context.close()


def run_query(
    page: Page,
    base: str,
    fixture: FixtureConfig,
    operation: str,
    oid: str,
    *,
    wait_for_results: bool = True,
) -> dict[str, object]:
    open_route(page, base, "results")
    page.get_by_role("radiogroup", name="Operation").first.wait_for(timeout=30_000)
    fill_fixture_target(page, fixture)
    if operation != "Get":
        visible(page.get_by_role("radio", name=operation, exact=True)).click()
    visible(page.get_by_label("OID")).fill(oid)
    run_button = visible(page.get_by_role("button", name=f"Run {operation}", exact=True))
    run_button.click()
    if wait_for_results:
        page.get_by_text(re.compile(r"\b[1-9][0-9]* (results?|varbinds?)\b", re.I)).first.wait_for(
            timeout=20_000
        )
    return {"operation": operation, "oid": oid, "url": page.url}


def ensure_profile(
    page: Page,
    base: str,
    fixture: FixtureConfig,
    *,
    name: str | None = None,
    port: str | None = None,
) -> str:
    profile_name = name or fixture.profile_name
    profile_port = port or fixture.port
    open_route(page, base, "agents")
    page.get_by_role("heading", name="Agents", exact=True).first.wait_for(timeout=10_000)
    existing = page.get_by_text(profile_name, exact=True)
    if any(existing.nth(index).is_visible() for index in range(existing.count())):
        return profile_name
    visible(page.get_by_role("button", name="New profile", exact=True)).click()
    page.get_by_text("Add profile", exact=True).last.wait_for()
    visible(page.get_by_label("Name", exact=True)).fill(profile_name)
    visible(page.get_by_label("Host", exact=True)).fill(fixture.host)
    visible(page.get_by_label("Port", exact=True)).fill(profile_port)
    community = page.get_by_label(re.compile(r"^Community"))
    if community.count():
        visible(community).fill(fixture.community)
    visible(page.get_by_role("button", name="Create profile", exact=True)).click()
    page.get_by_text(profile_name, exact=True).first.wait_for(timeout=15_000)
    return profile_name


def ensure_two_profiles(page: Page, base: str, fixture: FixtureConfig) -> tuple[str, str]:
    first = ensure_profile(page, base, fixture, name=fixture.profile_name)
    second = ensure_profile(page, base, fixture, name=fixture.second_profile_name)
    return first, second


def select_tool(page: Page, base: str, label: str) -> None:
    open_route(page, base, "tools")
    page.get_by_role("tab", name="Graphs", exact=True).first.wait_for(timeout=10_000)
    show_tool_tab(page, label)


def show_tool_tab(page: Page, label: str) -> None:
    tab = page.get_by_role("tab", name=label, exact=True)
    page.get_by_role("tab", name="Graphs", exact=True).first.wait_for(timeout=10_000)
    if not tab.filter(visible=True).count():
        # The other tools are listed in the More menu; a chosen one gets its own tab.
        visible(page.get_by_role("button", name="More", exact=True)).click()
        visible(page.get_by_role("dialog").get_by_role("button", name=label, exact=True)).click()
        tab.first.wait_for()
        return
    visible(tab).click()


def select_settings(page: Page, base: str, label: str, heading: str) -> None:
    open_route(page, base, "settings")
    # Wide layouts keep a category column; compact ones list the categories first.
    page.get_by_label("Search settings").first.wait_for(timeout=15_000)
    # "Live MIBs" also names a workbench destination, so stay inside the category list.
    categories = page.get_by_role("navigation", name="Settings categories")
    scope = categories if categories.count() else page
    category = scope.get_by_role("button", name=re.compile(rf"^{re.escape(label)}(,|$)"))
    category.first.wait_for(timeout=15_000)
    visible(category).click()
    target = page.get_by_role("heading", name=heading, exact=True)
    if not target.count():
        target = page.get_by_text(heading, exact=False)
    visible(target).scroll_into_view_if_needed()


def assert_disabled(locator: Any, reason: str) -> None:
    control = visible(locator)
    if control.is_enabled():
        raise AuditFailure(reason)


def verify_share(
    page: Page, trigger: Callable[[], object], *, title: str | None = None
) -> dict[str, object]:
    before = page.evaluate("() => globalThis.__mibBeaconAudit?.shares.length ?? 0")
    trigger()
    page.wait_for_function(
        "before => (globalThis.__mibBeaconAudit?.shares.length ?? 0) > before", arg=before
    )
    payload = page.evaluate("() => globalThis.__mibBeaconAudit.shares.at(-1)")
    if title and title not in str(payload.get("title", "")):
        raise AuditFailure(f"share title did not contain {title!r}: {payload}")
    if not payload.get("message") and not payload.get("text"):
        raise AuditFailure(f"share payload was empty: {payload}")
    return payload


def verify_download(
    page: Page,
    trigger: Callable[[], object],
    *,
    filename: str,
    mime: str,
    kind: Literal["csv", "json", "zip", "pcapng", "text"],
) -> dict[str, object]:
    blob_count = page.evaluate("() => globalThis.__mibBeaconAudit?.blobs.length ?? 0")
    with page.expect_download(timeout=20_000) as pending:
        trigger()
    download: Download = pending.value
    if not re.fullmatch(filename, download.suggested_filename, re.I):
        raise AuditFailure(
            f"download filename {download.suggested_filename!r} does not match {filename!r}"
        )
    failure = download.failure()
    if failure:
        raise AuditFailure(f"download failed: {failure}")
    path = download.path()
    if path is None:
        raise AuditFailure("download completed without an inspectable path")
    payload = Path(path).read_bytes()
    if not payload:
        raise AuditFailure("downloaded artifact is empty")
    page.wait_for_function(
        "before => (globalThis.__mibBeaconAudit?.blobs.length ?? 0) > before", arg=blob_count
    )
    blob = page.evaluate("() => globalThis.__mibBeaconAudit.blobs.at(-1)")
    if not re.fullmatch(mime, str(blob.get("type", "")), re.I):
        raise AuditFailure(f"download MIME {blob.get('type')!r} does not match {mime!r}")
    if int(blob.get("size", -1)) != len(payload):
        raise AuditFailure(f"Blob/download size mismatch: {blob.get('size')} != {len(payload)}")

    entries: list[str] | None = None
    if kind == "zip":
        if not payload.startswith(b"PK\x03\x04"):
            raise AuditFailure("ZIP download does not have a PK local-file signature")
        with zipfile.ZipFile(Path(path)) as archive:
            entries = archive.namelist()
            if not entries:
                raise AuditFailure("ZIP download contains no files")
    elif kind == "pcapng":
        if not payload.startswith(b"\x0a\x0d\x0d\x0a"):
            raise AuditFailure("PCAPNG download has the wrong section-header signature")
    elif kind == "json":
        json.loads(payload.decode("utf-8"))
    elif kind == "csv":
        text_payload = payload.decode("utf-8-sig")
        if "," not in text_payload.splitlines()[0]:
            raise AuditFailure("CSV download has no comma-delimited header")
    elif kind == "text":
        payload.decode("utf-8")

    return {
        "filename": download.suggested_filename,
        "mime": blob["type"],
        "size": len(payload),
        "sha256": hashlib.sha256(payload).hexdigest(),
        "signature": payload[:8].hex(),
        "zipEntries": entries,
    }


def scenario_steps(route: str, *steps: str) -> tuple[str, ...]:
    return (f"Open #/{route}.", *steps)


def scenarios(base: str, fixture: FixtureConfig) -> list[Scenario]:
    return [*route_scenarios(base), *interaction_scenarios(base, fixture)]


def interaction_scenarios(base: str, fixture: FixtureConfig) -> list[Scenario]:
    """Declare every browser feature path separately so omissions stay visible."""

    def phone_more_success(page: Page) -> dict[str, object]:
        destinations = {
            "Live MIBs": "live-mibs",
            "Agents": "agents",
            "Settings": "settings",
            "MIB Workspace": "mibs",
        }
        visited: list[str] = []
        open_route(page, base, "browse")
        for label, route in destinations.items():
            visible(page.get_by_role("tab", name="More", exact=True)).click()
            visible(page.get_by_role("menuitem", name=label, exact=True)).click()
            page.wait_for_url(re.compile(fr"#/{re.escape(route)}$"))
            visited.append(route)
        return {"visited": visited}

    def phone_more_cancel(page: Page) -> dict[str, object]:
        open_route(page, base, "browse")
        visible(page.get_by_role("tab", name="More", exact=True)).click()
        page.get_by_role("menuitem", name="Settings", exact=True).wait_for()
        page.keyboard.press("Escape")
        page.get_by_role("menuitem", name="Settings", exact=True).wait_for(state="hidden")
        return {"url": page.url}

    def palette_fallback(page: Page) -> dict[str, object]:
        open_route(page, base, "browse")
        palette_button = page.locator(
            '[aria-label="Open command palette"], [aria-label="Command palette"]'
        ).filter(visible=True)
        palette_button.wait_for()
        palette_button.click()
        palette = page.get_by_label("Command palette input")
        palette.fill("start ports")
        visible(page.get_by_text("Tools: Start ports", exact=True)).click()
        page.wait_for_url(re.compile(r"#/tools$"))
        palette.wait_for()
        palette.fill("load interface table")
        visible(page.get_by_text("Load interface table", exact=True)).wait_for()
        return {"fallbackRoute": page.url, "paletteStayedOpen": True}

    def palette_keyboard(page: Page) -> dict[str, object]:
        open_route(page, base, "browse")
        page.locator(
            '[aria-label="Open command palette"], [aria-label="Command palette"]'
        ).filter(visible=True).wait_for()
        page.keyboard.press("Control+Shift+Space")
        palette = page.get_by_label("Command palette input")
        palette.wait_for()
        if not palette.evaluate("element => document.activeElement === element"):
            raise AuditFailure("command palette shortcut did not focus its search input")
        palette.fill("settings")
        page.keyboard.press("ArrowDown")
        page.keyboard.press("Escape")
        palette.wait_for(state="hidden")
        return {"shortcut": "Control+Shift+Space"}

    def palette_cancel(page: Page) -> dict[str, object]:
        open_route(page, base, "browse")
        palette_button = page.locator(
            '[aria-label="Open command palette"], [aria-label="Command palette"]'
        ).filter(visible=True)
        palette_button.wait_for()
        palette_button.click()
        page.get_by_label("Command palette input").wait_for()
        close = page.get_by_label("Close command palette").filter(visible=True)
        close.wait_for()
        close.click(position={"x": 8, "y": 8})
        page.get_by_label("Command palette input").wait_for(state="hidden")
        return {"closed": True}

    def shortcuts_open(page: Page, keyboard: bool = False) -> dict[str, object]:
        open_route(page, base, "browse")
        shortcut_button = page.get_by_role(
            "button", name="Keyboard shortcuts", exact=True
        ).filter(visible=True)
        # Phones list the reference in the More menu of the bottom navigation.
        more = page.get_by_role("tab", name="More", exact=True).filter(visible=True)
        shortcut_button.or_(more).first.wait_for()
        if not keyboard and more.count():
            more.click()
        shortcut_button.wait_for()
        if keyboard:
            page.keyboard.press("?")
        else:
            shortcut_button.click()
        page.get_by_text("Keyboard shortcuts", exact=True).filter(visible=True).last.wait_for()
        page.get_by_text("Ctrl/Cmd + Shift + P", exact=True).filter(visible=True).wait_for()
        return {"openedBy": "keyboard" if keyboard else "button"}

    def shortcuts_cancel(page: Page) -> dict[str, object]:
        shortcuts_open(page, keyboard=True)
        page.keyboard.press("Escape")
        page.get_by_role("button", name="Close", exact=True).wait_for(state="hidden")
        return {"closedWithEscape": True}

    def pane_resize(page: Page, keyboard: bool) -> dict[str, object]:
        # Query is one column by design (setup collapses above the results), so it has no divider.
        routes = ("browse", "traps", "mibs")
        changed: dict[str, list[tuple[str | None, str | None]]] = {}
        size = page.viewport_size
        assert size is not None
        for route in routes:
            page.set_viewport_size(size)
            open_route(page, base, route)
            page.wait_for_timeout(250)
            dividers = page.locator("[role=slider]")
            if not dividers.count():
                raise AuditFailure(f"{route} exposes no accessible pane divider on desktop")
            route_changes: list[tuple[str | None, str | None]] = []
            for index in range(dividers.count()):
                divider = dividers.nth(index)
                if not divider.is_visible():
                    continue
                before = divider.get_attribute("aria-valuenow")
                divider.focus()
                if keyboard:
                    page.keyboard.press("ArrowRight")
                else:
                    box = divider.bounding_box()
                    if not box:
                        raise AuditFailure("visible pane divider has no bounding box")
                    page.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
                    page.mouse.down()
                    page.mouse.move(box["x"] + box["width"] / 2 + 50, box["y"] + box["height"] / 2)
                    page.mouse.up()
                after = divider.get_attribute("aria-valuenow")
                if before == after:
                    raise AuditFailure(f"{route} pane divider did not respond")
                route_changes.append((before, after))
            changed[route] = route_changes
        return {"changed": changed, "input": "keyboard" if keyboard else "pointer"}

    def packet_workflow(page: Page) -> dict[str, object]:
        run_query(page, base, fixture, "Get", "1.3.6.1.2.1.1.1.0")
        visible(page.get_by_label("Open packet console")).click()
        page.get_by_text("mibbeacon://wire", exact=True).wait_for()
        visible(page.get_by_role("button", name="Pause", exact=True)).click()
        page.get_by_text("FEED PAUSED", exact=True).wait_for()
        visible(page.get_by_role("button", name="Resume", exact=True)).click()
        visible(page.get_by_role("button", name="RX", exact=True)).click()
        return {"packetRows": page.locator("text=/← RX|→ TX/").count()}

    def packet_cancel(page: Page) -> dict[str, object]:
        open_route(page, base, "browse")
        visible(page.get_by_label("Open packet console")).click()
        visible(page.get_by_label("Collapse packet console")).click()
        page.get_by_label("Open packet console").wait_for()
        return {"collapsed": True}

    def packet_download(page: Page) -> dict[str, object]:
        run_query(page, base, fixture, "Get", "1.3.6.1.2.1.1.1.0")
        visible(page.get_by_label("Open packet console")).click()
        pcap = visible(page.get_by_role("button", name="PCAPNG", exact=True))
        return verify_download(
            page,
            pcap.click,
            filename=r".+\.pcapng",
            mime=r"application/vnd\.tcpdump\.pcap",
            kind="pcapng",
        )

    def browse_search(page: Page) -> dict[str, object]:
        open_route(page, base, "browse")
        search = visible(page.get_by_placeholder("Search name, OID, or description…"))
        search.fill("sysDescr")
        hit = visible(page.get_by_label(re.compile(r"Open sysDescr at ", re.I)))
        hit.click()
        page.get_by_text("sysDescr", exact=True).last.wait_for()
        return {"selected": "sysDescr"}

    def browse_validation(page: Page) -> dict[str, object]:
        open_route(page, base, "browse")
        search = visible(page.get_by_placeholder("Search name, OID, or description…"))
        search.fill("definitely-not-a-real-mib-node")
        page.get_by_text("No matches", exact=True).wait_for()
        search.fill("1.3.6.1.4.1.55555.999")
        page.get_by_text("OID is not in the loaded catalog", exact=True).wait_for()
        page.get_by_role("button", name=re.compile(r"Resolve", re.I)).wait_for()
        return {"noMatch": True, "numericLookupGate": True}

    def browse_tree(page: Page, keyboard: bool = False) -> dict[str, object]:
        open_route(page, base, "browse")
        branch = visible(page.get_by_role("button", name=re.compile(r"^(Expand|Collapse) iso$")))
        if keyboard:
            branch.focus()
            page.keyboard.press("ArrowRight")
            page.keyboard.press("ArrowLeft")
        else:
            branch.click()
            visible(page.get_by_role("button", name="View details for iso", exact=True)).click()
            page.get_by_role("button", name="Walk here", exact=True).wait_for()
        return {"keyboard": keyboard}

    def browse_action(page: Page, cancel: bool = False) -> dict[str, object]:
        open_route(page, base, "browse")
        if not cancel:
            palette_button = page.locator(
                '[aria-label="Open command palette"], [aria-label="Command palette"]'
            ).filter(visible=True)
            palette_button.wait_for()
            palette_button.click()
            palette = page.get_by_label("Command palette input")
            palette.fill("show snmp operation console")
            visible(page.get_by_text("Show SNMP operation console", exact=True)).click()
            page.get_by_text("SNMP operation console", exact=True).wait_for()
            fill_fixture_target(page, fixture)
        search = visible(page.get_by_placeholder("Search name, OID, or description…"))
        search.fill("sysDescr")
        hit = visible(page.get_by_label(re.compile(r"Open sysDescr at ", re.I)))
        if cancel:
            hit.click(button="right")
            visible(page.get_by_role("button", name="Cancel", exact=True)).click()
            page.get_by_role("button", name="View details", exact=True).wait_for(state="hidden")
            return {"contextMenuCancelled": True}
        hit.click()
        visible(page.get_by_role("button", name="Get", exact=True)).click()
        page.get_by_text(re.compile(r"\b1 (results?|varbinds?)\b", re.I)).first.wait_for(timeout=20_000)
        return {"operationConsole": True}

    def live_success(page: Page) -> dict[str, object]:
        profile = ensure_profile(page, base, fixture)
        select_settings(page, base, "Live MIBs", "Live MIBs")
        visible(page.get_by_role("button", name=re.compile(r"^Configuration scope:"))).click()
        visible(page.get_by_text(profile, exact=True)).click()
        # Agent overrides load asynchronously after the scope chip changes;
        # do not inspect or mutate the still-visible global draft.
        page.wait_for_timeout(500)
        show_read_only = visible(
            page.get_by_role("switch", name=re.compile(r"Show read-only objects", re.I))
        )
        if not show_read_only.is_checked():
            show_read_only.click()
            visible(page.get_by_text("Unsaved changes.", exact=True)).wait_for()
            save = visible(page.get_by_role("button", name="Save changes", exact=True))
            page.once("dialog", lambda dialog: dialog.accept())
            save.click()
            visible(page.get_by_text("Saved successfully.", exact=True)).wait_for(
                timeout=15_000
            )
        open_route(page, base, "live-mibs")
        # The target is one select, not a row of profile chips.
        visible(page.get_by_role("button", name=re.compile(r"^Agent: "))).click()
        visible(page.get_by_role("dialog").get_by_role("button", name=profile, exact=True)).click()
        search = visible(page.get_by_label("Search MIB catalog"))
        search.fill("sysDescr")
        visible(
            page.get_by_role("button", name=re.compile(r"Use sysDescr at .* as the Live MIB scope"))
        ).click()
        page.get_by_text(re.compile(r"sysDescr", re.I)).last.wait_for(timeout=20_000)
        page.get_by_text(re.compile(r"[1-9][0-9]* values?", re.I)).first.wait_for(timeout=20_000)
        return {"profile": profile, "scope": "sysDescr"}

    def live_validation(page: Page) -> dict[str, object]:
        open_route(page, base, "live-mibs")
        search = visible(page.get_by_label("Search MIB catalog"))
        search.fill("definitely-not-a-live-mib-node")
        page.get_by_text("No catalog matches", exact=True).wait_for()
        return {"noMatches": True}

    def live_cancel(page: Page) -> dict[str, object]:
        open_route(page, base, "live-mibs")
        visible(page.get_by_role("button", name="New profile", exact=True)).click()
        page.get_by_text("Create Live MIB agent", exact=True).wait_for()
        visible(page.get_by_role("button", name="Cancel", exact=True)).click()
        page.get_by_text("Create Live MIB agent", exact=True).wait_for(state="hidden")
        return {"creationCancelled": True}

    def query_all_reads(page: Page) -> dict[str, object]:
        observations = []
        observations.append(run_query(page, base, fixture, "Get", "1.3.6.1.2.1.1.1.0"))
        observations.append(run_query(page, base, fixture, "Get Next", "1.3.6.1.2.1.1.1.0"))
        observations.append(run_query(page, base, fixture, "Get Bulk", "1.3.6.1.2.1.1"))
        observations.append(run_query(page, base, fixture, "Walk", "1.3.6.1.2.1.1"))
        return {"operations": observations}

    def query_failure(page: Page) -> dict[str, object]:
        open_route(page, base, "results")
        visible(page.get_by_label("Host", exact=True)).fill("127.0.0.1")
        visible(page.get_by_label("Port")).fill("1")
        visible(page.get_by_label("Community")).fill(fixture.community)
        visible(page.get_by_label("OID")).fill("1.3.6.1.2.1.1.1.0")
        visible(page.get_by_role("button", name="Run Get", exact=True)).click()
        page.get_by_text(re.compile(r"timeout|timed out|socket|failed", re.I)).first.wait_for(
            timeout=20_000
        )
        return {"unreachablePort": 1}

    def query_walk_cancel(page: Page) -> dict[str, object]:
        run_query(
            page,
            base,
            fixture,
            "Walk",
            os.environ.get("MIB_BEACON_AUDIT_SLOW_WALK_OID", "1.3.6.1"),
            wait_for_results=False,
        )
        stop = visible(page.get_by_role("button", name="Stop walk", exact=True))
        stop.click()
        stop.wait_for(state="hidden", timeout=10_000)
        return {"cancelled": True}

    def query_set_validation(page: Page) -> dict[str, object]:
        open_route(page, base, "results")
        fill_fixture_target(page, fixture)
        visible(page.get_by_role("radio", name="Set", exact=True)).click()
        visible(page.get_by_label("OID")).fill("invalid")
        visible(page.get_by_label("Value", exact=True)).fill("")
        assert_disabled(
            page.get_by_role("button", name="Review Set request", exact=True),
            "invalid Set draft left Review enabled",
        )
        visible(page.get_by_text(re.compile(r"OID|value", re.I))).wait_for()
        return {"reviewDisabled": True}

    def prepare_set_review(page: Page) -> None:
        open_route(page, base, "results")
        fill_fixture_target(page, fixture)
        visible(page.get_by_role("radio", name="Set", exact=True)).click()
        visible(page.get_by_label("OID")).fill(
            os.environ.get("MIB_BEACON_AUDIT_WRITABLE_OID", "1.3.6.1.4.1.55555.1.0")
        )
        visible(page.get_by_role("button", name=re.compile(r"^Wire type: "))).click()
        visible(page.get_by_role("dialog").get_by_role("button", name="Integer", exact=True)).click()
        visible(page.get_by_label("Value", exact=True)).fill("7")
        page.wait_for_timeout(1_000)
        visible(page.get_by_role("button", name="Review Set request", exact=True)).click()
        page.get_by_text("Confirm Set request", exact=True).wait_for()

    def query_set_cancel(page: Page) -> dict[str, object]:
        prepare_set_review(page)
        visible(page.get_by_role("button", name="Cancel", exact=True)).click()
        page.get_by_text("Confirm Set request", exact=True).wait_for(state="hidden")
        return {"cancelledBeforeWrite": True}

    def query_set_success(page: Page) -> dict[str, object]:
        prepare_set_review(page)
        page.wait_for_timeout(500)
        visible(page.get_by_role("button", name="Send Set", exact=True)).click()
        page.get_by_text(re.compile(r"\b1 (results?|varbinds?)\b", re.I)).first.wait_for(timeout=20_000)
        return {"writableFixtureValue": 7}

    def query_table(page: Page) -> dict[str, object]:
        open_route(page, base, "results")
        fill_fixture_target(page, fixture)
        visible(page.get_by_label("OID")).fill("1.3.6.1.2.1.2.2")
        visible(page.get_by_role("radio", name="Get Next", exact=True)).click()
        visible(page.get_by_role("button", name="Run Get Next", exact=True)).click()
        page.get_by_text(re.compile(r"\b[1-9][0-9]* (results?|varbinds?)\b", re.I)).first.wait_for(
            timeout=20_000
        )
        open_table = visible(page.get_by_role("button", name="Open table", exact=True))
        open_table.click()
        page.get_by_text(re.compile(r"^Table View ·", re.I)).wait_for(timeout=20_000)
        if urlparse(page.url).fragment != "/results":
            raise AuditFailure(f"Table View left Query for {page.url}")
        visible(page.get_by_role("button", name="Rotate", exact=True)).click()
        visible(page.get_by_role("button", name="Close", exact=True)).click()
        return {"url": page.url, "renderedInQuery": True}

    def query_results_layout(page: Page) -> dict[str, object]:
        """A populated result list stays usable and its toolbar stays reachable."""
        sign_in_if_asked(page, base)
        run_query(page, base, fixture, "Walk", "1.3.6.1.2.1.2.2")
        size = page.viewport_size
        assert size is not None
        controls = [
            page.get_by_label("Search results"),
            page.get_by_role("button", name="CSV", exact=True),
            page.get_by_role("button", name="JSON", exact=True),
            page.get_by_role("button", name=re.compile(r"^PDU log")),
        ]
        for control in controls:
            target = visible(control)
            target.scroll_into_view_if_needed()
            box = target.bounding_box()
            if (
                box is None
                or box["x"] < 0
                or box["y"] < 0
                or box["x"] + box["width"] > size["width"] + 1
                or box["y"] + box["height"] > size["height"] + 1
            ):
                raise AuditFailure(f"Result control is clipped at {size}: {box}")
        rows = page.get_by_text(re.compile(r"^if[A-Za-z]+\.\d+$"))
        # Scroll as far as the layout allows, then see how much of the list shows.
        rows.first.evaluate("(element) => element.scrollIntoView({ block: 'start' })")
        shown = 0
        for index in range(rows.count()):
            box = rows.nth(index).bounding_box()
            if box and box["y"] >= 0 and box["y"] + box["height"] <= size["height"]:
                shown += 1
        if shown < 3:
            raise AuditFailure(f"Only {shown} result rows are visible at {size}")
        overflow = page.evaluate("document.documentElement.scrollWidth - innerWidth")
        if overflow > 1:
            raise AuditFailure(f"Page overflows horizontally by {overflow}px at {size}")
        return {"visibleRows": shown, "viewport": size}

    def query_saved(page: Page) -> dict[str, object]:
        profile = ensure_profile(page, base, fixture)
        run_query(page, base, fixture, "Get", "1.3.6.1.2.1.1.1.0")
        snapshot = f"audit-snapshot-{datetime.now(timezone.utc).strftime('%H%M%S%f')}"
        if not page.get_by_label("Snapshot name").filter(visible=True).count():
            visible(page.get_by_role("button", name="Saved work", exact=True)).click()
        visible(page.get_by_label("Snapshot name")).fill(snapshot)
        visible(page.get_by_role("button", name="Save snapshot", exact=True)).click()
        page.get_by_role("button", name=re.compile(fr"Open {re.escape(snapshot)}")).wait_for(
            timeout=15_000
        )
        visible(page.get_by_role("button", name=f"Delete {snapshot}", exact=True)).click()
        return {"profile": profile, "snapshot": snapshot}

    def query_saved_cancel(page: Page) -> dict[str, object]:
        open_route(page, base, "results")
        visible(page.get_by_role("button", name=re.compile(r"^Save (current target )?as profile$"))).click()
        page.get_by_text("Create a profile here", exact=True).wait_for()
        visible(page.get_by_role("button", name="Cancel", exact=True)).click()
        page.get_by_text("Create a profile here", exact=True).wait_for(state="hidden")
        return {"inlineProfileCancelled": True}

    def query_exports(page: Page) -> dict[str, object]:
        run_query(page, base, fixture, "Get", "1.3.6.1.2.1.1.1.0")
        csv_result = verify_download(
            page,
            visible(page.get_by_role("button", name="CSV", exact=True)).click,
            filename=r"mibbeacon-results\.csv",
            mime=r"text/csv",
            kind="csv",
        )
        json_result = verify_download(
            page,
            visible(page.get_by_role("button", name="JSON", exact=True)).click,
            filename=r"mibbeacon-results\.json",
            mime=r"application/json",
            kind="json",
        )
        return {"csv": csv_result, "json": json_result}

    def agent_profile_success(page: Page) -> dict[str, object]:
        profile = ensure_profile(page, base, fixture)
        row = page.get_by_text(profile, exact=True).first.locator("xpath=ancestor::*[@role='none'][1]")
        test_buttons = page.get_by_role("button", name="Test", exact=True)
        visible(test_buttons).click()
        page.get_by_text(re.compile(r"Connection succeeded", re.I)).first.wait_for(timeout=20_000)
        return {"profile": profile, "tested": True, "rowHint": row.count()}

    def agent_validation(page: Page) -> dict[str, object]:
        open_route(page, base, "agents")
        visible(page.get_by_role("button", name="New profile", exact=True)).click()
        visible(page.get_by_label("Name")).fill("Invalid audit target")
        visible(page.get_by_label("Host", exact=True)).fill("")
        visible(page.get_by_label("Port")).fill("70000")
        visible(page.get_by_role("button", name="Create profile", exact=True)).click()
        page.get_by_text(re.compile(r"host|port|required|range|invalid", re.I)).last.wait_for()
        return {"rejectedInvalidDraft": True}

    def agent_cancel(page: Page) -> dict[str, object]:
        open_route(page, base, "agents")
        visible(page.get_by_role("button", name="New profile", exact=True)).click()
        visible(page.get_by_role("button", name="Cancel", exact=True)).click()
        page.get_by_text("Add profile", exact=True).wait_for(state="hidden")
        return {"cancelled": True}

    def agent_group_success(page: Page) -> dict[str, object]:
        profile = ensure_profile(page, base, fixture)
        open_route(page, base, "agents")
        if page.get_by_label("Agent management section").count():
            visible(page.get_by_role("tab", name=re.compile(r"Groups"))).click()
        group = f"audit-group-{datetime.now(timezone.utc).strftime('%H%M%S%f')}"
        visible(page.get_by_label("Group name")).fill(group)
        visible(page.get_by_role("button", name=profile, exact=True)).click()
        visible(page.get_by_role("button", name="Create group", exact=True)).click()
        page.get_by_text(group, exact=True).wait_for(timeout=15_000)
        visible(page.get_by_role("button", name="Delete", exact=True).last).click()
        return {"group": group}

    def agent_group_cancel(page: Page) -> dict[str, object]:
        ensure_profile(page, base, fixture)
        open_route(page, base, "agents")
        if page.get_by_label("Agent management section").count():
            visible(page.get_by_role("tab", name=re.compile(r"Groups"))).click()
        visible(page.get_by_label("Group name")).fill("")
        assert_disabled(
            page.get_by_role("button", name="Create group", exact=True),
            "empty group draft left Create group enabled",
        )
        return {"emptyDraftNotSubmitted": True}

    def open_trap_tab(page: Page, label: str) -> None:
        visible(page.get_by_role("tab", name=label, exact=True)).click()

    def trap_receiver_button(page: Page, label: str) -> Any:
        return page.get_by_role("button", name=label, exact=True)

    def open_receiver_options(page: Page) -> None:
        if not page.get_by_label("Listen port").filter(visible=True).count():
            visible(page.get_by_role("button", name="Options", exact=True)).click()

    def stop_receiver(page: Page) -> None:
        page.once("dialog", lambda dialog: dialog.accept())
        visible(trap_receiver_button(page, "Stop")).click()
        trap_receiver_button(page, "Start").wait_for(timeout=15_000)

    def trap_receiver_start(page: Page) -> None:
        open_route(page, base, "traps")
        start = trap_receiver_button(page, "Start")
        stop = trap_receiver_button(page, "Stop")
        start.or_(stop).first.wait_for(timeout=15_000)
        if stop.filter(visible=True).count():
            stop_receiver(page)
        open_receiver_options(page)
        visible(page.get_by_label("Listen port")).fill(fixture.trap_port)
        visible(start).click()
        stop.wait_for(timeout=15_000)
        page.get_by_text(f"Receiving on UDP {fixture.trap_port}").wait_for(timeout=15_000)

    def trap_receiver_success(page: Page) -> dict[str, object]:
        trap_receiver_start(page)
        stop_receiver(page)
        return {"port": fixture.trap_port, "startedAndStopped": True}

    def trap_receiver_failure(page: Page) -> dict[str, object]:
        open_route(page, base, "traps")
        start = trap_receiver_button(page, "Start")
        stop = trap_receiver_button(page, "Stop")
        start.or_(stop).first.wait_for(timeout=15_000)
        if stop.filter(visible=True).count():
            stop_receiver(page)
        open_receiver_options(page)
        visible(page.get_by_label("Listen port")).fill("70000")
        visible(start).click()
        page.get_by_text("Enter a listen port from 1 to 65535.").first.wait_for(timeout=10_000)
        if stop.filter(visible=True).count():
            raise AuditFailure("receiver started on an out-of-range port")
        return {"invalidPort": 70000}

    def trap_receiver_cancel(page: Page) -> dict[str, object]:
        trap_receiver_start(page)
        page.once("dialog", lambda dialog: dialog.dismiss())
        visible(trap_receiver_button(page, "Stop")).click()
        page.wait_for_timeout(500)
        trap_receiver_button(page, "Stop").wait_for()
        stop_receiver(page)
        return {"dismissedStopKeptReceiver": True}

    def open_trap_composer(page: Page) -> None:
        open_route(page, base, "traps")
        open_trap_tab(page, "Send")
        visible(page.get_by_role("button", name="Compose trap", exact=True)).click()
        page.get_by_text("Compose notification", exact=True).wait_for()

    def fill_trap(page: Page, *, valid: bool = True) -> None:
        visible(page.get_by_label("Host", exact=True)).fill(fixture.host)
        visible(page.get_by_label("Port")).fill(fixture.trap_port)
        if page.get_by_label("Community").count():
            visible(page.get_by_label("Community")).fill(fixture.community)
        visible(page.get_by_label("Trap OID")).fill(
            "1.3.6.1.6.3.1.1.5.3" if valid else "invalid"
        )

    def trap_sender_success(page: Page) -> dict[str, object]:
        trap_receiver_start(page)
        open_trap_tab(page, "Send")
        visible(page.get_by_role("button", name="Compose trap", exact=True)).click()
        fill_trap(page)
        visible(page.get_by_role("button", name="Send trap", exact=True)).click()
        page.get_by_text("Compose notification", exact=True).wait_for(state="hidden", timeout=15_000)
        open_trap_tab(page, "Inbox")
        page.get_by_text(re.compile(r"linkDown|1\.3\.6\.1\.6\.3\.1\.1\.5\.3", re.I)).first.wait_for(
            timeout=20_000
        )
        return {"sentTo": f"{fixture.host}:{fixture.trap_port}", "captured": True}

    def trap_sender_validation(page: Page) -> dict[str, object]:
        open_trap_composer(page)
        fill_trap(page, valid=False)
        page.get_by_text("Trap OID must be a complete numeric OID.", exact=True).wait_for()
        assert_disabled(
            page.get_by_role("button", name=re.compile(r"^Send (trap|inform)$")),
            "invalid Trap OID left Send enabled",
        )
        return {"invalidOidRejected": True}

    def trap_sender_cancel(page: Page) -> dict[str, object]:
        open_trap_composer(page)
        visible(page.get_by_role("button", name="Cancel", exact=True)).click()
        page.get_by_text("Compose notification", exact=True).wait_for(state="hidden")
        return {"cancelled": True}

    def open_trap_filters(page: Page) -> None:
        open_route(page, base, "traps")
        visible(page.get_by_role("button", name="Filters", exact=True)).click()
        page.get_by_label("Saved filter name").wait_for()

    def trap_persistence(page: Page) -> dict[str, object]:
        open_trap_filters(page)
        name = f"audit-filter-{datetime.now(timezone.utc).strftime('%H%M%S%f')}"
        visible(page.get_by_label("Source IP/prefix")).fill("127.0.0.1/32")
        visible(page.get_by_label("Saved filter name")).fill(name)
        visible(page.get_by_role("button", name="Save filter", exact=True)).click()
        page.get_by_role("button", name=name, exact=True).wait_for(timeout=15_000)
        # Each saved filter chip is followed by its own Delete control; ours is the newest.
        page.once("dialog", lambda dialog: dialog.accept())
        chip = page.get_by_role("button", name=name, exact=True)
        visible(chip.locator('xpath=following::*[self::button or @role="button"][1]')).click()
        chip.wait_for(state="hidden", timeout=15_000)
        return {"filter": name}

    def trap_persistence_cancel(page: Page) -> dict[str, object]:
        open_trap_filters(page)
        visible(page.get_by_label("Saved filter name")).fill("")
        assert_disabled(
            page.get_by_role("button", name="Save filter", exact=True),
            "empty trap filter name left Save filter enabled",
        )
        return {"emptyFilterNotSaved": True}

    def trap_exports(page: Page) -> dict[str, object]:
        open_route(page, base, "traps")
        results = {}
        for kind in ("CSV", "JSON"):
            visible(page.get_by_role("button", name="Export", exact=True)).click()
            results[kind.lower()] = verify_download(
                page,
                visible(page.get_by_role("button", name=f"Export {kind}", exact=True)).click,
                filename=rf"mibbeacon-traps\.{kind.lower()}",
                mime=r"text/csv;charset=utf-8" if kind == "CSV" else r"application/json;charset=utf-8",
                kind=kind.lower(),
            )
            if page.get_by_role("button", name=f"Export {kind}", exact=True).filter(visible=True).count():
                visible(page.get_by_role("button", name="Export", exact=True)).click()
        return results

    def tools_navigation(page: Page) -> dict[str, object]:
        labels = [
            "Graphs",
            "Watches",
            "Discovery",
            "Compare",
            "Ports",
            "Switch map",
            "Cisco snapshot",
            "Ping / trace",
            "Exports",
        ]
        open_route(page, base, "tools")
        visited = []
        for label in labels:
            show_tool_tab(page, label)
            visited.append(label)
            Audit._assert_page_layout(page)
        return {"sections": visited}

    def pick_option(page: Page, label: str, option: str) -> None:
        """Choose an entry of a Tools drop-down, named "label: value"."""
        trigger = page.get_by_role("button", name=re.compile(rf"^{re.escape(label)}: "))
        visible(trigger).click()
        entry = page.get_by_role("button", name=re.compile(rf"^{re.escape(option)}($|, )"))
        visible(entry).click()

    def walk_text_source(page: Page) -> None:
        visible(page.get_by_role("radio", name="Walk text", exact=True)).click()

    def graph_target(page: Page) -> str:
        profile = ensure_profile(page, base, fixture)
        select_tool(page, base, "Graphs")
        visible(page.get_by_role("button", name="Add series", exact=True)).click()
        pick_option(page, "Target", profile)
        return profile

    def create_series(page: Page, name: str) -> None:
        graph_target(page)
        visible(page.get_by_label("Name")).fill(name)
        visible(page.get_by_label("Numeric OID")).fill("1.3.6.1.2.1.1.3.0")
        visible(page.get_by_label("Interval ms")).fill("60000")
        visible(page.get_by_role("button", name="Create series", exact=True)).click()
        page.get_by_text(name, exact=True).last.wait_for(timeout=15_000)

    def delete_series(page: Page, name: str) -> None:
        visible(page.get_by_role("button", name=f"Actions for {name}", exact=True)).click()
        page.once("dialog", lambda dialog: dialog.accept())
        visible(page.get_by_text(re.compile(r"^Delete( series)?$"))).click()
        page.get_by_role("button", name=f"Actions for {name}", exact=True).wait_for(
            state="hidden", timeout=15_000
        )

    def tools_graph_success(page: Page) -> dict[str, object]:
        name = f"audit-series-{datetime.now(timezone.utc).strftime('%H%M%S%f')}"
        create_series(page, name)
        visible(page.get_by_role("button", name="Sample now", exact=True)).click()
        page.wait_for_timeout(500)
        visible(page.get_by_role("button", name="Pause", exact=True)).click()
        visible(page.get_by_role("button", name="Resume", exact=True)).click()
        delete_series(page, name)
        return {"series": name}

    def tools_graph_validation(page: Page) -> dict[str, object]:
        graph_target(page)
        visible(page.get_by_label("Numeric OID")).fill("not-an-oid")
        visible(page.get_by_label("Interval ms")).fill("0")
        visible(page.get_by_role("button", name="Create series", exact=True)).click()
        page.get_by_text(re.compile(r"OID|interval|invalid|range", re.I)).last.wait_for(timeout=10_000)
        return {"invalidSeriesRejected": True}

    def tools_graph_cancel(page: Page) -> dict[str, object]:
        select_tool(page, base, "Graphs")
        visible(page.get_by_role("button", name="Add series", exact=True)).click()
        button = page.get_by_role("button", name=re.compile(r"Add (an SNMP )?target"), exact=False)
        visible(button).click()
        page.get_by_text("Add an SNMP target", exact=True).last.wait_for()
        visible(page.get_by_role("button", name="Cancel", exact=True)).click()
        return {"targetCreationCancelled": True}

    def tools_graph_download(page: Page) -> dict[str, object]:
        name = f"audit-export-{datetime.now(timezone.utc).strftime('%H%M%S%f')}"
        create_series(page, name)
        visible(page.get_by_role("button", name="Sample now", exact=True)).click()
        page.wait_for_timeout(500)
        visible(page.get_by_role("button", name="Export", exact=True)).click()
        result = verify_download(
            page,
            visible(page.get_by_role("button", name=f"CSV: {name}", exact=True)).click,
            filename=rf"{re.escape(name)}\.csv",
            mime=r"text/csv;charset=utf-8",
            kind="csv",
        )
        delete_series(page, name)
        return result

    def tools_watch_success(page: Page) -> dict[str, object]:
        series = f"audit-watch-series-{datetime.now(timezone.utc).strftime('%H%M%S%f')}"
        create_series(page, series)
        show_tool_tab(page, "Watches")
        new_watch = page.get_by_role("button", name="New watch", exact=True)
        if new_watch.filter(visible=True).count():
            visible(new_watch).click()
        pick_option(page, "Series", series)
        name = f"audit-watch-{datetime.now(timezone.utc).strftime('%H%M%S%f')}"
        visible(page.get_by_label("Name")).fill(name)
        visible(page.get_by_label("Threshold")).fill("1")
        visible(page.get_by_role("button", name="Save watch", exact=True)).click()
        page.get_by_text(name, exact=True).wait_for(timeout=15_000)
        visible(page.get_by_role("button", name=f"Actions for {name}", exact=True)).click()
        visible(page.get_by_text("Delete", exact=True).last).click()
        return {"watch": name}

    def tools_watch_validation(page: Page) -> dict[str, object]:
        select_tool(page, base, "Watches")
        assert_disabled(
            page.get_by_role("button", name="Save watch", exact=True),
            "watch without a series left Save enabled",
        )
        return {"missingSeriesGated": True}

    def tools_discovery_success(page: Page) -> dict[str, object]:
        profile = ensure_profile(page, base, fixture)
        select_tool(page, base, "Discovery")
        visible(page.get_by_label("CIDR or inclusive range")).fill(f"{fixture.host}/32")
        visible(page.get_by_label(re.compile(r"Ad-hoc v2c communities"))).fill("")
        visible(page.get_by_role("button", name=profile, exact=True)).click()
        visible(page.get_by_role("button", name="Start", exact=True)).click()
        page.get_by_role("button", name="Save agent", exact=True).wait_for(timeout=25_000)
        return {"target": f"{fixture.host}/32"}

    def tools_discovery_validation(page: Page) -> dict[str, object]:
        select_tool(page, base, "Discovery")
        visible(page.get_by_label(re.compile(r"Ad-hoc v2c communities"))).fill("")
        assert_disabled(
            page.get_by_role("button", name="Start", exact=True),
            "discovery without credentials left Start enabled",
        )
        return {"credentialGate": True}

    def tools_discovery_cancel(page: Page) -> dict[str, object]:
        profile = ensure_profile(page, base, fixture)
        select_tool(page, base, "Discovery")
        visible(page.get_by_label("CIDR or inclusive range")).fill(
            os.environ.get("MIB_BEACON_AUDIT_SLOW_DISCOVERY_RANGE", "127.0.0.1-127.0.0.20")
        )
        visible(page.get_by_label(re.compile(r"Ad-hoc v2c communities"))).fill("")
        visible(page.get_by_role("button", name=profile, exact=True)).click()
        visible(page.get_by_role("button", name="Start", exact=True)).click()
        cancel = wait_enabled(page, page.get_by_role("button", name="Cancel", exact=True))
        if not cancel.is_enabled():
            raise AuditFailure("programmable discovery completed before cancellation could be tested")
        page.once("dialog", lambda dialog: dialog.accept())
        cancel.click()
        return {"cancelled": True}

    def tools_compare_success(page: Page) -> dict[str, object]:
        select_tool(page, base, "Compare")
        walk_text_source(page)
        visible(page.get_by_label("Walk A (-On numeric output)")).fill(
            ".1.3.6.1.2.1.1.1.0 = STRING: one\n.1.3.6.1.2.1.1.3.0 = Timeticks: 10"
        )
        visible(page.get_by_label("Walk B (-On numeric output)")).fill(
            ".1.3.6.1.2.1.1.1.0 = STRING: two\n.1.3.6.1.2.1.1.3.0 = Timeticks: 10"
        )
        visible(page.get_by_role("button", name="Parse & diff", exact=True)).click()
        page.get_by_text(re.compile(r"Aligned diff · 1 rows?", re.I)).wait_for(timeout=10_000)
        return {"rows": 1}

    def tools_compare_validation(page: Page) -> dict[str, object]:
        select_tool(page, base, "Compare")
        walk_text_source(page)
        visible(page.get_by_label("Walk A (-On numeric output)")).fill("not snmpwalk output")
        visible(page.get_by_label("Walk B (-On numeric output)")).fill("")
        visible(page.get_by_role("button", name="Parse & diff", exact=True)).click()
        page.get_by_text(re.compile(r"invalid|parse|numeric|no rows", re.I)).last.wait_for(timeout=10_000)
        return {"invalidTextRejected": True}

    def tools_compare_download(page: Page) -> dict[str, object]:
        tools_compare_success(page)
        return verify_download(
            page,
            visible(page.get_by_role("button", name="CSV", exact=True).last).click,
            filename=r".*walk-diff\.csv",
            mime=r"text/csv;charset=utf-8",
            kind="csv",
        )

    def tools_ports_success(page: Page) -> dict[str, object]:
        profile = ensure_profile(page, base, fixture)
        select_tool(page, base, "Ports")
        pick_option(page, "Target", profile)
        visible(page.get_by_role("button", name="Load ifTable / ifXTable", exact=True)).click()
        page.get_by_text(re.compile(r"ADMIN (UP|DOWN|\?)", re.I)).first.wait_for(timeout=30_000)
        return {"profile": profile}

    def tools_ports_cancel(page: Page) -> dict[str, object]:
        profile = ensure_profile(
            page, base, fixture, name="UI Audit Slow Localhost", port="1612"
        )
        select_tool(page, base, "Ports")
        pick_option(page, "Target", profile)
        visible(page.get_by_role("button", name="Load ifTable / ifXTable", exact=True)).click()
        cancel = wait_enabled(page, page.get_by_role("button", name="Cancel", exact=True))
        if not cancel.is_enabled():
            raise AuditFailure("programmable port load completed before cancellation")
        page.once("dialog", lambda dialog: dialog.accept())
        cancel.click()
        return {"cancelled": True}

    def tool_target_gate_cancel(page: Page, section: str) -> dict[str, object]:
        select_tool(page, base, section)
        add = page.get_by_role("button", name=re.compile(r"Add (an SNMP )?target"))
        visible(add).click()
        page.get_by_text("Add an SNMP target", exact=True).last.wait_for()
        visible(page.get_by_role("button", name="Cancel", exact=True).last).click()
        return {"section": section, "cancelled": True}

    def switch_map_success(page: Page) -> dict[str, object]:
        profile = ensure_profile(page, base, fixture)
        select_tool(page, base, "Switch map")
        pick_option(page, "Target", profile)
        visible(page.get_by_role("button", name="Probe", exact=True)).click()
        page.get_by_text("Capability probe", exact=True).wait_for(timeout=30_000)
        visible(page.get_by_role("button", name="Run and save", exact=True)).click()
        page.get_by_label("Filter MAC, IP, interface or neighbor").wait_for(timeout=30_000)
        return {"profile": profile}

    def cisco_success(page: Page) -> dict[str, object]:
        profile = ensure_profile(page, base, fixture)
        select_tool(page, base, "Cisco snapshot")
        pick_option(page, "Target", profile)
        visible(page.get_by_role("button", name="Probe Cisco", exact=True)).click()
        page.get_by_text("Capability probe", exact=True).wait_for(timeout=30_000)
        visible(page.get_by_role("button", name="Run snapshot", exact=True)).click()
        page.get_by_text("History", exact=True).wait_for(timeout=40_000)
        return {"profile": profile}

    def reachability_success(page: Page) -> dict[str, object]:
        select_tool(page, base, "Ping / trace")
        visible(page.get_by_label("Host or address")).fill("127.0.0.1")
        visible(page.get_by_label("Count (1–20)")).fill("1")
        visible(page.get_by_role("button", name="Run", exact=True)).click()
        page.get_by_text("Ping statistics", exact=True).wait_for(timeout=20_000)
        return {"host": "127.0.0.1"}

    def reachability_failure(page: Page) -> dict[str, object]:
        select_tool(page, base, "Ping / trace")
        visible(page.get_by_label("Host or address")).fill("invalid host name !")
        visible(page.get_by_role("button", name="Run", exact=True)).click()
        page.get_by_text(re.compile(r"invalid|unknown|failed|not found", re.I)).last.wait_for(
            timeout=20_000
        )
        return {"invalidHostRejected": True}

    def reachability_cancel(page: Page) -> dict[str, object]:
        select_tool(page, base, "Ping / trace")
        visible(page.get_by_label("Host or address")).fill(
            os.environ.get("MIB_BEACON_AUDIT_SLOW_REACHABILITY_HOST", "127.0.0.1")
        )
        visible(page.get_by_label("Count (1–20)")).fill("20")
        visible(page.get_by_label("Interval ms (Unix)")).fill("1000")
        visible(page.get_by_role("button", name="Run", exact=True)).click()
        cancel = wait_enabled(page, page.get_by_role("button", name="Cancel", exact=True))
        if not cancel.is_enabled():
            raise AuditFailure("programmable reachability run completed before cancellation")
        page.once("dialog", lambda dialog: dialog.accept())
        cancel.click()
        return {"cancelled": True}

    def monitoring_prepare(page: Page, *, invalid: bool = False) -> None:
        select_tool(page, base, "Exports")
        visible(page.get_by_label("Export name")).fill("audit-monitoring")
        visible(page.get_by_label("Polling seconds (5–86400)")).fill("1" if invalid else "60")
        visible(page.get_by_label("OID or name of a loaded object")).fill("1.3.6.1.2.1.1.3")
        visible(page.get_by_role("button", name="Add object", exact=True)).click()
        page.get_by_text(re.compile(r"\bsysUpTime\b")).first.wait_for(timeout=15_000)

    def monitoring_success(page: Page) -> dict[str, object]:
        monitoring_prepare(page)
        visible(page.get_by_role("button", name="Validate", exact=True)).click()
        page.once("dialog", lambda dialog: dialog.accept())
        visible(page.get_by_role("button", name="Save confirmed draft", exact=True)).click()
        page.get_by_text(re.compile(r"revision 1", re.I)).wait_for(timeout=15_000)
        return {"saved": True}

    def monitoring_validation(page: Page) -> dict[str, object]:
        monitoring_prepare(page, invalid=True)
        visible(page.get_by_role("button", name="Validate", exact=True)).click()
        page.get_by_text(re.compile(r"interval|polling|5", re.I)).last.wait_for(timeout=15_000)
        return {"invalidIntervalRejected": True}

    def monitoring_download(page: Page) -> dict[str, object]:
        monitoring_success(page)
        visible(page.get_by_role("button", name="Render files", exact=True)).click()
        ready = page.get_by_text(re.compile(r"Ready: \S+\.zip", re.I))
        ready.wait_for(timeout=20_000)
        return verify_download(
            page,
            visible(page.get_by_role("button", name="Download / share", exact=True)).click,
            filename=r".+\.zip",
            mime=r"application/zip",
            kind="zip",
        )

    def open_mib_import(page: Page) -> None:
        open_route(page, base, "mibs")
        paste = page.get_by_label("Or paste MIB text")
        tab = page.get_by_role("tab", name="Paste text", exact=True)
        opener = page.get_by_role("button", name=re.compile(r"^Import( MIBs)?$"))
        paste.or_(tab).or_(opener).filter(visible=True).first.wait_for(timeout=15_000)
        if paste.filter(visible=True).count():
            return
        if not tab.filter(visible=True).count():
            visible(opener).click()
            page.get_by_text("Import MIB", exact=True).last.wait_for()
        visible(tab).click()

    def unload_audit_module(page: Page) -> None:
        unload = page.get_by_role("button", name=f"Unload {AUDIT_MIB_NAME}", exact=True)
        row = page.get_by_role("button", name=f"Open {AUDIT_MIB_NAME} tree")
        if not unload.filter(visible=True).count():
            menu = page.get_by_role("button", name=f"Actions for {AUDIT_MIB_NAME}", exact=True)
            if menu.filter(visible=True).count():
                visible(menu).click()
                unload = page.get_by_text(f"Unload {AUDIT_MIB_NAME}", exact=True)
            else:
                visible(row).click()
        visible(unload).click()
        visible(page.get_by_role("button", name="Unload module", exact=True)).click()
        row.wait_for(state="hidden", timeout=15_000)

    def mib_import_success(page: Page) -> dict[str, object]:
        open_route(page, base, "mibs")
        page.get_by_role("button", name="Open RFC1213-MIB tree").first.wait_for(timeout=15_000)
        if page.get_by_role("button", name=f"Open {AUDIT_MIB_NAME} tree").count():
            unload_audit_module(page)
        open_mib_import(page)
        visible(page.get_by_label("Or paste MIB text")).fill(AUDIT_MIB_TEXT)
        visible(page.get_by_role("button", name="Import pasted text", exact=True)).click()
        page.get_by_text(AUDIT_MIB_NAME, exact=True).first.wait_for(timeout=20_000)
        unload_audit_module(page)
        return {"module": AUDIT_MIB_NAME}

    def mib_import_validation(page: Page) -> dict[str, object]:
        open_mib_import(page)
        visible(page.get_by_label("Or paste MIB text")).fill("not a mib")
        visible(page.get_by_role("button", name="Import pasted text", exact=True)).click()
        page.get_by_role("alert").filter(has_text="no MIB module definition").first.wait_for(
            timeout=15_000
        )
        return {"invalidSourceRejected": True}

    def mib_import_cancel(page: Page) -> dict[str, object]:
        open_mib_import(page)
        page.keyboard.press("Escape")
        page.get_by_label("Or paste MIB text").wait_for(state="hidden")
        return {"cancelled": True}

    def open_mib_workspace(page: Page) -> None:
        open_route(page, base, "mibs")
        visible(page.get_by_role("button", name="Open source workspace", exact=True)).click()
        page.get_by_text("MIB source workspace", exact=True).first.wait_for()

    def create_workspace_document(page: Page, source: str) -> None:
        open_mib_workspace(page)
        if page.get_by_role("button", name="Create from pasted source", exact=True).count():
            visible(page.get_by_label("Paste source")).fill(source)
            visible(page.get_by_role("button", name="Create from pasted source", exact=True)).click()
        else:
            visible(page.get_by_role("button", name="New", exact=True)).click()
            page.wait_for_timeout(500)
            editor = visible(page.get_by_label("MIB draft source"))
            editor.fill(source)
            page.wait_for_timeout(250)
        page.get_by_role("button", name="Validate draft", exact=True).wait_for(timeout=15_000)

    def mib_workspace_success(page: Page) -> dict[str, object]:
        create_workspace_document(page, AUDIT_MIB_TEXT)
        visible(page.get_by_role("button", name="Validate draft", exact=True)).click()
        # "Activate" is only enabled by a successful preview of this exact draft.
        activate = wait_enabled(page, page.get_by_role("button", name="Activate", exact=True), 20_000)
        if not activate.is_enabled():
            raise AuditFailure("validating a correct draft did not allow activation")
        return {"validated": True}

    def mib_workspace_validation(page: Page) -> dict[str, object]:
        create_workspace_document(page, "INVALID DEFINITIONS ::= BEGIN")
        visible(page.get_by_role("button", name="Validate draft", exact=True)).click()
        page.get_by_text("Problems", exact=True).wait_for(timeout=20_000)
        page.get_by_text(re.compile(r"^ERROR( ·|:)")).first.wait_for()
        assert_disabled(page.get_by_role("button", name="Activate", exact=True), "invalid draft")
        return {"invalidDraftIsolated": True}

    def mib_workspace_cancel(page: Page) -> dict[str, object]:
        create_workspace_document(page, AUDIT_MIB_TEXT)
        delete = visible(page.get_by_role("button", name="Delete", exact=True))
        page.once("dialog", lambda dialog: dialog.dismiss())
        delete.click()
        visible(page.get_by_role("button", name="Delete", exact=True)).wait_for()
        return {"destructiveActionCancelled": True}

    def mib_workspace_download(page: Page) -> dict[str, object]:
        create_workspace_document(page, AUDIT_MIB_TEXT)
        return verify_download(
            page,
            visible(page.get_by_role("button", name="Export", exact=True)).click,
            filename=r".+\.(mib|txt)",
            mime=r"text/plain;charset=utf-8",
            kind="text",
        )

    settings_sections = {
        "Appearance": "Appearance",
        "Language": "Language",
        "Notifications": "Notifications",
        "Layout": "Layout",
        "Runtime and capabilities": "Runtime and capabilities",
        "Live MIBs": "Live MIBs",
        "Tools and exports": "Tools and exports",
        "MIB sources": "MIB sources",
        "Dependency cache": "Dependency cache",
        "Privacy and automation": "Privacy and automation",
        "Import and export": "Import and export",
        "Activity and packet capture": "Activity and packet capture",
        "Updates": "Updates",
        "About": "About",
    }

    def settings_exposure(page: Page) -> dict[str, object]:
        visited = []
        for label, heading in settings_sections.items():
            select_settings(page, base, label, heading)
            Audit._assert_page_layout(page)
            visited.append(label)
        return {"sections": visited}

    def settings_appearance_validation(page: Page) -> dict[str, object]:
        select_settings(page, base, "Appearance", "Appearance")
        color = visible(page.get_by_label("Hex color"))
        original = color.input_value()
        color.fill("not-a-color")
        color.blur()
        if color.input_value() != original:
            raise AuditFailure("invalid pattern color was not restored to the confirmed value")
        visible(page.get_by_role("radio", name="Dark", exact=True)).click()
        if page.evaluate("localStorage.getItem('mibbeacon:theme')") != "dark":
            raise AuditFailure("dark appearance choice did not persist")
        return {"invalidColorRestored": True, "theme": "dark"}

    def settings_language_cancel(page: Page) -> dict[str, object]:
        select_settings(page, base, "Language", "Language")
        # The picker is labelled in the current language, so match on its confirmed value.
        picker = page.get_by_role("button", name=re.compile(r": (System default|Predeterminado del sistema|Español|English)$"))
        for label, language in (("Español", "es"), ("English", "en")):
            visible(picker).click()
            visible(page.get_by_text(label, exact=True)).click()
            page.wait_for_function(
                "language => document.documentElement.lang === language", arg=language
            )
        return {"changedAndReverted": True}

    def settings_live_cancel(page: Page) -> dict[str, object]:
        select_settings(page, base, "Live MIBs", "Live MIBs")
        visible(page.get_by_role("radio", name="Manual refresh", exact=True)).click()
        cancel = visible(page.get_by_role("button", name="Cancel / revert", exact=True))
        if not cancel.is_enabled():
            raise AuditFailure("Live MIB draft did not expose cancellation")
        cancel.click()
        return {"remoteDraftCancelled": True}

    def settings_tools_validation(page: Page) -> dict[str, object]:
        select_settings(page, base, "Tools and exports", "Tools and exports")
        field = page.get_by_label("Rows per section (100–100000)")
        field_control = visible(field)
        field_control.fill("1")
        field_control.blur()
        deadline = time.monotonic() + 3
        while time.monotonic() < deadline and visible(field).input_value() != "100":
            page.wait_for_timeout(100)
        restored = visible(field).input_value()
        if restored != "100":
            raise AuditFailure(
                f"invalid Cisco row limit was not clamped to 100 (received {restored!r})"
            )
        return {"invalidLimitClamped": True}

    def settings_notification_validation(page: Page) -> dict[str, object]:
        select_settings(page, base, "Notifications", "Notifications")
        test = page.get_by_role("button", name="Send test notification", exact=True)
        if test.count() and visible(test).is_enabled():
            visible(test).click()
        else:
            page.get_by_text(re.compile(r"permission|not supported|disabled", re.I)).last.wait_for()
        return {"permissionGateExposed": True}

    def settings_layout_cancel(page: Page) -> dict[str, object]:
        select_settings(page, base, "Layout", "Layout")
        visible(page.get_by_role("button", name="Open packet console", exact=True)).click()
        visible(page.get_by_label("Collapse packet console")).click()
        return {"packetDockOpenedAndClosed": True}

    def settings_privacy_cancel(page: Page) -> dict[str, object]:
        select_settings(page, base, "Privacy and automation", "Privacy and automation")
        toggle = visible(page.get_by_role("switch", name="Enable resolver", exact=True))
        confirmed = toggle.is_checked()
        toggle.click()
        if toggle.is_checked() == confirmed:
            raise AuditFailure("toggling the resolver did not create a draft")
        visible(page.get_by_role("button", name="Cancel / revert", exact=True)).click()
        if toggle.is_checked() != confirmed:
            raise AuditFailure("cancel did not restore the confirmed resolver setting")
        return {"privacyDraftReverted": True}

    def settings_cache_validation(page: Page) -> dict[str, object]:
        select_settings(page, base, "Dependency cache", "Dependency cache")
        clear = visible(page.get_by_role("button", name="Clear cache", exact=True))
        if not clear.is_enabled():
            page.get_by_text("0 modules", exact=True).wait_for()
            return {"emptyCacheGate": True}
        prompts: list[str] = []

        def dismiss(dialog: Any) -> None:
            prompts.append(dialog.message)
            dialog.dismiss()

        page.once("dialog", dismiss)
        clear.click()
        page.wait_for_timeout(500)
        if not prompts or "Clear dependency cache?" not in prompts[0]:
            raise AuditFailure("clearing the cache did not ask for confirmation")
        return {"confirmationCancelled": True}

    def settings_source_success(page: Page) -> dict[str, object]:
        select_settings(page, base, "MIB sources", "MIB sources")
        visible(page.get_by_role("button", name="Add source", exact=True)).click()
        source_id = f"audit-{datetime.now(timezone.utc).strftime('%H%M%S%f')}"
        visible(page.get_by_label("Source ID")).fill(source_id)
        visible(page.get_by_label("Display name")).fill("UI Audit source")
        visible(page.get_by_label("URL template")).fill("http://127.0.0.1:9/@mib@")
        visible(page.get_by_role("button", name="Save source", exact=True)).click()
        page.get_by_text("UI Audit source", exact=True).wait_for(timeout=15_000)
        return {"sourceId": source_id}

    def settings_source_validation(page: Page) -> dict[str, object]:
        select_settings(page, base, "MIB sources", "MIB sources")
        visible(page.get_by_role("button", name="Add source", exact=True)).click()
        visible(page.get_by_label("Source ID")).fill("INVALID ID !")
        visible(page.get_by_label("Display name")).fill("")
        visible(page.get_by_role("button", name="Save source", exact=True)).click()
        page.get_by_text("Source ID and name are required.").last.wait_for()
        if not page.get_by_role("button", name="Save source", exact=True).count():
            raise AuditFailure("the rejected source closed its editor")
        return {"invalidSourceRejected": True}

    def settings_source_cancel(page: Page) -> dict[str, object]:
        select_settings(page, base, "MIB sources", "MIB sources")
        visible(page.get_by_role("button", name="Add source", exact=True)).click()
        visible(page.get_by_role("button", name="Close", exact=True)).click()
        page.get_by_text("New custom source", exact=True).wait_for(state="hidden")
        return {"editorClosed": True}

    def settings_transfer_validation(page: Page) -> dict[str, object]:
        select_settings(page, base, "Import and export", "Import and export")
        editor = visible(page.get_by_placeholder(re.compile(r"Exported JSON appears")))
        editor.fill("{not-json")
        visible(page.get_by_role("button", name="Import pasted config", exact=True)).click()
        page.get_by_text(re.compile(r"invalid|JSON|failed", re.I)).last.wait_for(timeout=10_000)
        return {"invalidImportRejected": True}

    def settings_diagnostics_download(page: Page) -> dict[str, object]:
        select_settings(page, base, "Privacy and automation", "Local diagnostics")
        visible(page.get_by_role("button", name="Preview bundle", exact=True)).click()
        page.get_by_role("button", name="Create local ZIP", exact=True).wait_for(timeout=20_000)
        visible(page.get_by_role("button", name="Create local ZIP", exact=True)).click()
        page.get_by_role("button", name="Download / share", exact=True).wait_for(timeout=20_000)
        return verify_download(
            page,
            visible(page.get_by_role("button", name="Download / share", exact=True)).click,
            filename=r".+\.zip",
            mime=r"application/zip",
            kind="zip",
        )

    def prepare_ws_failure(context: BrowserContext) -> None:
        def route_socket(route: WebSocketRoute) -> None:
            server = route.connect_to_server()

            def client_message(message: str | bytes) -> None:
                try:
                    parsed = json.loads(message if isinstance(message, str) else message.decode())
                except Exception:
                    server.send(message)
                    return
                if parsed.get("method") == "ops.start":
                    route.close(code=1011, reason="audit injected EngineAPI disconnect")
                    server.close(code=1011, reason="audit injected EngineAPI disconnect")
                else:
                    server.send(message)

            route.on_message(client_message)

        context.route_web_socket(
            re.compile(r"/api/v1/tenants/[^/]+/engine/socket$"), route_socket
        )

    def websocket_failure(page: Page) -> dict[str, object]:
        open_route(page, base, "results")
        fill_fixture_target(page, fixture)
        visible(page.get_by_label("OID")).fill("1.3.6.1.2.1.1.1.0")
        visible(page.get_by_role("button", name="Run Get", exact=True)).click()
        page.get_by_text("server connection lost", exact=False).wait_for(timeout=15_000)
        return {"injected": True, "recoveryMessage": "server connection lost"}

    def login_success(page: Page) -> dict[str, object]:
        page.goto(base, wait_until="domcontentloaded")
        page.get_by_label("Username").fill(os.environ["MIB_BEACON_AUDIT_USERNAME"])
        page.get_by_label("Password").fill(os.environ["MIB_BEACON_AUDIT_PASSWORD"])
        page.get_by_role("button", name="Sign in", exact=True).click()
        page.get_by_label("Username").wait_for(state="detached", timeout=30_000)
        page.get_by_role("button", name=re.compile(r"^(Sign out|Server menu)$")).first.wait_for(
            timeout=30_000
        )
        return {"url": page.url}

    def login_failure(page: Page) -> dict[str, object]:
        page.goto(base, wait_until="domcontentloaded")
        page.get_by_label("Username").fill("nobody")
        page.get_by_label("Password").fill("not-the-password-at-all")
        page.get_by_role("button", name="Sign in", exact=True).click()
        message = "The username or password is not correct."
        page.get_by_role("alert").get_by_text(message).wait_for(timeout=15_000)
        page.get_by_label("Username").wait_for()
        return {"url": page.url, "message": message}

    P = Scenario
    planned = [
        P("phone-more-success", "Phone More reaches every overflow workspace", "browse", "phone", "light", "All four overflow destinations navigate and update the hash.", phone_more_success, ("phone-more-navigation",), "success", scenario_steps("browse", "Open More and visit each overflow destination.")),
        P("phone-more-cancel", "Phone More dismissal", "browse", "phone", "dark", "Escape closes More without navigation.", phone_more_cancel, ("phone-more-navigation",), "cancel", scenario_steps("browse", "Open More.", "Press Escape and verify the route is unchanged.")),
        P("palette-fallback", "Command palette route fallback", "browse", "desktop", "light", "A route-owned action remains discoverable and hands off to the mounted route action.", palette_fallback, ("command-palette",), "success", scenario_steps("browse", "Open the palette and search start ports.", "Choose the fallback, then find the mounted action.")),
        P("palette-keyboard", "Command palette keyboard operation", "browse", "desktop", "dark", "Keyboard shortcut focuses the palette and Escape closes it.", palette_keyboard, ("command-palette",), "keyboard", scenario_steps("browse", "Press Ctrl+Shift+Space.", "Type and navigate with the keyboard.", "Press Escape.")),
        P("palette-cancel", "Command palette close control", "browse", "phone", "light", "The named close control dismisses the palette.", palette_cancel, ("command-palette",), "cancel", scenario_steps("browse", "Open the command palette.", "Activate Close command palette.")),
        P("shortcuts-button", "Shortcut reference opens", "browse", "phone", "light", "The discoverable shortcut reference lists keyboard commands.", lambda page: shortcuts_open(page), ("keyboard-shortcuts",), "success", scenario_steps("browse", "Open Keyboard shortcuts.", "Verify the documented keys.")),
        P("shortcuts-keyboard", "Shortcut reference keyboard toggle", "browse", "desktop", "dark", "Question mark opens the shortcut reference outside editable fields.", lambda page: shortcuts_open(page, True), ("keyboard-shortcuts",), "keyboard", scenario_steps("browse", "Press ?.", "Verify the overlay.")),
        P("shortcuts-cancel", "Shortcut reference dismissal", "browse", "desktop", "light", "Escape closes the shortcut overlay.", shortcuts_cancel, ("keyboard-shortcuts",), "cancel", scenario_steps("browse", "Open shortcuts with ?.", "Press Escape.")),
        P("pane-resize-pointer", "Split panes resize with pointer", "browse", "desktop", "light", "Every desktop split workspace exposes a working adjustable divider.", lambda page: pane_resize(page, False), ("pane-resizing",), "success", scenario_steps("browse", "Drag each visible divider on Browse, Query, Traps, and MIB catalog.")),
        P("pane-resize-keyboard", "Split panes resize with keyboard", "browse", "desktop", "dark", "Focused dividers respond to ArrowRight and update aria-valuenow.", lambda page: pane_resize(page, True), ("pane-resizing",), "keyboard", scenario_steps("browse", "Focus each split divider.", "Press ArrowRight and verify its value changes.")),
        P("packet-console-workflow", "Packet console inspection", "results", "desktop", "dark", "A local query creates inspectable TX/RX packets with pause and filters.", packet_workflow, ("packet-console",), "success", scenario_steps("results", "Run a local Get.", "Open Packets, pause/resume, and filter RX."), "static-snmp"),
        P("packet-console-collapse", "Packet console collapse", "browse", "phone", "light", "The packet console opens and collapses without covering required navigation.", packet_cancel, ("packet-console",), "cancel", scenario_steps("browse", "Open and collapse Packets.")),
        P("packet-console-pcapng", "Packet PCAPNG download", "results", "desktop", "light", "PCAPNG filename, MIME, size, and section-header signature are valid.", packet_download, ("packet-console",), "download", scenario_steps("results", "Run a Get and open Packets.", "Download PCAPNG and verify its bytes."), "static-snmp"),
        P("query-layout-portrait-fold", "Query results on a portrait foldable", "results", "portrait-fold", "light", "A populated Walk keeps the result toolbar reachable and rows readable.", query_results_layout, ("query-walk",), "success", scenario_steps("results", "Walk ifTable at 820x1180.", "Reach every result control and read rows."), "static-snmp", allow_console=(r"401 \(Unauthorized\)",), allow_network=("/api/v1/me",)),
        P("query-layout-square-fold", "Query results on a square foldable", "results", "square-fold", "dark", "A populated Walk keeps the result toolbar reachable and rows readable.", query_results_layout, ("query-walk",), "success", scenario_steps("results", "Walk ifTable at 840x800.", "Reach every result control and read rows."), "static-snmp", allow_console=(r"401 \(Unauthorized\)",), allow_network=("/api/v1/me",)),
        P("browse-search", "Browse search and selection", "browse", "desktop", "light", "sysDescr can be searched and opened in the inspector.", browse_search, ("browse-search", "browse-tree"), "success", scenario_steps("browse", "Search sysDescr.", "Open the result and inspect metadata.")),
        P("browse-search-validation", "Browse empty and unknown OID states", "browse", "phone", "dark", "Text misses and unknown numeric OIDs expose distinct actionable states.", browse_validation, ("browse-search",), "validation", scenario_steps("browse", "Search an impossible name.", "Search an unknown numeric OID and inspect the Resolve gate.")),
        P("browse-tree-keyboard", "Browse tree keyboard disclosure", "browse", "desktop", "light", "Tree branches respond to ArrowRight and ArrowLeft.", lambda page: browse_tree(page, True), ("browse-tree",), "keyboard", scenario_steps("browse", "Focus iso.", "Expand and collapse it with arrow keys.")),
        P("browse-action-get", "Browse in-place Get", "browse", "desktop", "dark", "A selected scalar runs Get in the embedded operation console.", browse_action, ("browse-actions",), "success", scenario_steps("browse", "Select sysDescr.", "Run Get and inspect its result."), "static-snmp"),
        P("browse-action-cancel", "Browse context action cancellation", "browse", "phone", "light", "The object context sheet closes without changing selection or route.", lambda page: browse_action(page, True), ("browse-actions",), "cancel", scenario_steps("browse", "Open a result context menu.", "Cancel it.")),
        P("live-mibs-scan", "Live MIB local scan", "live-mibs", "desktop", "light", "A saved localhost target scans sysDescr into the live document.", live_success, ("live-mibs",), "success", scenario_steps("live-mibs", "Create/select the local fixture profile.", "Choose sysDescr as scope and wait for values."), "static-snmp"),
        P("live-mibs-validation", "Live MIB search validation", "live-mibs", "phone", "dark", "An unknown catalog query shows a non-blank no-match state.", live_validation, ("live-mibs",), "validation", scenario_steps("live-mibs", "Search an impossible scope.")),
        P("live-mibs-cancel", "Live MIB inline prerequisite cancellation", "live-mibs", "phone", "light", "Inline profile creation can be cancelled in place.", live_cancel, ("live-mibs",), "cancel", scenario_steps("live-mibs", "Open New profile.", "Cancel it.")),
        P("query-read-operations", "Query read operations", "results", "desktop", "light", "Get, Get Next, Get Bulk, and Walk all return local fixture data.", query_all_reads, ("query-get", "query-get-next", "query-get-bulk", "query-walk"), "success", scenario_steps("results", "Run Get, Get Next, Get Bulk, and Walk against localhost."), "static-snmp"),
        P("query-unreachable-agent", "Query unreachable target", "results", "desktop", "dark", "A closed localhost port produces an actionable operation failure.", query_failure, ("query-get",), "failure", scenario_steps("results", "Run Get against localhost port 1.", "Verify the timeout/failure message.")),
        P("query-walk-cancel", "Query Walk cancellation", "results", "desktop", "light", "A deliberately slow Walk can be stopped.", query_walk_cancel, ("query-walk",), "cancel", scenario_steps("results", "Start the programmable slow Walk.", "Stop it before completion."), "programmable-snmp"),
        P("query-set-success", "Query Set against writable fixture", "results", "desktop", "dark", "A safe programmable scalar accepts an explicitly confirmed Set.", query_set_success, ("query-set",), "success", scenario_steps("results", "Stage integer 7 for the safe writable OID.", "Review and send Set."), "programmable-snmp"),
        P("query-set-validation", "Query Set validation", "results", "phone", "light", "Invalid OID/value input disables review and explains the problem.", query_set_validation, ("query-set",), "validation", scenario_steps("results", "Choose Set and enter invalid fields.", "Verify Review is disabled.")),
        P("query-set-cancel", "Query Set confirmation cancellation", "results", "desktop", "light", "Cancel closes the Set review without sending a write.", query_set_cancel, ("query-set",), "cancel", scenario_steps("results", "Prepare a Set review.", "Cancel before Send Set.")),
        P("query-table-view", "Query Table View", "results", "desktop", "light", "Open table remains on #/results and renders rotatable Table View.", query_table, ("query-table-view",), "success", scenario_steps("results", "Resolve ifTable with Get Next.", "Open Table View, rotate, and close."), "static-snmp"),
        P("query-saved-work", "Query snapshot persistence", "results", "desktop", "dark", "A result snapshot can be saved, reopened, and deleted.", query_saved, ("query-saved-work",), "success", scenario_steps("results", "Run a fixture Get.", "Save and remove a named snapshot."), "static-snmp"),
        P("query-saved-work-cancel", "Query inline profile cancellation", "results", "phone", "light", "The Query prerequisite editor can be cancelled without leaving Query.", query_saved_cancel, ("query-saved-work",), "cancel", scenario_steps("results", "Open Save current target as profile.", "Cancel it.")),
        P("query-downloads", "Query CSV and JSON downloads", "results", "desktop", "light", "Both downloads have exact names, MIME types, nonzero sizes, and parseable signatures.", query_exports, ("query-exports",), "download", scenario_steps("results", "Run Get.", "Download and verify CSV and JSON."), "static-snmp"),
        P("agent-profile-success", "Agent profile create/reuse and test", "agents", "desktop", "light", "The fixture profile persists and its connection test succeeds.", agent_profile_success, ("agent-profiles",), "success", scenario_steps("agents", "Create or reuse the fixture profile.", "Test its connection."), "static-snmp"),
        P("agent-profile-validation", "Agent profile validation", "agents", "phone", "dark", "Missing host and out-of-range port are rejected with guidance.", agent_validation, ("agent-profiles",), "validation", scenario_steps("agents", "Open New profile and enter invalid target fields.", "Submit and inspect validation.")),
        P("agent-profile-cancel", "Agent profile creation cancellation", "agents", "phone", "light", "Cancel closes an untouched profile editor.", agent_cancel, ("agent-profiles",), "cancel", scenario_steps("agents", "Open New profile.", "Cancel.")),
        P("agent-group-success", "Agent group lifecycle", "agents", "desktop", "dark", "A group can be created from the fixture profile and removed.", agent_group_success, ("agent-groups",), "success", scenario_steps("agents", "Create a group with the fixture profile.", "Delete the group."), "static-snmp"),
        P("agent-group-cancel", "Agent group incomplete draft", "agents", "phone", "light", "An empty group cannot be submitted.", agent_group_cancel, ("agent-groups",), "cancel", scenario_steps("agents", "Leave Group name/members incomplete.", "Verify Create group stays disabled."), "static-snmp"),
        P("trap-receiver-success", "Trap receiver lifecycle", "traps", "desktop", "light", "The localhost receiver binds and releases the configured trap port.", trap_receiver_success, ("traps-receiver",), "success", scenario_steps("traps", "Start the receiver on the fixture trap port.", "Stop it.")),
        P("trap-receiver-failure", "Trap receiver invalid port", "traps", "desktop", "dark", "An out-of-range listen port is rejected.", trap_receiver_failure, ("traps-receiver",), "failure", scenario_steps("traps", "Try to start on port 70000.", "Inspect the error.")),
        P("trap-receiver-cancel", "Trap receiver cancellation", "traps", "phone", "light", "An active receiver can be stopped from compact UI.", trap_receiver_cancel, ("traps-receiver",), "cancel", scenario_steps("traps", "Start then stop the receiver.")),
        P("trap-sender-capture", "Trap send and capture", "traps", "desktop", "light", "A local v2c trap sends, appears in history, and is captured by the receiver.", trap_sender_success, ("traps-sender", "traps-capture"), "success", scenario_steps("traps", "Start Receive.", "Compose/send linkDown to localhost.", "Return to Receive and inspect capture."), "static-snmp"),
        P("trap-sender-validation", "Trap composer validation", "traps", "phone", "dark", "Invalid Trap OID disables Send.", trap_sender_validation, ("traps-sender",), "validation", scenario_steps("traps", "Compose with invalid Trap OID.", "Verify Send is disabled.")),
        P("trap-sender-cancel", "Trap composer cancellation", "traps", "phone", "light", "Cancel closes the composer without adding history.", trap_sender_cancel, ("traps-sender",), "cancel", scenario_steps("traps", "Open Compose trap.", "Cancel.")),
        P("trap-persistence", "Trap saved filter lifecycle", "traps", "desktop", "dark", "A named filter can be saved and removed.", trap_persistence, ("traps-persistence",), "success", scenario_steps("traps", "Save a source-prefix filter.", "Remove it.")),
        P("trap-persistence-cancel", "Trap saved filter incomplete draft", "traps", "desktop", "light", "An empty saved-filter name cannot be submitted.", trap_persistence_cancel, ("traps-persistence",), "cancel", scenario_steps("traps", "Leave Saved filter name empty.", "Verify Save filter is disabled.")),
        P("trap-exports", "Trap CSV and JSON shares", "traps", "desktop", "light", "Browser share receives nonempty CSV and JSON payloads with filenames.", trap_exports, ("traps-exports",), "download", scenario_steps("traps", "Export filtered capture as CSV and JSON.", "Verify intercepted browser share payloads.")),
        P("tools-navigation", "Tools section navigation", "tools", "phone", "dark", "Every Tools section is reachable and responsive.", tools_navigation, ("tools-navigation",), "success", scenario_steps("tools", "Visit all nine utility sections.")),
        P("tools-graph-success", "Graph series lifecycle", "tools", "desktop", "light", "Create, sample, pause, resume, and delete a fixture poll series.", tools_graph_success, ("tools-graphs",), "success", scenario_steps("tools", "Select Graphs and fixture target.", "Create/sample/pause/resume/delete a series."), "static-snmp"),
        P("tools-graph-validation", "Graph series validation", "tools", "desktop", "dark", "Invalid OID/interval are rejected.", tools_graph_validation, ("tools-graphs",), "validation", scenario_steps("tools", "Configure an invalid graph series.", "Submit and inspect validation."), "static-snmp"),
        P("tools-graph-cancel", "Graph inline target cancellation", "tools", "phone", "light", "The Graph target prerequisite dialog can be cancelled in place.", tools_graph_cancel, ("tools-graphs",), "cancel", scenario_steps("tools", "Open Add target from Graphs.", "Cancel.")),
        P("tools-graph-download", "Graph CSV download", "tools", "desktop", "light", "Series CSV has matching filename, MIME, size, and header.", tools_graph_download, ("tools-graphs",), "download", scenario_steps("tools", "Create/sample a series.", "Download and verify CSV."), "static-snmp"),
        P("tools-watch-success", "Watch lifecycle", "tools", "desktop", "dark", "A threshold watch can be saved against a series and deleted.", tools_watch_success, ("tools-watches",), "success", scenario_steps("tools", "Create a poll series.", "Create and delete a watch."), "static-snmp"),
        P("tools-watch-validation", "Watch target prerequisite", "tools", "phone", "light", "Save watch remains disabled until a series is selected.", tools_watch_validation, ("tools-watches",), "validation", scenario_steps("tools", "Open Watches without selecting a series.", "Verify Save watch is disabled.")),
        P("tools-discovery-success", "Localhost discovery", "tools", "desktop", "light", "Discovery finds the configured localhost SNMP fixture.", tools_discovery_success, ("tools-discovery",), "success", scenario_steps("tools", "Discover the fixture /32 with its community.", "Verify Save agent is offered."), "static-snmp"),
        P("tools-discovery-validation", "Discovery credentials validation", "tools", "phone", "dark", "Discovery cannot start without a selected profile or ad-hoc community.", tools_discovery_validation, ("tools-discovery",), "validation", scenario_steps("tools", "Clear discovery credentials.", "Verify Start is disabled.")),
        P("tools-discovery-cancel", "Discovery cancellation", "tools", "desktop", "light", "A programmable slow discovery can be cancelled.", tools_discovery_cancel, ("tools-discovery",), "cancel", scenario_steps("tools", "Start the slow discovery range.", "Cancel it."), "programmable-snmp"),
        P("tools-compare-success", "Offline snmpwalk diff", "tools", "desktop", "light", "Two numeric walks align into an exact two-row diff.", tools_compare_success, ("tools-compare",), "success", scenario_steps("tools", "Paste two -On walks.", "Parse and inspect aligned diff.")),
        P("tools-compare-validation", "Offline diff validation", "tools", "phone", "dark", "Malformed walk text is rejected explicitly.", tools_compare_validation, ("tools-compare",), "validation", scenario_steps("tools", "Paste malformed walk text.", "Inspect the parse error.")),
        P("tools-compare-export", "Offline diff CSV share", "tools", "desktop", "dark", "Diff CSV share has a filename and nonempty payload.", tools_compare_download, ("tools-compare",), "download", scenario_steps("tools", "Create an offline diff.", "Export CSV and inspect browser share.")),
        P("tools-ports-success", "Interface table load", "tools", "desktop", "light", "The fixture ifTable/ifXTable renders interface status cards.", tools_ports_success, ("tools-ports",), "success", scenario_steps("tools", "Select fixture target in Ports.", "Load interface data."), "static-snmp"),
        P("tools-ports-cancel", "Interface load cancellation", "tools", "desktop", "dark", "A programmable slow interface load can be cancelled.", tools_ports_cancel, ("tools-ports",), "cancel", scenario_steps("tools", "Start slow interface load.", "Cancel."), "programmable-snmp"),
        P("tools-switch-map-success", "Switch port map collection", "tools", "desktop", "light", "Programmable BRIDGE/LLDP fixture probes and saves a filterable map.", switch_map_success, ("tools-switch-map",), "success", scenario_steps("tools", "Select Switch map target.", "Probe, run, and inspect map."), "programmable-snmp"),
        P("tools-switch-map-cancel", "Switch map target gate cancellation", "tools", "phone", "light", "Inline target creation can be cancelled.", lambda page: tool_target_gate_cancel(page, "Switch map"), ("tools-switch-map",), "cancel", scenario_steps("tools", "Open Switch map Add target.", "Cancel.")),
        P("tools-cisco-success", "Cisco snapshot collection", "tools", "desktop", "dark", "Programmable Cisco fixture probes and saves a snapshot.", cisco_success, ("tools-cisco-snapshot",), "success", scenario_steps("tools", "Select Cisco target.", "Probe and run snapshot."), "programmable-snmp"),
        P("tools-cisco-cancel", "Cisco target gate cancellation", "tools", "phone", "dark", "Inline Cisco target creation can be cancelled.", lambda page: tool_target_gate_cancel(page, "Cisco snapshot"), ("tools-cisco-snapshot",), "cancel", scenario_steps("tools", "Open Cisco Add target.", "Cancel.")),
        P("tools-reachability-success", "Localhost reachability", "tools", "desktop", "light", "One localhost ping produces parsed statistics.", reachability_success, ("tools-reachability",), "success", scenario_steps("tools", "Ping 127.0.0.1 once.", "Inspect statistics.")),
        P("tools-reachability-failure", "Reachability invalid host", "tools", "desktop", "dark", "Invalid host input produces a bounded error.", reachability_failure, ("tools-reachability",), "failure", scenario_steps("tools", "Run ping with invalid host text.", "Inspect failure.")),
        P("tools-reachability-cancel", "Reachability cancellation", "tools", "desktop", "light", "A long programmable reachability run can be cancelled.", reachability_cancel, ("tools-reachability",), "cancel", scenario_steps("tools", "Start a long ping.", "Cancel."), "programmable-snmp"),
        P("monitoring-export-success", "Monitoring export draft", "tools", "desktop", "light", "Loaded metadata validates and saves a confirmed export draft.", monitoring_success, ("monitoring-exports",), "success", scenario_steps("tools", "Load sysUpTime metadata.", "Validate and save the export draft.")),
        P("monitoring-export-validation", "Monitoring export validation", "tools", "phone", "dark", "Out-of-range polling interval is rejected.", monitoring_validation, ("monitoring-exports",), "validation", scenario_steps("tools", "Set polling seconds to 1.", "Validate and inspect error.")),
        P("monitoring-export-download", "Monitoring export ZIP", "tools", "desktop", "dark", "Rendered ZIP has correct name, MIME, size, signature, and entries.", monitoring_download, ("monitoring-exports",), "download", scenario_steps("tools", "Save/render a monitoring export.", "Download and inspect ZIP.")),
        P("mib-import-success", "Pasted MIB import lifecycle", "mibs", "desktop", "light", "A valid audit MIB loads, appears in catalog, and can be unloaded.", mib_import_success, ("mib-import",), "success", scenario_steps("mibs", "Paste the deterministic audit MIB.", "Import, verify, and unload it.")),
        P("mib-import-validation", "Invalid pasted MIB", "mibs", "phone", "dark", "Invalid SMI produces diagnostics without replacing catalog state.", mib_import_validation, ("mib-import",), "validation", scenario_steps("mibs", "Paste invalid SMI.", "Import and inspect diagnostics.")),
        P("mib-import-cancel", "MIB import cancellation", "mibs", "phone", "light", "Escape closes the MIB import dialog without importing.", mib_import_cancel, ("mib-import",), "cancel", scenario_steps("mibs", "Open Import MIBs.", "Press Escape.")),
        P("mib-workspace-success", "MIB workspace validation", "mibs", "desktop", "light", "An isolated valid draft can be created and validated.", mib_workspace_success, ("mib-workspace",), "success", scenario_steps("mibs", "Open source workspace and create a valid draft.", "Validate it.")),
        P("mib-workspace-validation", "MIB workspace invalid draft", "mibs", "desktop", "dark", "Invalid workspace source reports diagnostics and stays isolated.", mib_workspace_validation, ("mib-workspace",), "validation", scenario_steps("mibs", "Create invalid isolated source.", "Validate and inspect diagnostics.")),
        P("mib-workspace-cancel", "MIB workspace destructive cancellation", "mibs", "phone", "light", "Delete confirmation can be cancelled without losing the draft.", mib_workspace_cancel, ("mib-workspace",), "cancel", scenario_steps("mibs", "Create a workspace document.", "Start Delete and cancel confirmation.")),
        P("mib-workspace-download", "MIB workspace source export", "mibs", "desktop", "light", "Source export has a text MIME, nonzero size, and UTF-8 content.", mib_workspace_download, ("mib-workspace",), "download", scenario_steps("mibs", "Create a workspace document.", "Export and verify source file.")),
        P("settings-all-sections", "Settings complete section traversal", "settings", "desktop", "light", "Every browser Settings category is reachable, named, and responsive.", settings_exposure, ("settings-appearance", "settings-language", "settings-runtime", "settings-live-mibs", "settings-tools", "settings-updates", "settings-notifications", "settings-layout", "settings-privacy", "settings-cache", "settings-sources", "settings-transfer", "settings-activity-about"), "success", scenario_steps("settings", "Visit all fourteen Settings categories.", "Check layout and accessible controls in each.")),
        P("settings-appearance-validation", "Appearance validation and persistence", "settings", "phone", "dark", "Invalid color restores confirmed value and Dark persists.", settings_appearance_validation, ("settings-appearance",), "validation", scenario_steps("settings", "Enter invalid marker color and blur.", "Select Dark and verify persistence.")),
        P("settings-language-revert", "Language change and revert", "settings", "desktop", "light", "Locale can change to Español and return to English in place.", settings_language_cancel, ("settings-language",), "cancel", scenario_steps("settings", "Choose Español.", "Revert to English.")),
        P("settings-live-cancel", "Live MIB remote draft cancellation", "settings", "desktop", "dark", "A dirty Live MIB setting can be reverted before save.", settings_live_cancel, ("settings-live-mibs",), "cancel", scenario_steps("settings", "Edit Refresh strategy.", "Cancel/revert the remote draft.")),
        P("settings-tools-validation", "Tools preference clamping", "settings", "desktop", "light", "Out-of-range Cisco row limit clamps to the documented minimum.", settings_tools_validation, ("settings-tools",), "validation", scenario_steps("settings", "Enter a row limit below the minimum.", "Blur and verify clamping to 100.")),
        P("settings-notification-validation", "Notification capability gate", "settings", "desktop", "dark", "Browser notification permission/support is explicit and test action is gated.", settings_notification_validation, ("settings-notifications",), "validation", scenario_steps("settings", "Open Notifications.", "Inspect permission gate or send a test when allowed.")),
        P("settings-layout-cancel", "Packet dock open/close from Settings", "settings", "desktop", "light", "Layout action opens and collapses the packet dock.", settings_layout_cancel, ("settings-layout",), "cancel", scenario_steps("settings", "Open packet console from Layout/activity settings.", "Collapse it.")),
        P("settings-privacy-cancel", "Privacy draft cancellation", "settings", "desktop", "dark", "Privacy shows no unconfirmed remote draft after Cancel/revert.", settings_privacy_cancel, ("settings-privacy",), "cancel", scenario_steps("settings", "Open Privacy & automation.", "Cancel any dirty draft.")),
        P("settings-cache-validation", "Dependency cache clear gate", "settings", "desktop", "light", "Empty cache disables Clear; nonempty cache requires confirmation that can be cancelled.", settings_cache_validation, ("settings-cache",), "validation", scenario_steps("settings", "Inspect Clear cache.", "Verify empty/confirmation gate without clearing data.")),
        P("settings-source-success", "Custom resolver source creation", "settings", "desktop", "dark", "A localhost-only HTTP template source can be saved.", settings_source_success, ("settings-sources",), "success", scenario_steps("settings", "Add a localhost HTTP template source.", "Save and verify it.")),
        P("settings-source-validation", "Custom source validation", "settings", "desktop", "light", "Invalid source ID and missing name are rejected.", settings_source_validation, ("settings-sources",), "validation", scenario_steps("settings", "Open Add source with invalid fields.", "Submit and inspect validation.")),
        P("settings-source-cancel", "Custom source editor cancellation", "settings", "phone", "light", "Close exits the source editor without saving.", settings_source_cancel, ("settings-sources",), "cancel", scenario_steps("settings", "Open Add source.", "Close it.")),
        P("settings-transfer-validation", "Resolver config import validation", "settings", "desktop", "dark", "Malformed JSON import is rejected without changing sources.", settings_transfer_validation, ("settings-transfer",), "validation", scenario_steps("settings", "Paste malformed source JSON.", "Import and inspect error.")),
        P("settings-diagnostics-download", "Local diagnostics ZIP", "settings", "desktop", "light", "Redacted local diagnostics ZIP passes name, MIME, size, signature, and entry checks.", settings_diagnostics_download, ("settings-diagnostics",), "download", scenario_steps("settings", "Preview and create local diagnostics.", "Download and inspect ZIP.")),
        P("websocket-inflight-failure", "EngineAPI WebSocket in-flight failure", "results", "desktop", "dark", "An injected disconnect rejects the in-flight Get with a visible recovery error.", websocket_failure, ("websocket-failure",), "failure", scenario_steps("results", "Proxy the engine socket normally until ops.start.", "Close both sides and verify server connection lost."), "static-snmp", True, (r"WebSocket.*failed|server connection lost",), (), True, prepare_ws_failure),
        P("login-success", "Sign in to the appliance", "browse", "phone", "light", "Valid credentials open the workbench.", login_success, ("login",), "success", scenario_steps("browse", "Open the server signed out.", "Submit valid credentials."), allow_console=(r"401",), signed_out=True),
        P("login-failure", "Rejected sign-in", "browse", "desktop", "dark", "Wrong credentials keep the form and explain the rejection.", login_failure, ("login",), "failure", scenario_steps("browse", "Open the server signed out.", "Submit wrong credentials."), allow_console=(r"401",), allow_network=(r"/api/v1/(auth/login|me|setup)",), signed_out=True),
    ]
    return planned


def execute(playwright: Playwright, audit: Audit) -> None:
    browser: Browser | None = None
    launch_error: Exception | None = None
    for attempt in range(2):
        try:
            browser = playwright.chromium.launch(
                headless=True,
                # "chrome" uses an installed Google Chrome instead of the bundled build.
                channel=os.environ.get("MIB_BEACON_AUDIT_BROWSER_CHANNEL") or None,
            )
            break
        except Exception as error:
            launch_error = error
            if attempt == 0:
                continue
    if browser is None:
        raise HarnessFailure(f"Chromium failed to launch twice: {launch_error}")
    try:
        all_scenarios = scenarios(audit.base_url, audit.fixture)
        only = os.environ.get("MIB_BEACON_AUDIT_ONLY")
        if only:
            all_scenarios = [item for item in all_scenarios if item.id in only.split(",")]
            if not all_scenarios:
                raise RuntimeError(f"unknown audit scenario: {only}")
        audit.set_plan(all_scenarios)
        session = signed_in_state(browser, audit.base_url)
        for scenario in all_scenarios:
            context: BrowserContext | None = None
            try:
                context = context_for(
                    browser,
                    scenario.viewport,
                    scenario.theme,
                    scenario.prepare_context,
                    None if scenario.signed_out else session,
                )
                page = context.new_page()
                audit.attach(page)
                passed = audit.run(page, scenario)
                if not passed and audit.fail_fast:
                    audit.mark_remaining_after_fail_fast()
                    break
            except Exception as error:
                audit.record_harness_failure(scenario, error)
                if audit.fail_fast:
                    audit.mark_remaining_after_fail_fast()
                    break
            finally:
                if context is not None:
                    context.close()
    finally:
        browser.close()


def default_output(snapshot: dict[str, object]) -> Path:
    suffix = "" if snapshot["state"] == "clean" else "-dirty"
    return OUTPUT_ROOT / f"{str(snapshot['commit'])[:12]}{suffix}"


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            "Audit every declared browser feature. The default continues through all defects "
            "and exits nonzero until the full inventory passes."
        )
    )
    parser.add_argument("--base", default=DEFAULT_BASE)
    parser.add_argument(
        "--output",
        type=Path,
        help="default: docs/audits/ui-browser/<tested commit>, so reports are never replaced",
    )
    parser.add_argument("--overwrite", action="store_true")
    policy = parser.add_mutually_exclusive_group()
    policy.add_argument(
        "--continue-through-defects",
        dest="fail_fast",
        action="store_false",
        help="capture every defect and finish the suite (default)",
    )
    policy.add_argument(
        "--fail-fast",
        dest="fail_fast",
        action="store_true",
        help="debug-only: stop scheduling scenarios after the first failure",
    )
    parser.set_defaults(fail_fast=False)
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    if args.output is None:
        output = default_output(git_snapshot())
    else:
        output = args.output if args.output.is_absolute() else ROOT / args.output
    fixture = FixtureConfig()
    if fixture.mode not in {"static", "programmable"}:
        raise SystemExit(
            "MIB_BEACON_AUDIT_FIXTURE_MODE must be 'static' or 'programmable'"
        )
    audit = Audit(
        args.base,
        output,
        fixture,
        overwrite=args.overwrite,
        fail_fast=args.fail_fast,
    )
    fatal: Exception | None = None
    try:
        with sync_playwright() as playwright:
            execute(playwright, audit)
    except Exception as error:
        fatal = error
        print(f"UI audit harness failure: {error}", file=sys.stderr)
    passed = audit.finalize()
    if fatal is not None or not passed:
        print(
            f"UI audit failed or remains incomplete; report: {audit.output / 'report.md'}",
            file=sys.stderr,
        )
        raise SystemExit(1) from fatal
    print(f"UI audit passed every required feature path; report: {audit.output / 'report.md'}")


if __name__ == "__main__":
    main()
