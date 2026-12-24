#!/usr/bin/env python3
"""Build a compact offline English dictionary (public/dictionary.json) from Princeton WordNet.

Source: Princeton WordNet 3.1 (via the wordnet-db package on npm).
License: WordNet License (Princeton University) - free to use, copy, modify and
distribute for any purpose without fee, provided attribution is kept.

Usage:
  python scripts/build_dictionary.py
  python scripts/build_dictionary.py --file path/to/wordnet-db.tgz
"""
import argparse
import gzip
import json
import re
import tarfile
import tempfile
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
OUT_PATH = ROOT / "public" / "dictionary.json"
DEFAULT_URL = "https://registry.npmjs.org/wordnet-db/-/wordnet-db-3.1.14.tgz"
POS_LIST = ("noun", "verb", "adj", "adv")
POS_TAG = {"noun": "n", "verb": "v", "adj": "adj", "adv": "adv"}
WORD_RE = re.compile(r"^[a-z]{2,20}$")
MAX_GZIP_BYTES = 1_500_000
TAXONOMY_RE = re.compile(
    r"^(?:any of various |a |the |an )?(?:genus|family|subfamily|order|suborder|class|phylum|division|subgenus|superfamily|tribe)\b",
    re.I,
)


def clean_gloss(raw: str, max_len: int = 160) -> str:
    # Strip WordNet usage examples like '; "a tall building"'
    gloss = re.sub(r';\s*"[^"]*"', "", raw)
    gloss = re.sub(r'"[^"]*"', "", gloss)
    gloss = gloss.split(";")[0]
    gloss = re.sub(r"\s+", " ", gloss).strip(" ;")
    if len(gloss) > max_len:
        cut = gloss[:max_len].rsplit(" ", 1)[0].rstrip(" ,;:")
        gloss = cut + "…"
    return gloss


def load_data_glosses(tf: tarfile.TarFile, pos: str) -> dict[str, str]:
    member = next((m for m in tf.getmembers() if m.name.endswith(f"/dict/data.{pos}")), None)
    if not member:
        raise SystemExit(f"Missing dict/data.{pos} in archive")
    glosses: dict[str, str] = {}
    f = tf.extractfile(member)
    assert f is not None
    for raw_line in f:
        line = raw_line.decode("utf-8", errors="replace")
        if line.startswith(" ") or "|" not in line:
            continue
        meta, _, raw_gloss = line.partition("|")
        offset = meta.split(None, 1)[0]
        gloss = clean_gloss(raw_gloss)
        if gloss:
            glosses[offset] = gloss
    return glosses


def extract_dictionary(tgz_path: Path) -> dict[str, str]:
    # Store candidate (tagsense_cnt, pos, formatted_entry) so we pick the strongest POS and keep multiple senses
    best: dict[str, tuple[int, str]] = {}
    with tarfile.open(tgz_path, "r:gz") as tf:
        for pos in POS_LIST:
            glosses = load_data_glosses(tf, pos)
            member = next((m for m in tf.getmembers() if m.name.endswith(f"/dict/index.{pos}")), None)
            if not member:
                raise SystemExit(f"Missing dict/index.{pos} in archive")
            f = tf.extractfile(member)
            assert f is not None
            for raw_line in f:
                line = raw_line.decode("utf-8", errors="replace")
                if line.startswith(" "):
                    continue
                parts = line.split()
                if len(parts) < 6:
                    continue
                lemma = parts[0]
                if "_" in lemma or not WORD_RE.match(lemma):
                    continue
                sense_cnt = int(parts[2])
                p_cnt = int(parts[3])
                tagsense_cnt = int(parts[4 + p_cnt + 1])
                offset_idx = 4 + p_cnt + 2
                offsets = parts[offset_idx : offset_idx + sense_cnt]
                if not offsets:
                    continue

                # Skip obscure untagged biological/taxonomy entries to save space for richer definitions
                first_gloss = glosses.get(offsets[0])
                if not first_gloss:
                    continue
                if tagsense_cnt == 0 and TAXONOMY_RE.match(first_gloss):
                    continue

                senses: list[str] = []
                for off in offsets[:3]:
                    g = glosses.get(off)
                    if g and g not in senses:
                        senses.append(g)
                    if len(senses) >= 2 and sum(len(s) for s in senses) > 130:
                        break
                if not senses:
                    continue

                joined = " • ".join(senses[:3]) if sum(len(s) for s in senses[:3]) <= 185 else " • ".join(senses[:2])
                entry = f"{POS_TAG[pos]}|{joined}"

                prev = best.get(lemma)
                score = tagsense_cnt * 10 + sense_cnt
                if prev is None or score > prev[0]:
                    best[lemma] = (score, entry)

    # Sort by frequency/score if needed for budget, but return alphabetically sorted dict
    return best


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--file", type=Path, help="Local path to wordnet-db .tgz archive")
    ap.add_argument("--url", default=DEFAULT_URL, help="URL to download wordnet-db .tgz archive")
    args = ap.parse_args()

    if args.file:
        scored = extract_dictionary(args.file)
    else:
        with tempfile.TemporaryDirectory() as tmp:
            tgz_path = Path(tmp) / "wordnet-db.tgz"
            print(f"Downloading {args.url} ...")
            urllib.request.urlretrieve(args.url, tgz_path)
            scored = extract_dictionary(tgz_path)

    # Keep all words first; if over MAX_GZIP_BYTES, keep tagged/polysemous words + top scored words within budget
    entries = {k: v[1] for k, v in sorted(scored.items())}
    payload = json.dumps(entries, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    gz_size = len(gzip.compress(payload, compresslevel=9))
    if gz_size >= MAX_GZIP_BYTES:
        print(f"Initial gzip size {gz_size:,} exceeds {MAX_GZIP_BYTES:,}, prioritizing core & literary words...")
        # Keep every word with tagsense_cnt >= 1 or >= 2 senses, plus highest-scoring remaining words
        ranked = sorted(scored.items(), key=lambda kv: (-kv[1][0], len(kv[0]), kv[0]))
        kept = dict(ranked[:52000])
        entries = {k: v[1] for k, v in sorted(kept.items())}
        payload = json.dumps(entries, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        gz_size = len(gzip.compress(payload, compresslevel=9))
        while gz_size >= MAX_GZIP_BYTES and len(kept) > 20000:
            cut = int(len(kept) * 0.9)
            kept = dict(ranked[:cut])
            entries = {k: v[1] for k, v in sorted(kept.items())}
            payload = json.dumps(entries, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
            gz_size = len(gzip.compress(payload, compresslevel=9))

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_bytes(payload)

    print(f"Wrote {len(entries):,} words to {OUT_PATH}")
    print(f"Raw size: {len(payload) / 1024:.1f} KB ({len(payload):,} bytes)")
    print(f"Gzipped size: {gz_size / 1024:.1f} KB ({gz_size / (1024 * 1024):.2f} MB)")
    if gz_size >= MAX_GZIP_BYTES:
        raise SystemExit(f"Dictionary exceeds {MAX_GZIP_BYTES} bytes gzipped!")


if __name__ == "__main__":
    main()
