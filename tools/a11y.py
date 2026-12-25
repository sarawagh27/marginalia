"""Accessibility check: runs axe-core on the main screens, in every theme and on phone and laptop sizes.

Setup and environment variables are the same as tools/e2e_smoke.py. Run:  python tools/a11y.py
One part only, e.g. to run several at once:  python tools/a11y.py phone dark
Automated checks find only some problems: still try the app with a keyboard and a screen reader.
"""
import json
import os
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

URL = os.environ.get("APP_URL", "http://localhost:4173/").rstrip("/")
AXE = Path(__file__).resolve().parents[1] / "node_modules/axe-core/axe.min.js"
RULES = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]
SIZES = {"phone": {"width": 390, "height": 844}, "laptop": {"width": 1366, "height": 768}}
THEMES = ("light", "sepia", "dark", "midnight")
only = set(sys.argv[1:])
assert only <= {*SIZES, *THEMES}, f"unknown part in {only}"
found = {}


def check(page, name, theme):
    page.wait_for_timeout(400)
    # axe doesn't know a modal dialog covers the page, so hide what is behind it
    page.add_style_tag(
        content="body:has(dialog:modal) :not(:has(dialog:modal), dialog:modal, dialog:modal *)"
        "{ visibility: hidden !important }"
    )
    if not page.evaluate("'axe' in window"):
        page.evaluate(AXE.read_text(encoding="utf-8"))
    # Themes only change colours, so everything but contrast is checked once, in the light theme
    rules = RULES if theme == "light" else {"type": "rule", "values": ["color-contrast"]}
    result = page.evaluate("runOnly => axe.run({ runOnly, resultTypes: ['violations'] })", rules)
    assert result["passes"], f"axe checked nothing on {name}"
    for v in result["violations"]:
        for node in v["nodes"]:
            key = (v["id"], " ".join(map(str, node["target"])))
            found.setdefault(key, (v["help"], node["failureSummary"], node["html"], []))[3].append(name)
    print(f"{name}: {len(result['violations'])} problem(s)", flush=True)


with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME_PATH"))
    for size, viewport in SIZES.items():
        for theme in THEMES:
            if (only & {*SIZES} and size not in only) or (only & {*THEMES} and theme not in only):
                continue
            ctx = b.new_context(viewport=viewport, reduced_motion="reduce", service_workers="block")
            page = ctx.new_page()
            at = f"{size}, {theme}"
            if theme == "light":  # the first visit always starts in the light theme
                for path, name in (("/", "bookshelf"), ("/library", "welcome"), ("/nonsense", "not found")):
                    page.goto(URL + path)
                    page.get_by_role("heading").first.wait_for()
                    check(page, f"{name} ({at})", theme)
            page.goto(f"{URL}/library")
            page.evaluate(
                "s => { localStorage.setItem('cr:onboarded', '1'); localStorage.setItem('cr:settings', s) }",
                json.dumps({"theme": theme}),
            )
            page.goto(f"{URL}/library")
            page.get_by_role("heading", name="Your library").wait_for()
            check(page, f"library ({at})", theme)
            page.get_by_role("button", name="account and cloud sync").locator("visible=true").click()
            page.get_by_role("dialog", name="Sign in to Marginalia").wait_for()
            check(page, f"sign-in ({at})", theme)
            page.goto(f"{URL}/saved")
            page.get_by_role("tab").first.wait_for()
            check(page, f"saved ({at})", theme)
            page.goto(f"{URL}/read/white-nights/1")
            page.locator(".word").first.wait_for()
            check(page, f"reader ({at})", theme)
            page.locator(".word").nth(12).click()
            check(page, f"word meaning ({at})", theme)
            page.keyboard.press("Escape")
            page.get_by_role("button", name="Reading settings").locator("visible=true").first.click()
            page.get_by_role("dialog", name="Reading studio").wait_for()
            check(page, f"settings ({at})", theme)
            ctx.close()
    b.close()

for (rule, target), (help_text, summary, html, places) in found.items():
    print(f"\n{rule}: {help_text}\n  {target}\n  {html[:200]}\n  {summary}\n  on: {'; '.join(places)}")
if found:
    sys.exit(f"\n{len(found)} accessibility problem(s)")
print("accessibility check passed")
