"""Draw the 1200x630 link-preview cards: one per book in public/covers/cards/, and the home page's og-card.jpg.

Run again after adding a book or changing a title, cover or palette:
    python tools/scripts/build_link_cards.py
Needs Playwright (see the end-to-end test in the README) and internet access for the fonts.
"""

import html
import json
import os
import re
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PALETTES = (ROOT / "src/components/intro/hardcoverPalettes.ts").read_text(encoding="utf-8")
OUT = ROOT / "public/covers/cards"

PAGE = """<!doctype html><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600&family=IBM+Plex+Mono:wght@500&display=block">
<style>
*{{box-sizing:border-box;margin:0}}
body{{width:1200px;height:630px;overflow:hidden;color:#f7efe3;font-family:'Cormorant Garamond';
 background:radial-gradient(circle at 78% 50%,color-mix(in srgb,{color} 60%,transparent),transparent 58%),linear-gradient(#1b1917,#121110);
 display:flex;align-items:center;justify-content:space-between;padding:0 96px 0 80px}}
.text{{width:610px;height:470px;display:flex;flex-direction:column}}
.brand,.foot{{font:500 21px 'IBM Plex Mono';letter-spacing:.08em;color:{foil}}}
h1{{font-weight:500;font-size:{size}px;line-height:1;letter-spacing:-.02em;margin-top:auto}}
.by{{font-size:38px;margin:20px 0 auto;opacity:.85}}
.book{{position:relative;width:340px;height:510px;transform:rotate(4deg);border-radius:4px 8px 8px 4px;overflow:hidden;
 box-shadow:0 30px 60px rgba(0,0,0,.6);text-align:center;color:{coverInk}}}
.book img{{width:100%;height:100%;display:block}}
.book p{{position:absolute;left:56px;right:56px;font-weight:600;line-height:1.05;text-wrap:balance}}
</style>
<div class="text"><p class="brand">MARGINALIA</p><h1>{title}</h1><p class="by">{author}</p>
<p class="foot">Read it free, with help in the margins</p></div>
<div class="book"><img src="{cover}"><p style="top:62px;font-size:{small}px">{title}</p></div>"""


HOME = """<!doctype html><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;1,500&family=IBM+Plex+Mono:wght@500&display=block">
<style>
*{{box-sizing:border-box;margin:0}}
body{{position:relative;width:1200px;height:630px;overflow:hidden;color:#f7efe3;font-family:'Cormorant Garamond';
 background:radial-gradient(circle at 78% 50%,#4a3a2a,transparent 60%),linear-gradient(#1b1917,#121110)}}
.text{{position:absolute;left:80px;top:80px;width:530px;height:470px;display:flex;flex-direction:column}}
.brand,.foot{{font:500 21px 'IBM Plex Mono';letter-spacing:.08em;color:#ebd7b0}}
h1{{font-weight:500;font-size:82px;line-height:1;letter-spacing:-.02em;margin:auto 0}}
i{{color:#f2ba5a}}
.book{{position:absolute;width:250px;height:375px;border-radius:4px 7px 7px 4px;overflow:hidden;box-shadow:0 26px 50px rgba(0,0,0,.65);text-align:center}}
.book img{{width:100%;height:100%;display:block}}
.book p{{position:absolute;left:38px;right:38px;top:44px;font-weight:600;font-size:26px;line-height:1.05;text-wrap:balance}}
</style>
<div class="text"><p class="brand">MARGINALIA</p><h1>Classic books, with <i>quiet help</i> in the margins</h1>
<p class="foot">{count} classics, free to read</p></div>{books}"""
# (book, left, top, tilt), back to front
HOME_BOOKS = [
    ("white-nights", 632, 48, -7),
    ("pride-and-prejudice", 908, 48, 7),
    ("romeo-and-juliet", 770, 206, 1),
]


def palette_of(book_id: str) -> dict[str, str]:
    block = re.search(rf"'?{re.escape(book_id)}'?: \{{(.*?)\n  \}}", PALETTES, re.S)
    assert block, f"no palette for {book_id}"
    palette = dict(re.findall(r"(\w+): '([^']+)'", block[1]))
    if "lightStage: true" in block[1]:
        palette["foil"] = "#ebd7b0"  # their own dark foil would vanish on the dark card
    return palette


def main() -> None:
    books = json.loads((ROOT / "public/books/index.json").read_text(encoding="utf-8"))["books"]
    OUT.mkdir(parents=True, exist_ok=True)
    temp = OUT / "card.html"
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get("CHROME_PATH"))
        page = browser.new_page(viewport={"width": 1200, "height": 630})
        for book in books:
            palette = palette_of(book["id"])
            length = len(book["title"])
            temp.write_text(
                PAGE.format(
                    color=palette["color"],
                    foil=palette["foil"],
                    coverInk=palette["coverInk"],
                    title=html.escape(book["title"]),
                    author=html.escape(book["author"]),
                    size=112 if length < 13 else 92 if length < 24 else 78,
                    small=36 if length < 13 else 30 if length < 24 else 25,
                    cover=f"../editions/{book['id']}.jpg",
                ),
                encoding="utf-8",
            )
            page.goto(temp.as_uri(), wait_until="networkidle")
            assert page.evaluate("document.fonts.check('20px \"Cormorant Garamond\"')"), "font did not load"
            page.screenshot(path=OUT / f"{book['id']}.jpg", type="jpeg", quality=86)
        by_id = {book["id"]: book for book in books}
        stack = "".join(
            f'<div class="book" style="left:{x}px;top:{y}px;transform:rotate({tilt}deg);color:{palette_of(i)["coverInk"]}">'
            f'<img src="../editions/{i}.jpg"><p>{html.escape(by_id[i]["title"])}</p></div>'
            for i, x, y, tilt in HOME_BOOKS
        )
        temp.write_text(HOME.format(count=len(books), books=stack), encoding="utf-8")
        page.goto(temp.as_uri(), wait_until="networkidle")
        page.screenshot(path=ROOT / "public/og-card.jpg", type="jpeg", quality=86)
        temp.unlink()
        browser.close()


if __name__ == "__main__":
    main()
