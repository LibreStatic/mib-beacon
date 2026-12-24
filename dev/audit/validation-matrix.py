#!/usr/bin/env python3
"""Execute the versioned AGENTS.md responsive validation matrix."""

from __future__ import annotations

import json
import os
import subprocess
from pathlib import Path

from playwright.sync_api import Page, sync_playwright
from playwright.sync_api import TimeoutError as PlaywrightTimeout


ROOT = Path(__file__).resolve().parents[2]
MATRIX_PATH = ROOT / "dev/audit/validation-matrix.v1.json"
REPORT_PATH = Path(
    os.environ.get("MIB_BEACON_MATRIX_REPORT") or ROOT / "docs/audits/validation-matrix-v1.json"
)
# The tree whose build is under test, when a newer runner audits a clean export of a commit.
SOURCE = Path(os.environ.get("MIB_BEACON_AUDIT_SOURCE") or ROOT).resolve()
BASE = os.environ.get("MIB_BEACON_AUDIT_BASE", "http://127.0.0.1:8899")


def git_commit() -> str:
    return subprocess.check_output(
        ["git", "rev-parse", "HEAD"], cwd=SOURCE, text=True
    ).strip()


def assert_commit_freshness(commit: str) -> None:
    expected = os.environ.get("MIB_BEACON_AUDIT_COMMIT") or os.environ.get("GITHUB_SHA")
    if not expected:
        return
    if commit != expected:
        raise AssertionError(f"tested commit {commit} does not match expected {expected}")
    status = subprocess.check_output(
        ["git", "status", "--porcelain=v1", "--untracked-files=all"],
        cwd=SOURCE,
        text=True,
    )
    if status:
        raise AssertionError("cannot attest MIB_BEACON_AUDIT_COMMIT from a dirty worktree")


def visible_control_failures(page: Page) -> list[str]:
    return page.locator("button, [role=button], [role=tab], [role=slider], input, textarea, select").evaluate_all(
        r"""nodes => nodes.flatMap((node) => {
          const style = getComputedStyle(node);
          const box = node.getBoundingClientRect();
          const visible = style.display !== 'none' && style.visibility !== 'hidden'
            && box.width > 0 && box.height > 0 && box.left >= 0 && box.right <= innerWidth
            && box.top >= 0 && box.bottom <= innerHeight;
          if (!visible) return [];
          const name = (node.getAttribute('aria-label') || node.innerText
            || node.getAttribute('placeholder') || node.tagName).trim().replace(/\s+/g, ' ');
          const failures = [];
          const x = Math.max(0, Math.min(innerWidth - 1, box.left + box.width / 2));
          const y = Math.max(0, Math.min(innerHeight - 1, box.top + box.height / 2));
          const hits = document.elementsFromPoint(x, y);
          if (!hits.some(hit => hit === node || node.contains(hit) || hit.contains(node)))
            failures.push(`${name}: occluded`);
          return failures;
        })"""
    )


def clipped_controls(page: Page, axis: str) -> list[str]:
    """Controls outside the viewport on one axis that no scroll container can bring back."""
    return page.locator("button, [role=button], [role=tab], [role=slider], input, textarea, select").evaluate_all(
        """(nodes, axis) => nodes.flatMap((node) => {
          const style = getComputedStyle(node);
          const box = node.getBoundingClientRect();
          if (style.display === 'none' || style.visibility === 'hidden' || !box.width || !box.height
            || node.closest('[aria-hidden=true], [inert]')) return [];
          const horizontal = axis === 'x';
          const start = horizontal ? box.left : box.top;
          const end = horizontal ? box.right : box.bottom;
          if (start >= -1 && end <= (horizontal ? innerWidth : innerHeight) + 1) return [];
          for (let parent = node.parentElement; parent; parent = parent.parentElement) {
            const overflow = getComputedStyle(parent)[horizontal ? 'overflowX' : 'overflowY'];
            const scrolls = horizontal
              ? parent.scrollWidth > parent.clientWidth + 1
              : parent.scrollHeight > parent.clientHeight + 1;
            if (scrolls && (overflow === 'auto' || overflow === 'scroll')) return [];
          }
          const name = (node.getAttribute('aria-label') || node.innerText || node.tagName).trim();
          return [`${name}: clipped on the ${axis} axis`];
        })""",
        axis,
    )


def assert_last_control_reachable(page: Page) -> None:
    result = page.locator("button, [role=button], [role=tab], [role=slider], input, textarea, select").evaluate_all(
        """nodes => {
          const candidates = nodes.filter(node => {
            const style = getComputedStyle(node);
            const box = node.getBoundingClientRect();
            return style.display !== 'none' && style.visibility !== 'hidden'
              && box.width > 0 && box.height > 0 && !node.disabled;
          });
          const node = candidates.at(-1);
          if (!node) return { ok: false, reason: 'no interactive control' };
          node.scrollIntoView({ block: 'center', inline: 'nearest' });
          const box = node.getBoundingClientRect();
          const x = Math.max(0, Math.min(innerWidth - 1, box.left + box.width / 2));
          const y = Math.max(0, Math.min(innerHeight - 1, box.top + box.height / 2));
          const hit = document.elementFromPoint(x, y);
          return {
            ok: box.left >= -1 && box.right <= innerWidth + 1 && box.top >= -1
              && box.bottom <= innerHeight + 1 && !!hit
              && (hit === node || node.contains(hit) || hit.contains(node)),
            reason: (node.getAttribute('aria-label') || node.innerText || node.tagName).trim(),
          };
        }"""
    )
    if not result["ok"]:
        raise AssertionError(f"last control is unreachable: {result['reason']}")


def sign_in(context) -> None:
    """Sign in to the server, creating the first administrator and tenant when needed."""
    api = context.request
    username = "validation-admin"
    password = "validation-matrix-password"
    if api.get(f"{BASE}/api/v1/setup").json()["bootstrapRequired"]:
        data_dir = Path(os.environ["MIB_BEACON_SERVER_DATA"])
        token = json.loads((data_dir / "bootstrap.token").read_text())["token"]
        created = api.post(
            f"{BASE}/setup/bootstrap",
            data={"token": token, "username": username, "displayName": "Validation", "password": password},
        )
        if created.status != 201:
            raise AssertionError(f"bootstrap failed with status {created.status}")
    signed_in = api.post(f"{BASE}/api/v1/auth/login", data={"username": username, "password": password})
    if not signed_in.ok:
        raise AssertionError(f"sign-in failed with status {signed_in.status}")
    if not api.get(f"{BASE}/api/v1/me").json()["tenants"]:
        csrf = next(cookie["value"] for cookie in context.cookies() if cookie["name"] == "mib_csrf")
        tenant = api.post(
            f"{BASE}/api/v1/tenants",
            data={"slug": "validation", "name": "Validation"},
            headers={"origin": BASE, "x-csrf-token": csrf},
        )
        if tenant.status != 201:
            raise AssertionError(f"tenant creation failed with status {tenant.status}")


def audit_route(
    page: Page,
    route: dict[str, str],
    viewport: dict[str, int | str],
    passed: list[str],
) -> None:
    """Run every route assertion, appending the name of each one that passes."""
    page.goto(f"{BASE}/#/{route['id']}", wait_until="networkidle")
    # The engine connects over a WebSocket after the document settles.
    try:
        if route.get("heading"):
            # The word also labels a navigation entry, so require the screen heading.
            page.get_by_role("heading", name=route["identity"], exact=True).filter(
                visible=True
            ).first.wait_for(timeout=20_000)
        page.wait_for_function(
            "identity => { const text = document.body.innerText.toLowerCase();"
            " return text.includes(identity) && !text.includes('connecting to the tenant engine')"
            " && !text.includes('loading\u2026'); }",
            arg=route["identity"].lower(),
            timeout=20_000,
        )
    except PlaywrightTimeout as error:
        raise AssertionError(f"missing {route['identity']!r} route identity") from error
    page.wait_for_timeout(300)
    if page.url.split("#", 1)[-1] != f"/{route['id']}":
        raise AssertionError(f"route identity changed: {page.url}")
    passed.append("route-identity")
    if page.locator("html").evaluate("node => node.scrollWidth > node.clientWidth + 1"):
        raise AssertionError("document has horizontal overflow")
    for assertion, axis in (("horizontal-bounds", "x"), ("vertical-bounds", "y")):
        clipped = clipped_controls(page, axis)
        if clipped:
            raise AssertionError("; ".join(clipped[:8]))
        passed.append(assertion)
    failures = visible_control_failures(page)
    if failures:
        raise AssertionError("; ".join(failures[:8]))
    passed.append("hit-target-occlusion")
    assert_last_control_reachable(page)
    passed.append("last-control-reachability")
    if route.get("split") and viewport["width"] >= 1024:
        sliders = page.get_by_role("slider")
        if not sliders.count():
            raise AssertionError("split workspace has no pane divider")
        for index in range(sliders.count()):
            box = sliders.nth(index).bounding_box()
            if box is None or box["width"] <= 0 or box["height"] <= 0:
                raise AssertionError("nested pane divider is not reachable")
        passed.append("nested-pane-viability")


def main() -> None:
    matrix = json.loads(MATRIX_PATH.read_text())
    commit = git_commit()
    assert_commit_freshness(commit)
    report: dict[str, object] = {
        "schemaVersion": matrix["schemaVersion"],
        "testedCommit": commit,
        "baseUrl": BASE,
        "checks": [],
        "failures": [],
        "assertions": {},
    }
    executed: set[str] = {"tested-commit-freshness"}
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            headless=True, channel=os.environ.get("MIB_BEACON_AUDIT_BROWSER_CHANNEL") or None
        )
        for viewport in matrix["viewports"]:
            context = browser.new_context(
                viewport={"width": viewport["width"], "height": viewport["height"]},
                is_mobile=viewport["width"] <= 639,
                has_touch=viewport["width"] <= 1023,
            )
            sign_in(context)
            page = context.new_page()
            for route in matrix["routes"]:
                label = f"{viewport['id']}:{route['id']}"
                passed: list[str] = []
                try:
                    audit_route(page, route, viewport, passed)
                    report["checks"].append(label)
                except Exception as error:  # Playwright adds useful locator context.
                    report["failures"].append({"check": label, "error": str(error)})
                report["assertions"][label] = passed
                executed.update(passed)
            context.close()
        for dialog in matrix["dialogs"]:
            context = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
            sign_in(context)
            page = context.new_page()
            label = f"dialog:{dialog['route']}:{dialog['openButton']}"
            try:
                page.goto(f"{BASE}/#/{dialog['route']}", wait_until="networkidle")
                page.get_by_role("button", name=dialog["openButton"], exact=True).click()
                page.get_by_text(dialog["identity"], exact=False).first.wait_for()
                page.wait_for_timeout(500)
                failures = visible_control_failures(page)
                if failures:
                    raise AssertionError("; ".join(failures[:8]))
                assert_last_control_reachable(page)
                report["checks"].append(label)
                report["assertions"][label] = ["dialog-reachability"]
                executed.add("dialog-reachability")
            except Exception as error:
                report["failures"].append({"check": label, "error": str(error)})
            context.close()
        browser.close()
    # An assertion named by the matrix but never executed must not look like a pass.
    for name in sorted(set(matrix["browserAssertions"]) - executed):
        report["failures"].append({"check": name, "error": "assertion was never executed successfully"})
    REPORT_PATH.parent.mkdir(parents=True, exist_ok=True)
    REPORT_PATH.write_text(json.dumps(report, indent=2) + "\n")
    if report["failures"]:
        raise SystemExit(json.dumps(report, indent=2))
    print(f"validation matrix v1 passed for {commit}")


if __name__ == "__main__":
    main()
