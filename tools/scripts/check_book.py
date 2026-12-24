#!/usr/bin/env python3
"""Quality report for a book's JSON files. Run it before publishing a book.

  python scripts/check_book.py --id pride-and-prejudice

It checks every chapter for:
  - paragraphs missing a modern-English paraphrase
  - paraphrases that look wrong (empty, suspiciously short or long compared to the original)
  - missing recap, characters, glossary or difficulty
  - recaps that mention words suggesting later-plot spoilers (a rough, manual-review hint only)
  - duplicate paragraph ids

Exit code is 1 if any hard problem is found, so you can use it in CI.
"""
import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
BOOKS_DIR = ROOT / "public" / "books"

SPOILER_HINTS = ("later", "eventually", "in the end", "finally dies", "will die", "will marry", "ends up")


def check_chapter(n: int, chapter: dict):
    problems, warnings = [], []
    paras = chapter.get("paragraphs", [])
    if not paras:
        problems.append("no paragraphs")

    seen = set()
    missing = 0
    for p in paras:
        pid = p.get("id")
        if pid in seen:
            problems.append(f"duplicate paragraph id {pid}")
        seen.add(pid)
        if p.get("kind") == "stage":
            continue

        modern = (p.get("modern") or "").strip()
        text = p.get("text", "")
        if not modern:
            missing += 1
            continue
        ratio = len(modern) / max(1, len(text))
        # Very short originals (e.g. "Bingley.") are allowed to match exactly.
        if len(text) > 60 and ratio < 0.3:
            warnings.append(f"{pid}: paraphrase much shorter than the original ({ratio:.0%}); check it kept the meaning")
        if len(text) > 60 and ratio > 3.0:
            warnings.append(f"{pid}: paraphrase much longer than the original ({ratio:.0%}); it may add information")
    if missing:
        problems.append(f"{missing}/{len(paras)} paragraphs have no modern-English paraphrase")

    if not chapter.get("recap"):
        problems.append("missing recap")
    else:
        low = chapter["recap"].lower()
        for hint in SPOILER_HINTS:
            if hint in low:
                warnings.append(f"recap contains \"{hint}\": check it does not spoil later chapters")
    if not chapter.get("characters"):
        warnings.append("missing characters list")
    if not chapter.get("glossary"):
        warnings.append("missing glossary")
    elif len(chapter["glossary"]) < 5 and len(paras) > 20:
        warnings.append(f"glossary has only {len(chapter['glossary'])} words for a long chapter")
    if chapter.get("difficulty") not in ("easy", "medium", "hard"):
        warnings.append("missing difficulty (easy / medium / hard)")
    return problems, warnings


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--id", required=True)
    args = ap.parse_args()

    index = json.loads((BOOKS_DIR / "index.json").read_text(encoding="utf-8"))
    book = next((b for b in index["books"] if b["id"] == args.id), None)
    if not book:
        sys.exit(f"Book '{args.id}' not found in public/books/index.json")

    hard = 0
    for n, ref in enumerate(book["chapters"], start=1):
        path = BOOKS_DIR / args.id / ref["file"]
        if not path.exists():
            print(f"Chapter {n}: FILE MISSING ({ref['file']})")
            hard += 1
            continue
        chapter = json.loads(path.read_text(encoding="utf-8"))
        problems, warnings = check_chapter(n, chapter)
        status = "OK" if not problems and not warnings else ("PROBLEMS" if problems else "warnings")
        print(f"Chapter {n} ({chapter.get('title', '?')}): {status}")
        for p in problems:
            print(f"   [problem] {p}")
        for w in warnings:
            print(f"   [check]   {w}")
        hard += len(problems)

    print()
    print("Result:", "needs work" if hard else "no hard problems (still spot-check by reading!)")
    sys.exit(1 if hard else 0)


if __name__ == "__main__":
    main()
