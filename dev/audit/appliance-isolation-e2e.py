#!/usr/bin/env python3
"""Two tenants, two users, two roles: isolation of the appliance server in the UI and API.

Starts the real server from source on a loopback port with a temporary HOME and data
directory, builds the web bundle into that directory, and drives both users through a
headless browser. Nothing outside the temporary directory is written.

    pnpm audit:appliance-isolation [--screenshots DIR]

Requires Python Playwright and Chrome or Chromium (override with MIB_AUDIT_BROWSER).
"""

from __future__ import annotations

import argparse
import json
import mimetypes
import os
import shutil
import socket
import subprocess
import tempfile
import time
import urllib.request
import uuid
from pathlib import Path

from playwright.sync_api import Browser, Page, expect, sync_playwright

ROOT = Path(__file__).resolve().parents[2]
SERVER = ROOT / "apps" / "server"
PASSWORD = "isolation-audit-Passw0rd!"
TENANT_KEY = "mibbeacon:server-tenant"
VIEWPORTS = {"phone": (390, 844), "desktop": (1366, 850)}


def free_port() -> int:
    with socket.socket() as probe:
        probe.bind(("127.0.0.1", 0))
        return probe.getsockname()[1]


def browser_executable() -> str | None:
    return os.environ.get("MIB_AUDIT_BROWSER") or next(
        (found for name in ("google-chrome-stable", "chromium") if (found := shutil.which(name))),
        None,
    )


def check(condition: bool, message: str) -> None:
    if not condition:
        raise AssertionError(message)
    print(f"ok - {message}")


class Session:
    """A signed-in browser context whose requests go through the same cookie jar."""

    def __init__(self, browser: Browser, base: str, web: Path, username: str) -> None:
        self.base = base
        self.context = browser.new_context(viewport={"width": 1366, "height": 850}, locale="en-US")
        self.context.route("**/*", lambda route: serve_web(route, base, web))
        self.page: Page = self.context.new_page()
        self.errors: list[str] = []
        self.page.on("pageerror", lambda error: self.errors.append(str(error)))
        self.page.goto(base)
        self.page.get_by_label("Username").fill(username)
        self.page.get_by_label("Password").fill(PASSWORD)
        self.page.get_by_role("button", name="Sign in", exact=True).click()
        expect(self.page.get_by_role("button", name="Server menu")).to_be_visible(timeout=60_000)

    def api(self, method: str, path: str, body: object = None) -> tuple[int, dict]:
        csrf = next(
            (c["value"] for c in self.context.cookies() if c["name"] == "mib_csrf"), ""
        )
        response = self.context.request.fetch(
            f"{self.base}/api/v1{path}",
            method=method,
            headers={
                "origin": self.base,
                "x-csrf-token": csrf,
                "content-type": "application/json",
                "idempotency-key": str(uuid.uuid4()),
            },
            data=None if body is None else json.dumps(body),
        )
        text = response.text()
        return response.status, json.loads(text) if text.startswith("{") else {"text": text}

    def text(self) -> str:
        return self.page.inner_text("body")


def serve_web(route, base: str, web: Path) -> None:
    """Serves the freshly built bundle; API, setup, and socket traffic reaches the server."""
    request = route.request
    path = request.url.removeprefix(base).split("?")[0].split("#")[0]
    if not request.url.startswith(base) or request.method != "GET" or path.startswith(("/api/", "/setup", "/health")):
        return route.fallback()
    target = (web / path.lstrip("/")).resolve()
    if not target.is_file() or web not in target.parents:
        target = web / "index.html"
    route.fulfill(
        path=target,
        content_type=mimetypes.guess_type(target.name)[0] or "application/octet-stream",
    )


def bootstrap(base: str, data: Path) -> None:
    token = json.loads((data / "bootstrap.token").read_text())["token"]
    body = {"token": token, "username": "admin", "displayName": "Admin", "password": PASSWORD}
    request = urllib.request.Request(
        f"{base}/setup/bootstrap",
        data=json.dumps(body).encode(),
        headers={"content-type": "application/json", "origin": base},
    )
    with urllib.request.urlopen(request, timeout=30) as response:
        check(response.status in (200, 201), "the first administrator is bootstrapped")


def wait_for(base: str, server: subprocess.Popen) -> None:
    deadline = time.monotonic() + 90
    while time.monotonic() < deadline:
        if server.poll() is not None:
            raise RuntimeError("the server exited during start-up")
        try:
            with urllib.request.urlopen(f"{base}/health/live", timeout=2):
                return
        except OSError:
            time.sleep(0.5)
    raise RuntimeError("the server did not become healthy")


def capture(session: Session, directory: Path | None, name: str) -> None:
    """Fails on horizontal overflow at phone and desktop width; optionally keeps images."""
    for size, (width, height) in VIEWPORTS.items():
        session.page.set_viewport_size({"width": width, "height": height})
        session.page.wait_for_timeout(600)
        overflow = session.page.evaluate("document.documentElement.scrollWidth - innerWidth")
        check(overflow <= 0, f"{name} fits the {size} viewport")
        if directory:
            session.page.screenshot(path=str(directory / f"{name}-{size}.png"))


def scenario(browser: Browser, base: str, web: Path, shots: Path | None) -> None:
    owner = browser.new_context()
    api = owner.request
    login = api.post(
        f"{base}/api/v1/auth/login",
        headers={"origin": base},
        data={"username": "admin", "password": PASSWORD},
    )
    check(login.ok, "the administrator signs in")

    def as_admin(path: str, body: dict) -> dict:
        csrf = next(c["value"] for c in owner.cookies() if c["name"] == "mib_csrf")
        response = api.post(
            f"{base}/api/v1{path}",
            headers={"origin": base, "x-csrf-token": csrf, "idempotency-key": str(uuid.uuid4())},
            data=body,
        )
        check(
            response.status in (200, 201),
            f"administrator: POST {path.split('/')[-1]} answered {response.status}"
            + ("" if response.ok else f" {response.text()}"),
        )
        return response.json()

    tenants = {}
    for slug, username, role in (("alpha", "ana", "operator"), ("beta", "bruno", "viewer")):
        tenant = as_admin("/tenants", {"slug": slug, "name": f"Tenant {slug.title()}"})["tenant"]
        as_admin("/users", {"username": username, "displayName": username.title(), "password": PASSWORD})
        as_admin(f"/tenants/{tenant['id']}/members", {"username": username, "role": role})
        agent = as_admin(
            f"/tenants/{tenant['id']}/agents",
            {
                "profile": {"name": f"{slug}-core-router", "host": "127.0.0.1", "version": "v2c"},
                "secrets": {"community": f"community-{slug}"},
            },
        )
        tenants[username] = (tenant, agent)
    owner.close()

    for username, other in (("ana", "bruno"), ("bruno", "ana")):
        session = Session(browser, base, web, username)
        (mine, my_agent), (theirs, their_agent) = tenants[username], tenants[other]
        base_mine, base_theirs = f"/tenants/{mine['id']}", f"/tenants/{theirs['id']}"

        status, listed = session.api("GET", "/tenants")
        check(
            status == 200 and [item["id"] for item in listed["items"]] == [mine["id"]],
            f"{username} is told about one tenant",
        )
        status, agents = session.api("GET", f"{base_mine}/agents")
        check(
            status == 200 and [item["id"] for item in agents["items"]] == [my_agent["id"]],
            f"{username} reads the agents of their own tenant",
        )
        for path in ("/agents", f"/agents/{their_agent['id']}", "/traps", "/trap-rules", "/audit"):
            status, body = session.api("GET", f"{base_theirs}{path}")
            check(status in (403, 404), f"{username} cannot read {path.split('/')[1]} of the other tenant")
            check(theirs["name"] not in json.dumps(body), f"{username} learns nothing from the refusal")
        status, _ = session.api("GET", f"{base_mine}/agents/{their_agent['id']}")
        check(status == 404, f"{username} cannot reach a foreign agent through their own tenant")
        for path in ("/admin/tenants", "/users", "/admin/backups", "/sessions"):
            status, _ = session.api("GET", path)
            check(status == 403, f"{username} is refused {path}")

        new_agent = {"profile": {"name": f"{username}-switch", "host": "127.0.0.2", "version": "v2c"}}
        status, _ = session.api("POST", f"{base_theirs}/agents", new_agent)
        check(status in (403, 404), f"{username} cannot create an agent in the other tenant")
        if username == "bruno":
            status, _ = session.api("POST", f"{base_mine}/agents", new_agent)
            check(status == 403, "the viewer cannot create an agent in their own tenant")
            status, _ = session.api(
                "POST",
                f"{base_mine}/traps/send",
                {"agentId": my_agent["id"], "kind": "trap", "trapOid": "1.3.6.1.6.3.1.1.5.1", "varbinds": []},
            )
            check(status == 403, "the viewer cannot send a trap")

        # The interface offers only this tenant, even when the stored choice is tampered with.
        session.page.evaluate(
            "([key, value]) => sessionStorage.setItem(key, value)", [TENANT_KEY, theirs["id"]]
        )
        session.page.goto(f"{base}/#/agents")
        session.page.reload()
        expect(session.page.get_by_text(f"{mine['slug']}-core-router").first).to_be_visible(timeout=60_000)
        text = session.text()
        check(theirs["name"] not in text, f"{username} does not see the other tenant")
        check(f"{theirs['slug']}-core-router" not in text, f"{username} does not see its agent")
        capture(session, shots, f"{username}-agents")

        session.page.set_viewport_size({"width": 1366, "height": 850})
        session.page.get_by_role("button", name="Server menu").click()
        session.page.get_by_role("button", name="Administration").click()
        expect(session.page.get_by_role("button", name="Back to workbench")).to_be_visible()
        for section in ("Backups", "Appliance status", "Tenants", "Accounts", "Audit log"):
            check(
                session.page.get_by_role("tab", name=section, exact=True).count() == 0,
                f"{username} is not offered {section}",
            )
        capture(session, shots, f"{username}-administration")
        check(not session.errors, f"{username} raised no page errors: {session.errors}")
        session.context.close()

    session = Session(browser, base, web, "admin")
    session.page.get_by_role("button", name="Server menu").click()
    session.page.get_by_role("button", name="Administration").click()
    session.page.get_by_role("tab", name="Backups", exact=True).click()
    expect(session.page.get_by_text("age-keygen", exact=False).first).to_be_visible()
    capture(session, shots, "admin-backups")
    session.page.set_viewport_size({"width": 390, "height": 844})
    session.page.get_by_role("button", name="Back to workbench").click()
    menu = session.page.get_by_role("button", name="Server menu")
    expect(menu).to_be_visible()
    check(menu.bounding_box()["y"] < 60, "the phone account button is in the only header")
    menu.click()
    for label in ("New tenant", "Administration", "Sign out"):
        expect(session.page.get_by_role("button", name=label)).to_be_visible()
    if shots:
        session.page.screenshot(path=str(shots / "admin-menu-phone.png"))
    check(not session.errors, f"the administrator raised no page errors: {session.errors}")
    session.context.close()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--screenshots", type=Path, help="directory for images of each state")
    arguments = parser.parse_args()
    shots = arguments.screenshots
    if shots:
        shots.mkdir(parents=True, exist_ok=True)
    cache = Path.home() / ".cache"
    cache.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="mibbeacon-isolation-", dir=cache) as temporary:
        work = Path(temporary)
        web, data, home = work / "web", work / "data", work / "home"
        home.mkdir()
        subprocess.run(
            ["pnpm", "exec", "vite", "build", "--outDir", str(web), "--emptyOutDir", "--logLevel", "warn"],
            cwd=SERVER,
            check=True,
        )
        port = free_port()
        base = f"http://localhost:{port}"
        environment = {
            **{k: v for k, v in os.environ.items() if not k.startswith("MIB_BEACON_")},
            "HOME": str(home),
            "XDG_CONFIG_HOME": str(home),
            "MIB_BEACON_BOOTSTRAP": "1",
            "MIB_BEACON_SERVER_DEV_LOCALHOST": "true",
            "MIB_BEACON_SERVER_DATA": str(data),
            "MIB_BEACON_SERVER_PORT": str(port),
            "MIB_BEACON_SERVER_GENERATE_SECRET_KEY": "true",
        }
        log = (work / "server.log").open("w")
        server = subprocess.Popen(
            ["node", "--import", "tsx", "src/server.ts"],
            cwd=SERVER,
            env=environment,
            stdout=log,
            stderr=subprocess.STDOUT,
        )
        try:
            wait_for(base, server)
            bootstrap(base, data)
            with sync_playwright() as playwright:
                browser = playwright.chromium.launch(executable_path=browser_executable())
                try:
                    scenario(browser, base, web.resolve(), shots)
                finally:
                    browser.close()
        finally:
            server.terminate()
            try:
                server.wait(timeout=20)
            except subprocess.TimeoutExpired:
                server.kill()
            log.close()


if __name__ == "__main__":
    main()
