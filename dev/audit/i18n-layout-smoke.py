#!/usr/bin/env python3
"""Layout and translation smoke for every locale and both pseudo-locales.

Builds the web client into a temporary directory, starts a throwaway server with
its own HOME and data, then walks every workspace and the command palette at a
phone and a desktop viewport. With --dialogs it also opens the main dialogs and
every appliance administration section in es, fr and ar, at phone, both
foldable, tablet and desktop sizes, in the light and dark schemes (the English
run records which control each step clicks). It reports, per locale:

* horizontal page overflow,
* text clipped by its box without an ellipsis, or placed outside the viewport,
* untranslated text: in en-XA anything without the pseudo-locale brackets, in the
  real locales any sentence identical to the one the English run shows,
* page errors, and controls that no amount of scrolling reaches.

Usage (from the repository root):
    python3 dev/audit/i18n-layout-smoke.py --report docs/audits/post-v1-i18n-run.md

Requires Playwright for Python and Google Chrome (see --chrome).
"""

from __future__ import annotations

import argparse
import json
import os
import re
import secrets
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
SERVER_DIR = ROOT / "apps" / "server"
AUDIT_KEY = "mibbeacon:i18n-audit"
VIEWPORTS = {"390x844": (390, 844), "1366x850": (1366, 850)}
ROUTES = ["browse", "query", "traps", "tools", "live-mibs", "agents", "mibs", "settings"]
# name -> (browser language, pseudo-locale)
LOCALES = {
    "en": ("en-US", None),
    "en-XA": ("en-US", "en-XA"),
    "ar-XB": ("en-US", "ar-XB"),
    "es": ("es-AR", None),
    "pt": ("pt-BR", None),
    "fr": ("fr-FR", None),
    "ar": ("ar-EG", None),
}

# Runs in the page. Returns visible copy and layout faults.
PROBE = r"""
() => {
  const vw = window.innerWidth;
  const texts = new Set();
  const clipped = [];
  const outside = [];
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.display !== 'none';
  };
  const scrollsSideways = (el) => {
    for (let p = el.parentElement; p; p = p.parentElement) {
      const o = getComputedStyle(p).overflowX;
      if ((o === 'auto' || o === 'scroll') && p.scrollWidth > p.clientWidth + 1) return true;
    }
    return false;
  };
  for (const el of document.querySelectorAll('body *')) {
    if (['SCRIPT', 'STYLE', 'SVG', 'PATH'].includes(el.tagName.toUpperCase())) continue;
    if (!visible(el)) continue;
    for (const name of ['aria-label', 'placeholder', 'title']) {
      const value = el.getAttribute(name);
      if (value) texts.add(value.trim());
    }
    const own = [...el.childNodes]
      .filter((n) => n.nodeType === 3)
      .map((n) => n.textContent)
      .join('')
      .trim();
    if (!own) continue;
    texts.add(own);
    const style = getComputedStyle(el);
    const hidden = style.overflowX === 'hidden' || style.overflow === 'hidden';
    if (hidden && style.textOverflow !== 'ellipsis' && el.scrollWidth > el.clientWidth + 1) {
      clipped.push(own.slice(0, 60));
    }
    const r = el.getBoundingClientRect();
    if ((r.right > vw + 1 || r.left < -1) && !scrollsSideways(el)) outside.push(own.slice(0, 60));
  }
  return {
    overflow: document.documentElement.scrollWidth - vw,
    dir: document.documentElement.dir,
    lang: document.documentElement.lang,
    texts: [...texts],
    clipped,
    outside,
  };
}
"""

# Buttons, inputs and close controls that are outside the window with nothing to
# scroll them into it.
UNREACHABLE = r"""
() => {
  const scrolls = (el, axis) => {
    for (let p = el.parentElement; p; p = p.parentElement) {
      const o = getComputedStyle(p)[axis === 'y' ? 'overflowY' : 'overflowX'];
      const more = axis === 'y' ? p.scrollHeight > p.clientHeight + 1 : p.scrollWidth > p.clientWidth + 1;
      if ((o === 'auto' || o === 'scroll') && more) return true;
    }
    return false;
  };
  const dialogs = [...document.querySelectorAll('[role=dialog]')];
  const scope = dialogs.length ? dialogs[dialogs.length - 1] : document.body;
  const lost = [];
  for (const el of scope.querySelectorAll('button,[role=button],input,textarea,[role=switch],[role=tab]')) {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    if (r.width <= 1 || r.height <= 1 || s.visibility === 'hidden' || s.opacity === '0') continue;
    const down = (r.bottom > innerHeight + 2 || r.top < -2) && !scrolls(el, 'y');
    const side = (r.right > innerWidth + 2 || r.left < -2) && !scrolls(el, 'x');
    if (down || side) lost.push((el.getAttribute('aria-label') || el.textContent || el.tagName).trim().slice(0, 60));
  }
  return lost;
}
"""

# Tab and button labels cut off with an ellipsis. Listed, not fatal: some hold data.
TRUNCATED = r"""
() => [...document.querySelectorAll('[role=tab] *, [role=button] *, button *')]
  .filter((el) => el.children.length === 0 && el.textContent.trim()
    && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1)
    && el.clientWidth > 0 && getComputedStyle(el).overflow !== 'visible')
  .map((el) => el.textContent.trim().slice(0, 60))
"""

# Every visible control, in document order; a step is recorded as an index here.
CONTROLS = "button,[role=button],[role=tab],[role=combobox],[role=radio]"
CONTROL_NAMES = r"""
(selector) => [...document.querySelectorAll(selector)].map((el) => {
  const r = el.getBoundingClientRect();
  return r.width > 1 && r.height > 1
    ? (el.getAttribute('aria-label') || el.innerText || '').replace(/\s+/g, ' ').trim()
    : null;
})
"""

DIALOG_VIEWPORTS = {
    "390x844": (390, 844),
    "800x840": (800, 840),
    "960x680": (960, 680),
    "820x1180": (820, 1180),
    "1366x850": (1366, 850),
}
DIALOG_LOCALES = ["es", "fr", "ar"]

ADMIN_SECTIONS = [
    "My account", "Appliance status", "Backups", "Tenants", "Accounts",
    "Members and roles", "Service accounts", "Single sign-on", "Sessions",
    "Audit log", "Action security",
]

# (name, route, English control names to click in order; alternatives split by "||").
# A step whose control does not exist at a size is skipped and listed.
DIALOGS = [
    ("shortcuts", "browse", ["^Keyboard shortcuts$"]),
    ("server-menu", "browse", ["^Server menu$"]),
    ("more", "browse", ["^More$"]),
    ("node-details", "browse", ["^View details for iso$"]),
    ("agent-profile", "agents", ["^(Add|New) profile$"]),
    ("snmp-version", "results", ["^SNMP version"]),
    ("agent-select", "results", ["^Agent: No agent"]),
    ("saved-work", "results", ["^Saved work$"]),
    ("set-form", "results", ["^Set$"]),
    ("trap-rules", "traps", ["^Rules$"]),
    ("trap-users", "traps", ["^v3 users$"]),
    ("trap-composer", "traps", ["^Send$"]),
    ("trap-severity", "traps", ["^All severities"]),
    ("trap-filters", "traps", ["^Filters$"]),
    ("tools-more", "tools", ["^More"]),
    ("watches", "tools", ["^Watches$"]),
    ("discovery", "tools", ["^Discovery$"]),
    ("compare", "tools", ["^Compare$"]),
    ("ports", "tools", ["^Ports$"]),
    ("import-sheet", "mibs", ["^Import MIBs$"]),
    ("theme-picker", "settings", ["^Appearance", "^Dark theme"]),
    ("language", "settings", ["^Language", "^(Language|System)"]),
    ("notifications", "settings", ["^Notifications"]),
    ("live-mib-settings", "settings", ["^Live MIBs.*||^Live MIBs$"]),
    ("mib-sources", "settings", ["^MIB sources"]),
    ("source-editor", "settings", ["^MIB sources", "^(Add|New) source"]),
    ("automation", "settings", ["^Privacy and automation"]),
    ("activity", "settings", ["^Activity and packet capture"]),
]
for _section in ADMIN_SECTIONS:
    DIALOGS.append((f"admin-{_section}", "browse", ["^Administration$||^Server menu$", "^Administration$||^" + _section + "$", "^" + _section + "$"]))


def click_step(page, pattern: str, recorded: int | None) -> int | None:
    """Clicks the control at the recorded index, or the last match of the English pattern."""
    index = recorded
    if index is None:
        names = page.evaluate(CONTROL_NAMES, CONTROLS)
        for alternative in pattern.split("||"):
            found = [i for i, name in enumerate(names) if name and re.search(alternative, name)]
            if found:
                index = found[-1]
                break
    if index is None:
        return None
    try:
        page.locator(CONTROLS).nth(index).click(timeout=3000)
    except Exception:  # covered or detached: reported as a skipped step
        return None
    page.wait_for_timeout(350)
    return index


def audit_dialogs(browser, base: str, state: dict, shots: Path | None, wait: int, only: str | None):
    results, skipped = [], []
    recorded: dict[tuple[str, str], list[int | None]] = {}
    for viewport, (width, height) in DIALOG_VIEWPORTS.items():
        for locale in ["en", *DIALOG_LOCALES]:
            for scheme in ["light"] if locale == "en" else ["light", "dark"]:
                context = browser.new_context(
                    locale=LOCALES[locale][0],
                    storage_state=state,
                    viewport={"width": width, "height": height},
                    color_scheme=scheme,
                )
                page = context.new_page()
                errors: list[str] = []
                page.on("pageerror", lambda error: errors.append(str(error)[:200]))
                page.goto(base)
                page.wait_for_timeout(wait * 4)
                for name, route, steps in DIALOGS:
                    if only and not re.search(only, name):
                        continue
                    key = (viewport, name)
                    if locale != "en" and key not in recorded:
                        continue
                    # A reload is the one reset that closes every dialog and drawer.
                    page.goto(f"{base}/#/{route}")
                    page.reload()
                    page.wait_for_timeout(wait * 3)
                    taken: list[int | None] = []
                    for position, pattern in enumerate(steps):
                        known = recorded[key][position] if locale != "en" else None
                        if locale != "en" and known is None:
                            taken.append(None)
                            continue
                        taken.append(click_step(page, pattern, known))
                    if locale == "en":
                        if taken[-1] is None:
                            skipped.append(f"{viewport} {name}")
                            continue
                        recorded[key] = taken
                    page.wait_for_timeout(wait)
                    found = page.evaluate(PROBE)
                    results.append(
                        {
                            "truncated": sorted(set(page.evaluate(TRUNCATED))),
                            "locale": locale,
                            "viewport": viewport,
                            "scheme": scheme,
                            "route": name,
                            "overflow": found["overflow"],
                            "clipped": sorted(set(found["clipped"])),
                            "outside": sorted(set(found["outside"])),
                            "unreachable": sorted(set(page.evaluate(UNREACHABLE))),
                            "errors": sorted(set(errors)),
                        }
                    )
                    errors.clear()
                    if shots:
                        page.screenshot(path=str(shots / f"{locale}-{viewport}-{scheme}-{name}.png"))
                context.close()
    return results, skipped


def render_dialogs(results, skipped) -> str:
    lines = ["", "Dialogs and administration sections:", "",
             f"{len(results)} screens checked; not offered at that size: {', '.join(skipped) or 'none'}.", ""]
    for r in results:
        where = f"{r['locale']} {r['viewport']} {r['scheme']} {r['route']}"
        if r["overflow"] > 1:
            lines.append(f"- {where}: page overflows by {r['overflow']}px")
        for kind in ("clipped", "outside", "unreachable", "truncated", "errors"):
            if r[kind]:
                lines.append(f"- {where}: {kind}: " + "; ".join(repr(t[:60]) for t in r[kind][:6]))
    return "\n".join(lines) + "\n"


# Words that are the same in every language.
KEPT = set(
    "mib mibs beacon snmp oid oids ip ipv4 ipv6 udp tcp tls ssh http https api url dns json csv png "
    "pdf zip yaml xml usm get getnext getbulk set walk trap traps inform pcapng net-snmp linux web "
    "lan smtp webdav oidc sso prometheus grafana zabbix docker cisco vsx open mibbeacon admin lab "
    "ctrl cmd shift space esc enter tx rx err kib mib gib next bulk node iso jsonc vsix wcag "
    # Bundled theme names are product names.
    "dark light modern".split()
)


# Module names, addresses and revision lines come from the data, not the interface.
DATA = re.compile(r"^(RFC[0-9-]*[A-Z-]*|[A-Z][A-Za-z0-9]*(-[A-Za-z0-9]+)*-(MIB|SMI|TC|CONF)|https?://.*|rev [0-9]{12}Z.*)$")


def words(text: str) -> list[str]:
    if DATA.match(text):
        return []
    cleaned = "".join(ch if ch.isalpha() or ch == "-" else " " for ch in text)
    return [w for w in cleaned.split() if len(w) > 2 and w.lower() not in KEPT]


def untranslated(locale: str, texts: list[str], english: set[str]) -> list[str]:
    if locale == "en":
        return []
    if locale == "en-XA":
        return sorted(
            t for t in texts if words(t) and "\uff3b" not in t and "\uff3d" not in t
        )
    if locale == "ar-XB":
        return []  # Same strings as English wrapped in bidi controls; layout only.
    # A sentence of two or more words that reads exactly as in English.
    return sorted(t for t in texts if t in english and len(words(t)) > 1)


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def start_server(work: Path, web: Path):
    """Runs the server from source with a private bundle, home and database."""
    port = free_port()
    data = work / "data"
    home = work / "home"
    home.mkdir()
    # The server resolves its bundle relative to its sources, so run from a copy
    # of the source directory with the freshly built client next to it.
    app = work / "app"
    shutil.copytree(SERVER_DIR / "src", app / "src")
    (app / "dist").mkdir()
    shutil.copytree(web, app / "dist" / "web")
    shutil.copy(SERVER_DIR / "package.json", app / "package.json")
    if (SERVER_DIR / "node_modules").exists():
        os.symlink(SERVER_DIR / "node_modules", app / "node_modules")
    # Hoisted dependencies resolve from the parent of the copy.
    os.symlink(ROOT / "node_modules", work / "node_modules")
    shutil.copy(ROOT / "tsconfig.base.json", work / "tsconfig.base.json")
    env = {
        **os.environ,
        "HOME": str(home),
        "XDG_CONFIG_HOME": str(home),
        "MIB_BEACON_BOOTSTRAP": "1",
        "MIB_BEACON_SERVER_DEV_LOCALHOST": "true",
        "MIB_BEACON_SERVER_DATA": str(data),
        "MIB_BEACON_SERVER_PORT": str(port),
        "MIB_BEACON_SERVER_GENERATE_SECRET_KEY": "true",
    }
    log = open(work / "server.log", "w")
    process = subprocess.Popen(
        ["node", "--import", "tsx", str(app / "src" / "server.ts")],
        cwd=SERVER_DIR,
        env=env,
        stdout=log,
        stderr=log,
    )
    base = f"http://localhost:{port}"
    token_file = data / "bootstrap.token"
    for _ in range(300):
        if process.poll() is not None:
            sys.exit(f"server exited: {(work / 'server.log').read_text()[-2000:]}")
        try:
            if token_file.exists():
                urllib.request.urlopen(base, timeout=1)
                break
        except OSError:
            pass
        time.sleep(0.2)
    else:
        process.terminate()
        sys.exit("server did not start")
    password = secrets.token_urlsafe(18) + "aA1!"
    body = {
        "token": json.loads(token_file.read_text())["token"],
        "username": "admin",
        "displayName": "Admin",
        "password": password,
    }
    request = urllib.request.Request(
        f"{base}/setup/bootstrap",
        data=json.dumps(body).encode(),
        headers={"content-type": "application/json", "origin": base},
    )
    urllib.request.urlopen(request, timeout=30)
    return process, base, password


def sign_in(browser, base: str, password: str) -> dict:
    context = browser.new_context(locale="en-US")
    page = context.new_page()
    page.goto(base)
    page.get_by_label("Username").fill("admin")
    page.get_by_label("Password").fill(password)
    page.get_by_role("button", name="Sign in", exact=True).click()
    page.wait_for_timeout(5000)
    if page.get_by_label("Tenant name").count():
        page.get_by_label("Tenant name").fill("Lab")
        page.get_by_role("button", name="Create tenant").click()
        page.wait_for_timeout(8000)
    state = context.storage_state()
    context.close()
    return state


def audit(browser, base: str, state: dict, shots: Path | None, wait: int):
    results = []
    english: dict[tuple[str, str], set[str]] = {}
    for locale, (language, pseudo) in LOCALES.items():
        for viewport, (width, height) in VIEWPORTS.items():
            context = browser.new_context(
                locale=language, storage_state=state, viewport={"width": width, "height": height}
            )
            if pseudo:
                context.add_init_script(
                    f"localStorage.setItem({json.dumps(AUDIT_KEY)}, {json.dumps(pseudo)})"
                )
            page = context.new_page()
            errors: list[str] = []
            page.on("pageerror", lambda error: errors.append(str(error)[:200]))
            page.goto(base)
            page.wait_for_timeout(wait * 3)
            for route in ROUTES + ["palette"]:
                if route == "palette":
                    page.keyboard.press("Control+Shift+Space")
                else:
                    page.evaluate(f"location.hash = '#/{route}'")
                page.wait_for_timeout(wait)
                found = page.evaluate(PROBE)
                key = (viewport, route)
                if locale == "en":
                    english[key] = set(found["texts"])
                results.append(
                    {
                        "locale": locale,
                        "viewport": viewport,
                        "route": route,
                        "dir": found["dir"],
                        "lang": found["lang"],
                        "overflow": found["overflow"],
                        "clipped": sorted(set(found["clipped"])),
                        "outside": sorted(set(found["outside"])),
                        "untranslated": untranslated(
                            locale, found["texts"], english.get(key, set())
                        ),
                        "errors": sorted(set(errors)),
                    }
                )
                errors.clear()
                if shots:
                    page.screenshot(path=str(shots / f"{locale}-{viewport}-{route}.png"))
            context.close()
    return results


def render(results) -> str:
    lines = [
        "| Locale | Viewport | Screens | Page overflow | Clipped | Off-screen | Untranslated | Errors |",
        "| --- | --- | --- | --- | --- | --- | --- | --- |",
    ]
    for locale in LOCALES:
        for viewport in VIEWPORTS:
            rows = [r for r in results if r["locale"] == locale and r["viewport"] == viewport]
            lines.append(
                f"| {locale} | {viewport} | {len(rows)} | {sum(r['overflow'] > 1 for r in rows)} | "
                + " | ".join(
                    str(sum(len(r[k]) for r in rows))
                    for k in ("clipped", "outside", "untranslated", "errors")
                )
                + " |"
            )
    lines += ["", "Findings:", ""]
    for r in results:
        where = f"{r['locale']} {r['viewport']} {r['route']}"
        if r["overflow"] > 1:
            lines.append(f"- {where}: page overflows by {r['overflow']}px")
        for kind in ("clipped", "outside", "untranslated", "errors"):
            if r[kind]:
                sample = "; ".join(repr(t[:70]) for t in r[kind][:8])
                more = f" (+{len(r[kind]) - 8} more)" if len(r[kind]) > 8 else ""
                lines.append(f"- {where}: {kind}: {sample}{more}")
    return "\n".join(lines) + "\n"


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--report", type=Path, help="write the Markdown result here")
    parser.add_argument("--json", type=Path, help="write the raw results here")
    parser.add_argument("--screenshots", type=Path, help="directory for screenshots")
    parser.add_argument("--work", type=Path, help="parent directory for temporary files")
    parser.add_argument("--chrome", default="/usr/bin/google-chrome-stable")
    parser.add_argument("--wait", type=int, default=900, help="settle time per screen, ms")
    parser.add_argument("--dialogs", action="store_true", help="also open dialogs and admin sections")
    parser.add_argument("--only", help="with --dialogs: only the steps whose name matches this")
    args = parser.parse_args()
    parent = args.work or Path.home() / ".cache" / "mibbeacon-audit"
    parent.mkdir(parents=True, exist_ok=True)
    if args.screenshots:
        args.screenshots.mkdir(parents=True, exist_ok=True)
    work = Path(tempfile.mkdtemp(prefix="i18n-", dir=parent))
    process = None
    try:
        web = work / "web"
        subprocess.run(
            ["pnpm", "exec", "vite", "build", "--outDir", str(web), "--emptyOutDir"],
            cwd=SERVER_DIR,
            check=True,
            stdout=subprocess.DEVNULL,
        )
        process, base, password = start_server(work, web)
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(executable_path=args.chrome)
            state = sign_in(browser, base, password)
            results = [] if args.only else audit(browser, base, state, args.screenshots, args.wait)
            dialogs, skipped = (
                audit_dialogs(browser, base, state, args.screenshots, args.wait, args.only)
                if args.dialogs
                else ([], [])
            )
            browser.close()
    finally:
        if process:
            process.terminate()
            process.wait(timeout=30)
        shutil.rmtree(work, ignore_errors=True)
    text = render(results) + (render_dialogs(dialogs, skipped) if args.dialogs else "")
    print(text)
    if args.report:
        args.report.write_text(text)
    if args.json:
        args.json.write_text(json.dumps(results, ensure_ascii=False, indent=1))
    broken = [
        r
        for r in [*results, *dialogs]
        if r["overflow"] > 1 or r["outside"] or r["errors"] or r.get("unreachable")
    ]
    return 1 if broken else 0


if __name__ == "__main__":
    sys.exit(main())
