"""End-to-end smoke test of the Marginalia reading flow.

Setup (once):  pip install playwright && playwright install chromium
Run:           npm run build && npx vite preview --port 4173 &   then   python tools/e2e_smoke.py
Optional env:  APP_URL (default http://localhost:4173/), CHROME_PATH (use an installed Chrome instead of Playwright's)
"""
import os
import re
import tempfile

from playwright.sync_api import sync_playwright, expect

URL = os.environ.get("APP_URL", "http://localhost:4173/")
CHROME_PATH = os.environ.get("CHROME_PATH")
OUT_DIR = os.path.join(tempfile.gettempdir(), "marginalia-e2e")
errors = []
os.makedirs(OUT_DIR, exist_ok=True)

with sync_playwright() as p:
    b = (
        p.chromium.launch(executable_path=CHROME_PATH, args=["--no-sandbox"])
        if CHROME_PATH
        else p.chromium.launch()
    )
    ctx = b.new_context(viewport={"width": 390, "height": 800}, device_scale_factor=2)
    page = ctx.new_page()
    page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
    page.on(
        "console",
        lambda m: errors.append(f"console: {m.text}")
        if m.type == "error" and "dictionaryapi" not in m.text and "ERR_" not in m.text
        else None,
    )

    page.goto(f"{URL.rstrip('/')}/library")
    expect(page.get_by_role("heading", name="What do you feel like reading?")).to_be_visible()
    page.get_by_role("button", name=re.compile(r"^Russian Classic")).click()
    page.get_by_role("button", name="Continue").click()
    expect(page.get_by_role("heading", name="Choose your paper and typeface")).to_be_visible()
    page.get_by_role("button", name="Continue").click()
    expect(page.get_by_role("heading", name="Set your daily pace and narrator")).to_be_visible()
    page.get_by_role("button", name="Continue").click()
    expect(page.get_by_role("heading", name="Your reading desk is ready")).to_be_visible()
    expect(page.get_by_role("button", name="Start White Nights")).to_be_visible()
    page.get_by_role("button", name="Open library").click()

    expect(page.get_by_role("heading", name="Marginalia")).to_be_visible()
    expect(page.get_by_role("heading", name="Your library")).to_be_visible()
    expect(page.get_by_role("button", name="For you")).to_be_visible()
    expect(page.get_by_role("button", name="Short reads")).to_be_visible()
    expect(page.get_by_role("heading", name="White Nights")).to_be_visible()
    expect(page.get_by_text("Complete guide (all 5 chapters)")).to_be_visible()
    expect(page.get_by_role("heading", name="Dr. Jekyll and Mr. Hyde")).to_have_count(0)
    expect(page.get_by_role("heading", name="Crime and Punishment")).to_be_visible()
    expect(page.get_by_role("heading", name="The Picture of Dorian Gray")).to_be_visible()
    expect(page.get_by_role("heading", name="Frankenstein")).to_be_visible()
    expect(page.get_by_role("heading", name="The Great Gatsby")).to_be_visible()
    expect(page.get_by_role("heading", name="The Awakening")).to_be_visible()
    expect(page.get_by_text("Translated by Constance Garnett").first).to_be_visible()
    expect(page.get_by_text("Moderate prose").first).to_be_visible()
    expect(page.get_by_text("0 of 10 min today")).to_be_visible()
    expect(page.get_by_role("region", name="Weekly summary")).to_be_visible()
    page.get_by_role("button", name="First lines").nth(1).click()
    expect(page.get_by_text("only possible when we are young").first).to_be_visible()
    page.screenshot(path=f"{OUT_DIR}/home.png")

    # library filters: check Plays filter shows Romeo and Juliet + Reading paths
    page.get_by_role("button", name="Finish in a weekend").click()
    expect(page.get_by_role("heading", name="The Awakening")).to_be_visible()
    expect(page.get_by_role("heading", name="Crime and Punishment")).to_have_count(0)
    page.get_by_role("button", name="Show full shelf").click()
    expect(page.get_by_role("heading", name="Crime and Punishment")).to_be_visible()
    page.get_by_role("button", name="Plays").click()
    expect(page.get_by_role("heading", name="Romeo and Juliet")).to_be_visible()
    page.get_by_role("button", name=re.compile(r"^All \(\d+\)$")).click()

    # import a custom text and remove it cleanly
    page.get_by_role("button", name="Import EPUB / PDF / text").click()
    imp_dlg = page.locator("dialog[open]")
    imp_dlg.get_by_label("Title", exact=True).fill("My Sample Story")
    imp_dlg.get_by_label("Book or passage text").fill(
        "It was a bright cold day in April, and the clocks were striking thirteen across the quiet square."
    )
    imp_dlg.get_by_role("button", name="Add to library").click()
    expect(page.get_by_role("heading", name="My Sample Story").first).to_be_visible()
    page.get_by_role("button", name="Back to library").click()
    page.get_by_role("button", name="Remove imported book").first.click()
    page.get_by_role("button", name="Remove book").click()
    expect(page.get_by_role("heading", name="My Sample Story")).to_have_count(0)

    # account / cloud sync dialog opens centered cleanly on mobile without overflow
    page.get_by_role("button", name="Account and cloud sync").click()
    auth_dlg = page.get_by_role("dialog", name="Sign in to Marginalia")
    expect(auth_dlg).to_be_visible()
    expect(auth_dlg.get_by_role("button", name="Continue with Google")).to_be_visible()
    auth_dlg.get_by_role("button", name="Close account dialog").click()

    # open Pride and Prejudice and verify URL route updates
    page.get_by_role("button", name="Pride and Prejudice").first.click()
    expect(page.get_by_role("heading", name="Chapter I").first).to_be_visible()
    expect(page).to_have_url(re.compile(r"/read/pride-and-prejudice/1$"))
    expect(page.get_by_text("min read")).to_be_visible()

    # the recap gives the chapter away, so it must come after the last paragraph
    recap = page.locator("summary", has_text="Recap: Chapter I")
    expect(recap).to_have_count(1)
    assert recap.bounding_box()["y"] > page.locator(".word").last.bounding_box()["y"], "Recap shown before the text"

    # open Contents & guide drawer and check Characters + Recap tabs
    page.get_by_role("button", name="Contents and guide").click()
    drawer = page.locator("dialog[open]")
    expect(drawer.get_by_role("tab", name="Contents")).to_be_visible()
    drawer.get_by_role("tab", name=re.compile(r"^Characters \(\d+\)$")).click()
    expect(drawer.get_by_text("Mr. Bennet", exact=True)).to_be_visible()
    drawer.get_by_role("tab", name="Guide").click()
    expect(drawer.get_by_text("Chapter I · Recap")).to_be_visible()
    drawer.get_by_role("button", name="Close contents drawer").click()

    # tap a word outside the glossary -> offline dictionary meaning
    page.locator(".word", has_text="truth").first.click()
    dlg = page.locator("dialog[open]")
    expect(dlg).to_contain_text("General dictionary meaning")
    dlg.get_by_role("button", name="Close").click()

    # tap a glossary word -> its meaning in this passage, then save it
    page.locator(".word", has_text="fortune").first.click()
    expect(dlg).to_contain_text("Meaning in this passage")
    expect(dlg).to_contain_text("a large amount of money")
    dlg.get_by_role("button", name="Save word").click()
    expect(dlg.get_by_role("button", name="Saved")).to_be_visible()
    page.screenshot(path=f"{OUT_DIR}/word.png")
    dlg.get_by_role("button", name="Close").click()

    # modern English on tap
    modern_btn = page.get_by_role("button", name="Show modern English").first
    if modern_btn.count() > 0:
        modern_btn.click()
        expect(page.get_by_role("button", name="Hide modern English").first).to_be_visible()

    # bookmark a paragraph (also checks quiet toast confirmation)
    page.get_by_role("button", name=re.compile("paragraph tools", re.I)).nth(1).click()
    page.get_by_role("button", name="Bookmark paragraph").nth(1).click()
    expect(page.get_by_role("button", name="Remove bookmark")).to_have_count(1)
    expect(page.get_by_role("status")).to_contain_text("Bookmark saved")

    # search jumps to the passage
    page.get_by_role("button", name="Search", exact=True).click()
    page.get_by_role("searchbox").fill("Michaelmas")
    page.locator("main button", has_text="before Michaelmas").first.click()
    expect(page.get_by_role("heading", name="Chapter I").first).to_be_visible()

    # saved page: words + quiz mode + bookmarks + highlights + backup
    page.get_by_role("button", name="Saved", exact=True).click()
    expect(page.get_by_role("tab", name="Words (1)")).to_be_visible()
    expect(page.get_by_text("1 word is ready to review")).to_be_visible()
    page.get_by_role("button", name="Quiz mode").click()
    expect(page.get_by_text("Complete the sentence")).to_be_visible()
    page.get_by_role("button", name="fortune", exact=True).click()
    page.get_by_role("button", name="Continue").click()
    expect(page.get_by_text("Review complete")).to_be_visible()
    page.get_by_role("button", name="Back to list").click()
    expect(page.get_by_text("Nothing due to review right now")).to_be_visible()
    page.get_by_role("tab", name="Bookmarks (1)").click()
    expect(page.get_by_role("button", name="Go to passage")).to_be_visible()
    page.get_by_role("tab", name="Ledger").click()
    expect(page.get_by_text("Books finished")).to_be_visible()
    page.get_by_role("tab", name="Highlights (0)").click()
    expect(page.get_by_role("tab", name="Backup")).to_be_visible()
    page.get_by_role("tab", name="Backup").click()
    expect(page.get_by_role("button", name="Export notes (.md)")).to_be_visible()
    expect(page.get_by_role("button", name="Export vocabulary (.csv)")).to_be_visible()
    with page.expect_download() as dl:
        page.get_by_role("button", name="Download backup").click()
    print("backup file:", dl.value.suggested_filename)
    page.get_by_role("button", name="Back", exact=True).click()

    # listen bar: voice selector shows presets + studio voices on mobile and persists choice
    page.get_by_role("button", name="Listen").click()
    voice_sel = page.get_by_label("Voice")
    expect(voice_sel).to_be_visible()
    expect(voice_sel.locator("option[value='preset:fireside']")).to_have_count(1)
    expect(voice_sel.locator("option[value='kokoro:bm_george']")).to_have_count(1)
    voice_sel.select_option("preset:fireside")
    page.screenshot(path=f"{OUT_DIR}/listen.png")
    page.get_by_role("button", name="Close read aloud").click()

    # settings popover studio: theme + goal + dyslexia font + live preview
    page.get_by_role("button", name="Reading settings").click()
    settings_dlg = page.get_by_role("dialog", name="Reading studio")
    expect(settings_dlg).to_be_visible()
    settings_dlg.get_by_role("button", name="Dark", exact=True).click()
    settings_dlg.get_by_role("button", name="Easy to read").click()
    settings_dlg.get_by_role("tab", name="Reading").click()
    settings_dlg.get_by_role("button", name="20 min").click()
    expect(settings_dlg.get_by_text("0 / 20 min")).to_be_visible()
    settings_dlg.get_by_role("button", name="Close reading studio").click()
    assert page.evaluate("document.documentElement.dataset.theme") == "dark"
    page.screenshot(path=f"{OUT_DIR}/reader-dark.png")

    # back to library; continue card + new goal
    page.get_by_role("button", name="Back to library").click()
    expect(page.get_by_text("Continue reading")).to_be_visible()
    expect(page.get_by_text("of 20 min")).to_be_visible()
    page.screenshot(path=f"{OUT_DIR}/home-after.png")

    # horizontal overflow check on mobile
    overflow = page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
    print("horizontal overflow px:", overflow)
    assert overflow == 0, f"Horizontal overflow detected: {overflow}px"

    # desktop layout: verify onboarding step 2 preview -> skip to library -> centered AuthModal + inline margin notes
    d = b.new_context(viewport={"width": 1280, "height": 800}).new_page()
    d.goto(f"{URL.rstrip('/')}/library")
    expect(d.get_by_role("heading", name="What do you feel like reading?")).to_be_visible()
    d.get_by_role("button", name=re.compile(r"^Russian Classic")).click()
    d.get_by_role("button", name="Continue").click()
    expect(d.get_by_role("heading", name="Choose your paper and typeface")).to_be_visible()
    d.wait_for_timeout(150)
    d.screenshot(path=f"{OUT_DIR}/onboarding.png")
    d.get_by_role("button", name="Skip to library").click()
    d.get_by_role("button", name="Account and cloud sync").click()
    d_auth = d.get_by_role("dialog", name="Sign in to Marginalia")
    expect(d_auth).to_be_visible()
    expect(d_auth.get_by_role("button", name="Start 1-click guest backup (no email)")).to_be_visible()
    expect(d_auth.get_by_role("button", name="Email me a sign-in link (no password)")).to_be_visible()
    d_auth.get_by_role("button", name="Email me a sign-in link (no password)").click()
    expect(d_auth.get_by_role("button", name="Send sign-in link")).to_be_visible()
    d_auth.get_by_role("button", name="Sign in with password").click()
    box = d_auth.bounding_box()
    assert box is not None and abs((box["x"] + box["width"] / 2) - 640) < 40, f"AuthModal not centered: {box}"
    d.wait_for_timeout(150)
    d.screenshot(path=f"{OUT_DIR}/auth.png")
    d.evaluate("document.documentElement.dataset.theme = 'midnight'")
    d.wait_for_timeout(100)
    d.screenshot(path=f"{OUT_DIR}/auth-midnight.png")
    d.evaluate("document.documentElement.dataset.theme = 'light'")
    d_auth.get_by_role("button", name="Close account dialog").click()
    # anywhere on a card opens the book, not just its button (force: the button covers the title)
    d.get_by_role("heading", name="Pride and Prejudice").first.click(force=True)
    expect(d.get_by_text("Key words in chapter")).to_be_visible()
    d.locator(".word", has_text="fortune").first.click()
    margin_def = d.get_by_role("region", name="Margin definition for fortune")
    expect(margin_def).to_be_visible()
    expect(margin_def).to_contain_text("a large amount of money")
    expect(d.locator("dialog[open]")).to_have_count(0)
    d.wait_for_timeout(150)
    d.screenshot(path=f"{OUT_DIR}/desktop-margin.png")
    margin_def.get_by_role("button", name="Close").click()
    expect(margin_def).to_have_count(0)
    d.get_by_role("button", name="Reading settings").click()
    d_studio = d.get_by_role("dialog", name="Reading studio")
    expect(d_studio).to_be_visible()
    expect(d.locator("dialog:modal")).to_have_count(0)
    d.wait_for_timeout(200)
    d.screenshot(path=f"{OUT_DIR}/settings.png")
    # verify clicking Aa while studio is open closes it cleanly instead of reopening
    d.get_by_role("button", name="Reading settings").click()
    expect(d_studio).to_be_hidden()
    d.get_by_role("button", name="Reading settings").click()
    expect(d_studio).to_be_visible()
    d_studio.get_by_role("tab", name="Reading").click()
    d_studio.get_by_role("button", name="Side by side").click()
    d_studio.get_by_role("button", name="Close reading studio").click()
    d.wait_for_timeout(300)
    d.screenshot(path=f"{OUT_DIR}/desktop.png")

    # verify play format rendering on Romeo and Juliet
    d.get_by_role("button", name="Back to library").click()
    expect(d.get_by_role("region", name="Passage of the day")).to_be_visible()
    d.wait_for_timeout(150)
    d.screenshot(path=f"{OUT_DIR}/desktop-library.png")
    d.get_by_role("region", name="Weekly summary").scroll_into_view_if_needed()
    d.get_by_role("region", name="Weekly summary").screenshot(path=f"{OUT_DIR}/reading-activity.png")

    d.get_by_role("button", name="Romeo and Juliet").first.click()
    d.get_by_role("button", name="Next scene").click()
    expect(d.get_by_text("Enter Sampson and Gregory", exact=False)).to_be_visible()
    expect(d.get_by_text("Sampson", exact=True).first).to_be_visible()

    # verify paginated mode + previous-chapter recap + character card lookup
    d.get_by_role("button", name="Reading settings").click()
    d_pag = d.get_by_role("dialog", name="Reading studio")
    d_pag.get_by_role("button", name="Pages", exact=True).click()
    d_pag.get_by_role("tab", name="Sound").click()
    d_pag.get_by_role("button", name="Rain", exact=True).click()
    d_pag.get_by_role("button", name="Close reading studio").click()
    expect(d.get_by_text(re.compile(r"Page 1 of \d+"))).to_be_visible()
    d.get_by_role("button", name="Mute ambient sound").click()
    expect(d.get_by_role("button", name="Unmute ambient sound")).to_be_visible()
    d.wait_for_timeout(120)
    d.screenshot(path=f"{OUT_DIR}/desktop-paginated.png")

    # One-tap Evening Routine -> switches to midnight, starts rain & live 30m countdown, then restores
    d.get_by_role("button", name="Evening routine").click()
    assert d.evaluate("document.documentElement.dataset.theme") == "midnight"
    expect(d.get_by_text(re.compile(r"^(29|30):\d{2}$"))).to_be_visible()
    d.get_by_role("button", name="Evening routine").click()

    # Check / and /about showcase hero + apparatus sections
    d.goto(URL)
    expect(d.get_by_role("heading", name="The Reading Apparatus:")).to_be_visible()
    expect(d.get_by_role("button", name="[ Open Library ]")).to_be_visible()
    d.goto(f"{URL.rstrip('/')}/about")
    expect(d.get_by_role("heading", name="The Reading Apparatus:")).to_be_visible()

    # Check /p/<slug> shareable passage route (stateless fallback when Postgres env is unset)
    import base64, json
    payload = base64.urlsafe_b64encode(json.dumps({
        "b": "white-nights",
        "t": "White Nights",
        "a": "Fyodor Dostoevsky",
        "ci": 0,
        "ct": "First Night",
        "q": "A whole minute of bliss! Is that really so little even for a whole human lifetime?"
    }).encode("utf-8")).decode("ascii").rstrip("=")
    d.goto(f"{URL.rstrip('/')}/p/s-{payload}")
    expect(d.get_by_text("A whole minute of bliss!")).to_be_visible()
    expect(d.get_by_role("button", name="Read in White Nights")).to_be_visible()

    # Unknown addresses say so, and offer a way back
    for path in ("nonsense", "read/not-a-book/1"):
        d.goto(f"{URL.rstrip('/')}/{path}")
        expect(d.get_by_role("heading", name="We couldn’t find that page")).to_be_visible()
        assert d.url.endswith(path), f"{path} was redirected to {d.url}"
    d.get_by_role("link", name="Go to the library").click()
    expect(d.get_by_role("heading", name="Your library")).to_be_visible()
    d.go_back()
    expect(d.get_by_role("heading", name="We couldn’t find that page")).to_be_visible()
    b.close()

print("ERRORS:", errors if errors else "none")
assert not errors, f"Console/page errors: {errors}"
print("e2e passed")
