from pathlib import Path
import importlib.util
import json
import os
import re
from playwright.sync_api import sync_playwright

BASE = os.environ.get("MIB_BEACON_AUDIT_URL", "http://127.0.0.1:8899")
OUT = Path(os.environ.get("MIB_BEACON_THEME_AUDIT_OUT", "docs/audits/vscode-themes"))
OUT.mkdir(parents=True, exist_ok=True)

# The appliance requires a session; reuse the sign-in of the validation matrix.
os.environ.setdefault("MIB_BEACON_AUDIT_BASE", BASE)
SPEC = importlib.util.spec_from_file_location(
    "validation_matrix", Path(__file__).with_name("validation-matrix.py")
)
MATRIX = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MATRIX)


def open_settings(page):
    page.goto(f"{BASE}/#/settings", wait_until="networkidle")
    colors = page.get_by_role("radiogroup", name="Color mode")
    category = page.get_by_role("button", name=re.compile(r"^Appearance"))
    colors.or_(category).first.wait_for(timeout=30_000)
    # Compact layouts list the categories first.
    if not colors.is_visible():
        category.click()
        colors.wait_for(timeout=30_000)

VIEWPORTS = {
    "phone": {"width": 390, "height": 844},
    "tablet": {"width": 820, "height": 900},
    "desktop": {"width": 1440, "height": 900},
}
SCHEMES = {
    "dark": {
        "mode": "dark",
        "light": "code-oss-light-modern",
        "dark": "code-oss-dark-modern",
    },
    "light": {
        "mode": "light",
        "light": "code-oss-light-modern",
        "dark": "code-oss-dark-modern",
    },
}

report = {"captures": [], "checks": {}, "console_errors": []}


def check(name, condition):
    report["checks"][name] = bool(condition)


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(
        headless=True, channel=os.environ.get("MIB_BEACON_AUDIT_BROWSER_CHANNEL") or None
    )
    for viewport_name, viewport in VIEWPORTS.items():
        for scheme_name, preference in SCHEMES.items():
            context = browser.new_context(viewport=viewport, color_scheme=scheme_name)
            MATRIX.sign_in(context)
            context.add_init_script(
                script=f"""
                    localStorage.setItem('mibbeacon:theme', {json.dumps(preference["mode"])});
                    localStorage.setItem('mibbeacon:theme-light', {json.dumps(preference["light"])});
                    localStorage.setItem('mibbeacon:theme-dark', {json.dumps(preference["dark"])});
                    localStorage.setItem('mibbeacon:density', 'auto');
                """
            )
            page = context.new_page()
            page.on(
                "console",
                lambda message, v=viewport_name, s=scheme_name: (
                    report["console_errors"].append(
                        {"viewport": v, "scheme": s, "text": message.text}
                    )
                    if message.type == "error"
                    else None
                ),
            )
            open_settings(page)
            check(
                f"appearance-visible-{viewport_name}-{scheme_name}",
                page.get_by_role("heading", name="Appearance", exact=True).count() >= 1,
            )
            check(
                f"dark-modern-visible-{viewport_name}-{scheme_name}",
                page.get_by_role("button", name="Dark theme: Dark Modern", exact=True).count() == 1,
            )
            check(
                f"light-modern-visible-{viewport_name}-{scheme_name}",
                page.get_by_role("button", name="Light theme: Light Modern", exact=True).count() == 1,
            )
            check(
                f"no-body-overflow-{viewport_name}-{scheme_name}",
                page.locator("body").evaluate(
                    "body => body.scrollWidth <= body.clientWidth + 1"
                ),
            )
            theme_import = page.get_by_role("button", name="Import VS Code theme", exact=True)
            theme_import.scroll_into_view_if_needed()
            check(
                f"theme-import-reachable-{viewport_name}-{scheme_name}",
                theme_import.is_visible(),
            )
            target = OUT / f"settings-{viewport_name}-{scheme_name}.png"
            page.screenshot(path=str(target), full_page=True)
            report["captures"].append(str(target))
            context.close()

    context = browser.new_context(viewport=VIEWPORTS["desktop"], color_scheme="dark")
    MATRIX.sign_in(context)
    context.add_init_script(
        """
        localStorage.setItem('mibbeacon:theme', 'dark');
        localStorage.setItem('mibbeacon:theme-dark', 'code-oss-dark-modern');
        localStorage.setItem('mibbeacon:theme-light', 'code-oss-light-modern');
        """
    )
    page = context.new_page()
    open_settings(page)
    page.get_by_role("button", name="Dark theme: Dark Modern", exact=True).click()
    page.get_by_text("Dark 2026", exact=True).click()
    check(
        "dark-selection-persists",
        page.evaluate("localStorage.getItem('mibbeacon:theme-dark')")
        == "code-oss-dark-2026",
    )

    with page.expect_file_chooser() as chooser:
        page.get_by_role("button", name="Import VS Code theme", exact=True).click()
    chooser.value.set_files(
        {
            "name": "audit-night.jsonc",
            "mimeType": "application/json",
            "buffer": b"""
            {
              // JSONC is intentional.
              "name": "Audit Night",
              "type": "dark",
              "colors": {
                "editor.background": "#111111",
                "foreground": "#eeeeee",
                "button.background": "#0066aa",
                "button.foreground": "#ffffff",
              },
            }
            """,
        }
    )
    page.get_by_text("Audit Night", exact=True).first.wait_for()
    check("jsonc-import-installs", page.get_by_text("Audit Night", exact=True).count() >= 1)
    check(
        "jsonc-import-persists",
        "Audit Night"
        in page.evaluate("localStorage.getItem('mibbeacon:installed-themes-v1') || ''"),
    )

    # The catalog is enabled unless the user turns it off. Its search lives in the theme
    # picker that Settings opens in the Command Palette.
    search = page.get_by_placeholder("Search licensed Open VSX color themes")
    catalog = page.get_by_role("switch", name="Open VSX theme catalog", exact=True)

    def open_picker():
        page.get_by_role("button", name="Browse color themes in Command Palette", exact=True).click()
        page.wait_for_timeout(700)

    def close_picker():
        for _ in range(3):
            page.keyboard.press("Escape")
            page.wait_for_timeout(200)

    open_picker()
    check("open-vsx-search-available-by-default", search.is_visible())
    close_picker()
    catalog.click()
    open_picker()
    check("open-vsx-opt-out-hides-search", search.count() == 0)
    close_picker()
    catalog.click()
    open_picker()
    check("open-vsx-opt-in-restores-search", search.is_visible())
    close_picker()
    page.screenshot(path=str(OUT / "settings-desktop-imported-dark.png"), full_page=True)
    report["captures"].append(str(OUT / "settings-desktop-imported-dark.png"))
    context.close()
    browser.close()

Path(OUT / "audit.json").write_text(json.dumps(report, indent=2) + "\n")
if report["console_errors"] or not all(report["checks"].values()):
    raise SystemExit(json.dumps(report, indent=2))
print(json.dumps({"checks": len(report["checks"]), "captures": len(report["captures"])}))
