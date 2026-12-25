#!/usr/bin/env python3
"""Pre-generate modern-English paraphrases, recaps, character lists and glossaries.

Runs ONCE on your laptop, so the app itself needs no AI server and costs nothing to host.
Uses any OpenAI-compatible chat API, so you can pick a provider with a free tier
(e.g. Google Gemini's OpenAI-compatible endpoint, Groq, OpenRouter). No extra packages needed.

Setup: copy config/env.example to .env and fill it in (it is git-ignored), or export the variables yourself.
Example with Gemini; check the provider's docs for the current base URL, model names and free limits:
  export LLM_API_KEY="your-key"
  export LLM_BASE_URL="https://generativelanguage.googleapis.com/v1beta/openai"
  export LLM_MODEL="<a free-tier model name from the provider's docs>"

Run:
  python scripts/generate_explanations.py --id pride-and-prejudice
  python scripts/generate_explanations.py --id pride-and-prejudice --chapters 1-3

The script is resumable: paragraphs that already have "modern" text are skipped, so if you hit a
free-tier limit just run it again later. ALWAYS spot-check the output before publishing.
"""
import argparse
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
BOOKS_DIR = ROOT / "public" / "books"

def load_dotenv() -> None:
    """Read KEY=value lines from .env in the project root (if present) without overriding real env vars."""
    env_file = ROOT / ".env"
    if not env_file.exists():
        return
    for line in env_file.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


BATCH_SIZE = 8          # paragraphs per request
SLEEP_SECONDS = 5       # pause between requests to stay under free-tier rate limits
MAX_RETRIES = 5

PARAPHRASE_SYSTEM = (
    "You help beginners read English classic literature. For each numbered paragraph, write a faithful "
    "paraphrase in plain, modern English. Keep the same meaning, tone and order. Do not add information "
    "that is not in the paragraph, do not mention later events, and do not explain symbolism. "
    "If a line is ironic or sarcastic, say so briefly in parentheses. Keep dialogue as dialogue. "
    "Use short sentences and common words, keep every sentence's meaning, and use British spelling. "
    'Reply with ONLY a JSON array like [{"id": "p1", "modern": "..."}].'
)

CHAPTER_SYSTEM = (
    "You help beginners read English classic literature without spoilers. Using ONLY the chapter text "
    "and the earlier-character list provided, return ONLY a JSON object with these keys:\n"
    '  "recap": 2-4 plain-English sentences on what happens in this chapter and any background a '
    "first-time reader needs. Do NOT reveal anything that happens later in the book.\n"
    '  "characters": array of {"name", "note"} for every character who has appeared up to and including '
    "this chapter. One short sentence each, no future spoilers.\n"
    '  "difficulty": one of "easy", "medium" or "hard": how hard this chapter is for a first-time reader '
    "of classic literature (long sentences, archaic words and heavy descriptions make it harder)."
)

GLOSSARY_SYSTEM = (
    "You write the glossary for one chapter of a classic book. The reader is 14, or is still learning "
    "English. Reply with ONLY a JSON object that maps each hard word or phrase to its meaning.\n"
    "- Copy each word exactly as it is spelled in the chapter, in lowercase. Prefer single words.\n"
    "- List 40-70 entries, spread from the first paragraph to the last. List fewer only if the chapter is "
    "shorter than 1,500 words.\n"
    "- Choose old-fashioned words, period objects, titles, places, foreign phrases, idioms, and common words "
    "used in an unusual sense. Skip words a 14-year-old already knows.\n"
    "- Give only the meaning used in this chapter, in 2 to 10 very simple words. Never define a word with a "
    "harder word. Use British spelling. Do not mention the plot.\n"
    'Style: {"divan": "a long, low sofa.", "languidly": "in a slow, lazy way.", "crush": "here, a very '
    'crowded party.", "lionize": "treat as a celebrity.", "vices": "bad habits or immoral behaviour."}'
)


def chat(messages, retries=MAX_RETRIES) -> str:
    base = os.environ.get("LLM_BASE_URL", "").rstrip("/")
    key = os.environ.get("LLM_API_KEY")
    model = os.environ.get("LLM_MODEL")
    if not (base and key and model):
        sys.exit("Set LLM_BASE_URL, LLM_API_KEY and LLM_MODEL first (see the top of this file).")

    body = json.dumps({"model": model, "messages": messages, "temperature": 0.2}).encode()
    req = urllib.request.Request(
        f"{base}/chat/completions",
        data=body,
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {key}"},
    )
    for attempt in range(1, retries + 1):
        try:
            with urllib.request.urlopen(req, timeout=120) as resp:
                data = json.load(resp)
            return data["choices"][0]["message"]["content"]
        except urllib.error.HTTPError as e:
            wait = 30 * attempt if e.code in (429, 500, 502, 503) else 0
            if not wait or attempt == retries:
                sys.exit(f"API error {e.code}: {e.read().decode(errors='replace')[:300]}")
            print(f"  rate limited or busy ({e.code}); waiting {wait}s...", flush=True)
            time.sleep(wait)
        except urllib.error.URLError as e:
            if attempt == retries:
                sys.exit(f"Network error: {e}")
            time.sleep(10 * attempt)
    raise RuntimeError("unreachable")


def parse_json(text: str):
    text = text.strip()
    text = re.sub(r"^```(?:json)?\s*|\s*```$", "", text, flags=re.M).strip()
    return json.loads(text)


def parse_range(spec: str | None, total: int):
    if not spec:
        return list(range(1, total + 1))
    out = []
    for part in spec.split(","):
        if "-" in part:
            a, b = part.split("-")
            out.extend(range(int(a), int(b) + 1))
        else:
            out.append(int(part))
    return [n for n in out if 1 <= n <= total]


def paraphrase_chapter(chapter: dict, dry_run: bool) -> bool:
    paras = chapter["paragraphs"]
    todo = [p for p in paras if not p.get("modern") and p.get("kind") != "stage"]
    changed = False
    for i in range(0, len(todo), BATCH_SIZE):
        batch = todo[i : i + BATCH_SIZE]
        numbered = "\n\n".join(
            f'[{p["id"]}] {p["speaker"] + ": " if p.get("speaker") else ""}{p["text"]}' for p in batch
        )
        print(f"  paraphrasing {batch[0]['id']}..{batch[-1]['id']}", flush=True)
        if dry_run:
            continue
        raw = chat(
            [
                {"role": "system", "content": PARAPHRASE_SYSTEM},
                {"role": "user", "content": numbered},
            ]
        )
        try:
            results = {r["id"]: r["modern"] for r in parse_json(raw)}
        except (json.JSONDecodeError, KeyError, TypeError):
            print("  could not parse the model's reply; will retry on the next run", file=sys.stderr)
            continue
        for p in batch:
            if p["id"] in results:
                p["modern"] = results[p["id"]].strip()
                changed = True
        time.sleep(SLEEP_SECONDS)
    return changed


def chapter_extras(chapter: dict, previous_characters: list, dry_run: bool) -> bool:
    if (
        chapter.get("recap")
        and chapter.get("characters")
        and chapter.get("difficulty")
    ):
        return False
    print("  generating recap, characters", flush=True)
    if dry_run:
        return False
    text = "\n\n".join(p["text"] for p in chapter["paragraphs"])
    known = json.dumps(previous_characters, ensure_ascii=False)
    raw = chat(
        [
            {"role": "system", "content": CHAPTER_SYSTEM},
            {"role": "user", "content": f"Characters from earlier chapters: {known}\n\nCHAPTER TEXT:\n{text}"},
        ]
    )
    try:
        data = parse_json(raw)
        chapter["recap"] = data["recap"].strip()
        chapter["characters"] = data["characters"]
        difficulty = str(data.get("difficulty", "")).lower()
        if difficulty in ("easy", "medium", "hard"):
            chapter["difficulty"] = difficulty
    except (json.JSONDecodeError, KeyError, TypeError, AttributeError):
        print("  could not parse the chapter summary; will retry on the next run", file=sys.stderr)
        return False
    time.sleep(SLEEP_SECONDS)
    return True


def chapter_glossary(chapter: dict, dry_run: bool) -> bool:
    if chapter.get("glossary"):
        return False
    print("  generating glossary", flush=True)
    if dry_run:
        return False
    text = "\n\n".join(p["text"] for p in chapter["paragraphs"])
    raw = chat([{"role": "system", "content": GLOSSARY_SYSTEM}, {"role": "user", "content": text}])
    try:
        entries = {str(k).lower(): str(v).strip() for k, v in parse_json(raw).items()}
    except (json.JSONDecodeError, AttributeError):
        print("  could not parse the glossary; will retry on the next run", file=sys.stderr)
        return False
    # A word that isn't in the chapter could never be tapped
    plain = text.lower().replace("’", "'")
    chapter["glossary"] = {k: v for k, v in entries.items() if k.replace("’", "'") in plain}
    time.sleep(SLEEP_SECONDS)
    return True


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--id", required=True, help="book id, e.g. pride-and-prejudice")
    ap.add_argument("--chapters", help="e.g. 1-3 or 1,4,7 (default: all)")
    ap.add_argument("--dry-run", action="store_true", help="show what would be sent, make no API calls")
    args = ap.parse_args()
    load_dotenv()

    book_dir = BOOKS_DIR / args.id
    index = json.loads((BOOKS_DIR / "index.json").read_text(encoding="utf-8"))
    book = next((b for b in index["books"] if b["id"] == args.id), None)
    if not book:
        sys.exit(f"Book '{args.id}' not found in public/books/index.json")

    selected = parse_range(args.chapters, len(book["chapters"]))
    previous_characters: list = []

    # Walk chapters in order so each recap/character list only knows earlier chapters (no spoilers).
    for n, ref in enumerate(book["chapters"], start=1):
        path = book_dir / ref["file"]
        chapter = json.loads(path.read_text(encoding="utf-8"))
        if n in selected:
            print(f"Chapter {n}: {chapter['title']}", flush=True)
            changed = paraphrase_chapter(chapter, args.dry_run)
            changed = chapter_extras(chapter, previous_characters, args.dry_run) or changed
            changed = chapter_glossary(chapter, args.dry_run) or changed
            if changed:
                path.write_text(json.dumps(chapter, ensure_ascii=False, indent=2), encoding="utf-8")
        previous_characters = chapter.get("characters") or previous_characters

    print("Done. Spot-check a few paragraphs in public/books/ before publishing.")


if __name__ == "__main__":
    main()
