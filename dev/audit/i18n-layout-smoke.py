#!/usr/bin/env python3
"""Layout and translation smoke for every locale and both pseudo-locales.

Builds the web client into a temporary directory, starts a throwaway server with
its own HOME and data, then walks every workspace and the command palette at a
phone and a desktop viewport. It reports, per locale:

* horizontal page overflow,
* text clipped by its box without an ellipsis, or placed outside the viewport,
* untranslated text: in en-XA anything without the pseudo-locale brackets, in the
  real locales any sentence identical to the one the English run shows,
* page errors.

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
ROUTES = ["browse", "query", "traps", "tools", "liveMibs", "agents", "mibs", "settings"]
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
            results = audit(browser, base, state, args.screenshots, args.wait)
            browser.close()
    finally:
        if process:
            process.terminate()
            process.wait(timeout=30)
        shutil.rmtree(work, ignore_errors=True)
    text = render(results)
    print(text)
    if args.report:
        args.report.write_text(text)
    if args.json:
        args.json.write_text(json.dumps(results, ensure_ascii=False, indent=1))
    broken = [r for r in results if r["overflow"] > 1 or r["outside"] or r["errors"]]
    return 1 if broken else 0


if __name__ == "__main__":
    sys.exit(main())
