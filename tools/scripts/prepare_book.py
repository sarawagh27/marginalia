#!/usr/bin/env python3
"""Turn a Project Gutenberg book into chapter JSON files for the reader.

Usage:
  python scripts/prepare_book.py --gutenberg-id 1342 \
      --id pride-and-prejudice --title "Pride and Prejudice" \
      --author "Jane Austen" --year 1813 \
      --blurb "A witty romance about marriage, money and first impressions."

  # or from a text file you downloaded yourself:
  python scripts/prepare_book.py --file book.txt --id ... --title ... --author ...

Chapters are detected by headings like "Chapter 1", "CHAPTER I.", "Chapter XII".
Check the output: every book formats its headings a little differently, and you can
tweak --chapter-regex if needed. Only use public-domain texts.
"""
import argparse
import json
import re
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
BOOKS_DIR = ROOT / "public" / "books"

DEFAULT_CHAPTER_RE = r"^\s*(?:chapter|Chapter|CHAPTER)\s+([IVXLCDM]+|\d+)\b.*$"
ROMAN_TOKEN_RE = re.compile(r"\b([IVXLCDM]+)\b", re.I)
ROMAN_VALID_RE = re.compile(r"^M{0,3}(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$", re.I)


def smart_title(raw: str) -> str:
    """Title-case headings while keeping Roman numerals uppercase (Chapter III, Act II)."""
    cleaned = re.sub(r"\s+", " ", raw).strip().rstrip(".]")
    words = []
    for w in cleaned.split(" "):
        m = re.match(r"^([^A-Za-z]*)([A-Za-z]+)([^A-Za-z]*)$", w)
        if m:
            pre, core, post = m.groups()
            if ROMAN_VALID_RE.match(core) and core.upper() in {
                "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X",
                "XI", "XII", "XIII", "XIV", "XV", "XVI", "XVII", "XVIII", "XIX", "XX",
                "XXI", "XXII", "XXIII", "XXIV", "XXV", "XXVI", "XXVII", "XXVIII", "XXIX", "XXX",
                "XXXI", "XXXII", "XXXIII", "XXXIV", "XXXV", "XXXVI", "XXXVII", "XXXVIII", "XXXIX", "XL",
                "XLI", "XLII", "XLIII", "XLIV", "XLV", "XLVI", "XLVII", "XLVIII", "XLIX", "L",
                "LI", "LII", "LIII", "LIV", "LV", "LVI", "LVII", "LVIII", "LIX", "LX", "LXI",
                "LXII", "LXIII", "LXIV", "LXV", "LXVI", "LXVII", "LXVIII", "LXIX", "LXX",
            }:
                words.append(f"{pre}{core.upper()}{post}")
                continue
        words.append(re.sub(r"(?<=[A-Za-z])(['’])S\b", r"\1s", w.title()))  # title() gives "Macbeth’S"
    return " ".join(words)


def fetch_gutenberg(book_id: int) -> str:
    urls = [
        f"https://www.gutenberg.org/cache/epub/{book_id}/pg{book_id}.txt",
        f"https://www.gutenberg.org/files/{book_id}/{book_id}-0.txt",
    ]
    last_err = None
    for url in urls:
        try:
            with urllib.request.urlopen(url, timeout=60) as resp:
                return resp.read().decode("utf-8-sig")
        except Exception as e:  # noqa: BLE001
            last_err = e
    raise SystemExit(f"Could not download book {book_id}: {last_err}")


def strip_gutenberg_boilerplate(text: str) -> str:
    start = re.search(r"\*\*\* ?START OF (THE|THIS) PROJECT GUTENBERG EBOOK.*?\*\*\*", text, re.S)
    end = re.search(r"\*\*\* ?END OF (THE|THIS) PROJECT GUTENBERG EBOOK", text)
    if start:
        text = text[start.end():]
    if end:
        text = text[: text.find(end.group(0))] if end.group(0) in text else text
    text = text.replace("\r\n", "\n")
    # Remove Gutenberg illustration / copyright blocks, including multi-line bracketed captions.
    text = re.sub(r"\[Illustration[^\]]*(?:\[[^\]]*\][^\]]*)?\]", "", text, flags=re.S | re.I)
    text = re.sub(r"\[Copyright[^\]]*\]", "", text, flags=re.S | re.I)
    return text.strip()


def split_chapters(text: str, chapter_re: str, is_play: bool = False):
    pattern = re.compile(chapter_re, re.M)
    matches = list(pattern.finditer(text))
    if not matches:
        raise SystemExit("No chapter headings found. Try --chapter-regex.")
    act_matches = list(re.finditer(r"^\s*ACT\s+([IVXLCDM]+)\b.*$", text, re.M)) if is_play else []
    chapters = []
    for i, m in enumerate(matches):
        body_start = m.end()
        body_end = matches[i + 1].start() if i + 1 < len(matches) else len(text)
        title = smart_title(m.group(0))
        body = text[body_start:body_end].strip()
        # Skip table-of-contents entries (headings with almost no text after them).
        if len(body) < 200:
            continue
        if is_play and act_matches and re.match(r"^Scene\b", title, re.I):
            prior_acts = [a for a in act_matches if a.start() < m.start()]
            if prior_acts:
                act_label = f"Act {prior_acts[-1].group(1).upper()}"
                if not title.lower().startswith("act "):
                    title = f"{act_label} · {title}"
        chapters.append((title, body))
    return chapters


def is_noise_paragraph(text: str) -> bool:
    t = text.strip()
    if not t:
        return True
    if re.match(r"^\[(?:Illustration|Copyright)\b", t, re.I):
        return True
    if re.match(r"^\*+(\s+\*+)*$", t):
        return True
    return False


def to_paragraphs(body: str):
    raw = re.split(r"\n\s*\n", body)
    paras = []
    for chunk in raw:
        text = re.sub(r"\s*\n\s*", " ", chunk).strip()
        text = text.replace("_", "")  # Gutenberg italics markers
        if not is_noise_paragraph(text):
            paras.append({"text": text})
    return paras


STAGE_RE = re.compile(r"^(?:\[.*\]|Enter\b.*|Re-enter\b.*|Exeunt\b.*|Exit\b.*|Aside\b.*|Alarum\b.*|Flourish\b.*|Dies\b.*)$", re.I)
SPEAKER_LINE_RE = re.compile(r"^([1-9]?\s*[A-Z][A-Z\s'\-]{1,28})\.\s*(.*)$")
# A name alone on its line, including joint speakers: "HORATIO and MARCELLUS.", "Both."
SPEAKER_ONLY_RE = re.compile(r"^(?:(?:[1-9]\s+)?[A-Z](?:[A-Z\s'’,\-]| and ){1,45}\.?|(?:Both|All)\.)$")


def to_play_blocks(body: str):
    """Parse Project Gutenberg play text (speaker lines + stage directions) into structured blocks."""
    raw = re.split(r"\n\s*\n", body)
    blocks = []
    for chunk in raw:
        lines = [ln.strip().replace("_", "") for ln in chunk.splitlines() if ln.strip()]
        if not lines:
            continue
        # Strip leading ACT heading if it leaked into the first scene chunk
        if re.match(r"^ACT\s+[IVXLCDM]+\.?$", lines[0], re.I):
            lines = lines[1:]
            if not lines:
                continue
        joined = " ".join(lines)
        if is_noise_paragraph(joined):
            continue
        if STAGE_RE.match(joined):
            blocks.append({"text": joined.strip("[]"), "kind": "stage"})
            continue
        # Handle standalone speaker on one line followed by speech
        if len(lines) >= 2 and SPEAKER_ONLY_RE.match(lines[0]):
            speaker = smart_title(lines[0].rstrip(".")).replace(" And ", " and ")
            blocks.append({"speaker": speaker, "text": "\n".join(lines[1:]), "kind": "speech"})
            continue
        m = SPEAKER_LINE_RE.match(lines[0])
        if m:
            speaker = smart_title(m.group(1))
            rest_first = m.group(2).strip()
            speech_lines = ([rest_first] if rest_first else []) + lines[1:]
            speech_text = "\n".join(speech_lines).strip()
            if speech_text:
                blocks.append({"speaker": speaker, "text": speech_text, "kind": "speech"})
            continue
        blocks.append({"text": "\n".join(lines), "kind": "stage" if joined.startswith("[") else "speech"})
    return blocks


def extract_pdf_text(pdf_path: Path) -> str:
    try:
        from pypdf import PdfReader  # type: ignore

        reader = PdfReader(str(pdf_path))
        return "\n\n".join((page.extract_text() or "") for page in reader.pages)
    except ImportError:
        pass
    try:
        import fitz  # type: ignore

        doc = fitz.open(str(pdf_path))
        return "\n\n".join(page.get_text("text") for page in doc)
    except ImportError:
        raise SystemExit("Install pypdf (`pip install pypdf`) or PyMuPDF (`pip install pymupdf`) to import PDFs from CLI, or use 'Import PDF / text' directly in the web app.")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    src = ap.add_mutually_exclusive_group(required=True)
    src.add_argument("--gutenberg-id", type=int)
    src.add_argument("--file", type=Path)
    src.add_argument("--pdf", type=Path)
    ap.add_argument("--id", required=True, help="slug, e.g. pride-and-prejudice")
    ap.add_argument("--title", required=True)
    ap.add_argument("--author", required=True)
    ap.add_argument("--year", type=int, default=0)
    ap.add_argument("--blurb", default="")
    ap.add_argument("--genre", default="Classic")
    ap.add_argument("--cover", default="oxblood", choices=["oxblood", "forest", "navy", "slate", "ochre"])
    ap.add_argument("--format", default="prose", choices=["prose", "play"])
    ap.add_argument("--chapter-regex", default=DEFAULT_CHAPTER_RE)
    args = ap.parse_args()

    if args.gutenberg_id:
        text = fetch_gutenberg(args.gutenberg_id)
    elif args.pdf:
        text = extract_pdf_text(args.pdf)
    else:
        text = args.file.read_text(encoding="utf-8-sig")
    text = strip_gutenberg_boilerplate(text)
    chapters = split_chapters(text, args.chapter_regex, is_play=(args.format == "play"))

    out_dir = BOOKS_DIR / args.id
    out_dir.mkdir(parents=True, exist_ok=True)

    refs = []
    total_words = 0
    for n, (title, body) in enumerate(chapters, start=1):
        blocks = to_play_blocks(body) if args.format == "play" else to_paragraphs(body)
        paras = []
        for i, b in enumerate(blocks, start=1):
            item = {"id": f"p{i}", "text": b["text"]}
            if "speaker" in b:
                item["speaker"] = b["speaker"]
            if "kind" in b:
                item["kind"] = b["kind"]
            paras.append(item)
            total_words += len(b["text"].split())
        data = {
            "title": title,
            **({"format": "play"} if args.format == "play" else {}),
            "paragraphs": paras,
        }
        fname = f"chapter-{n}.json"
        (out_dir / fname).write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
        refs.append({"title": title, "file": fname})

    index_path = BOOKS_DIR / "index.json"
    index = json.loads(index_path.read_text(encoding="utf-8")) if index_path.exists() else {"books": []}
    index["books"] = [b for b in index["books"] if b["id"] != args.id]
    index["books"].append(
        {
            "id": args.id,
            "title": args.title,
            "author": args.author,
            "year": args.year,
            "genre": args.genre,
            "cover": args.cover,
            "format": args.format,
            "wordCount": total_words,
            "guidedChapters": 0,
            "blurb": args.blurb,
            "chapters": refs,
        }
    )
    index_path.write_text(json.dumps(index, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Wrote {len(refs)} chapters ({total_words:,} words) to {out_dir}")
    print("Next: python scripts/generate_explanations.py --id", args.id)


if __name__ == "__main__":
    main()
