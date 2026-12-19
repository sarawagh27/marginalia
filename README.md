# Marginalia

A free, installable web app (PWA) for reading classic literature with margin glossaries, plain-English help, and studio audio built in. Works offline on phones and laptops.

**Features**
- Clean reader: text size, light / sepia / dark themes, saved reading position, chapter progress bar, reading-time estimate, difficulty badge
- Tap any word for its meaning (in-context glossary first, offline WordNet dictionary next, free dictionary API as last resort)
- Modern-English paraphrase for each paragraph (off / on tap / always side by side)
- "What's going on?" recap and a spoiler-safe "Who's who" per chapter
- Save words (with the sentence they appeared in) and review them with spaced repetition
- Bookmarks, and search inside a book (original and modern text)
- Daily reading goal and streak (counts only active reading time), "Continue reading"
- Backup and restore of all your data as a JSON file
- "Report a problem" link on paraphrases (set `FEEDBACK_URL` in `src/config.ts`)
- Installable and works offline once chapters have been opened

Everything is static files, so hosting and running it costs nothing.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # type-check + production build in dist/
npm run lint
```

## Add a book (public-domain only)

1. Download and split a Project Gutenberg book into chapters:

   ```bash
   python scripts/prepare_book.py --gutenberg-id 1342 --id pride-and-prejudice \
     --title "Pride and Prejudice" --author "Jane Austen" --year 1813 \
     --blurb "A witty romance about marriage, money and first impressions."
   ```

   Check the output in `public/books/<id>/`. If chapter headings are formatted differently, use `--chapter-regex`.

2. Generate paraphrases, recaps, characters, glossary and difficulty using a free-tier LLM API
   (one-time, on your laptop). Copy `.env.example` to `.env` and fill in the three values from your provider:

   ```bash
   python scripts/generate_explanations.py --id pride-and-prejudice --chapters 1-5
   ```

   The script is resumable, so if you hit a free-tier limit, run it again later.

3. Check quality, then read a sample yourself. AI paraphrases can contain mistakes:

   ```bash
   python scripts/check_book.py --id pride-and-prejudice
   ```

The bundled sample is an excerpt of *Pride and Prejudice*, Chapter 1 (public domain), with hand-written paraphrases.

## Testing

```bash
pip install playwright && playwright install chromium
npm run build && npx vite preview --port 4173 &
python tests/e2e_smoke.py
```

The smoke test walks the whole flow on a phone-sized screen: open a book, look up and save a word, show modern
English, bookmark, search and jump, review a word, download a backup, change theme and goal, and checks for
console errors and sideways scrolling. A desktop screenshot is saved to `tests/out/`.

## Deploy for free

- **Cloudflare Pages / Netlify / Vercel:** connect the repo, build command `npm run build`, output directory `dist`.
- **GitHub Pages:** the config already uses a relative base (`./`), so uploading the contents of `dist/` works.

## Project layout

```
public/books/        book data (index.json + one JSON file per chapter)
scripts/             prepare_book.py, generate_explanations.py, check_book.py, build_dictionary.py
tests/               end-to-end smoke test
src/components/      Reader, ParagraphBlock, WordSheet, Library, MyStuffView, SearchView, SettingsPanel
src/lib/             storage, dictionary, vocab (spaced repetition), bookmarks, stats, backup, install prompt
NEXT_STEPS_PROMPT.md prompts for continuing the build (content, polish, deploy, optional features)
```

## Offline dictionary & licences

- `python scripts/build_dictionary.py` builds `public/dictionary.json` (~76,500 words, ~1.41 MB gzipped) from [Princeton WordNet 3.1](https://wordnet.princeton.edu/) (via `wordnet-db`).
- **WordNet License:** Princeton WordNet is copyright 2006 by Princeton University and licensed for free use, modification, and distribution for any purpose without fee, provided attribution is kept.

## What's next

See `NEXT_STEPS_PROMPT.md`. The most valuable next steps are more finished books, deploying early,
and putting it in front of 10 real beginner readers.
