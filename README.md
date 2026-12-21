<p align="center">
  <img src="public/og-card.png" alt="Marginalia — Classic literature, with quiet help in the margins" width="840" />
</p>

<h1 align="center">Marginalia</h1>

<p align="center">
  <em>Classic literature, with quiet help in the margins.</em><br/>
  Instant offline definitions, plain-English margin notes, studio neural narration, and optional cross-device sync.
</p>

<p align="center">
  <strong><a href="https://read-marginalia.vercel.app">Open Marginalia</a></strong>
  &nbsp;·&nbsp;
  <a href="https://read-marginalia.vercel.app/about">Overview</a>
  &nbsp;·&nbsp;
  <a href="#reading-experience">Reading Experience</a>
  &nbsp;·&nbsp;
  <a href="#included-library">Library</a>
  &nbsp;·&nbsp;
  <a href="#architecture">Architecture</a>
  &nbsp;·&nbsp;
  <a href="#run-locally">Run Locally</a>
</p>

---

Marginalia is a local-first reading room for timeless public-domain literature. Open any book immediately with zero sign-up required—or sign in to sync your shelf, highlights, flashcards, and imported books across devices.

## Reading Experience

- **Calibrated Reading Studio** — Four paper and night rooms (**Paper**, **Sepia**, **Dark**, **Midnight**), self-hosted **Newsreader**, **Instrument Sans**, and **Atkinson Hyperlegible** typefaces, adjustable measure (`60ch–72ch`), drop caps, reading ruler, Focus Mode, and keyboard navigation (`j`/`k`, `t`, `m`, `/`, `Esc`).
- **Layered Margin Help** — Tap any word for instant meanings drawn from per-chapter literary glossaries, the bundled **Princeton WordNet 3.1** offline lexicon (`42,120` headwords), and live dictionary lookup when online.
- **Plain-English Notes & Chapter Guides** — Toggle paragraph paraphrases off, on tap, or side-by-side in the margin alongside *"Before you read"* recaps and spoiler-safe character lists.
- **Studio Neural Read Aloud** — Client-side `kokoro-js` WebAssembly neural narration running in a dedicated Web Worker (with browser speech fallback), pace control, and active paragraph tracking.
- **Study, Collect & Import** — Highlight passages in four ink tints, save words in context for Leitner spaced-repetition flashcards, export PNG quote cards, search across an entire book, and import your own `.pdf` or `.txt` editions client-side.
- **Offline PWA & Optional Cloud Sync** — Installable Progressive Web App with offline book caching and JSON backup/restore; optional **Firebase Auth** (Google & Email) and **Cloud Firestore** keep progress, notes, vocabulary, and imported books in step across devices.

---

## Included Library

Ten curated public-domain classics (~751,000 words total), plus client-side `.pdf` and `.txt` import for personal reading:

| # | Title | Author | Year | Genre | Length | Guided Chapters |
| ---: | --- | --- | ---: | --- | --- | --- |
| 1 | Pride and Prejudice | Jane Austen | 1813 | Romance & Satire | 61 chapters (~121,581 words) | Ch. 1–5 |
| 2 | White Nights | Fyodor Dostoevsky *(trans. Constance Garnett)* | 1848 | Russian Classic | 5 chapters (~20,205 words) | All 5 chapters |
| 3 | Crime and Punishment | Fyodor Dostoevsky *(trans. Constance Garnett)* | 1866 | Psychological Thriller | 40 chapters (~202,622 words) | Ch. 1 |
| 4 | The Picture of Dorian Gray | Oscar Wilde | 1890 | Philosophical Gothic | 21 chapters (~78,886 words) | Preface + Ch. 1 |
| 5 | Frankenstein | Mary Shelley | 1818 | Gothic Sci-Fi | 28 chapters (~74,919 words) | Letters 1–4 |
| 6 | Alice's Adventures in Wonderland | Lewis Carroll | 1865 | Fantasy | 12 chapters (~26,357 words) | Ch. 1 |
| 7 | The Adventures of Sherlock Holmes | Arthur Conan Doyle | 1892 | Detective Fiction | 12 stories (~104,350 words) | — |
| 8 | Romeo and Juliet | William Shakespeare | 1597 | Tragedy · Play | 25 scenes (~24,500 words) | Prologue |
| 9 | The Great Gatsby | F. Scott Fitzgerald | 1925 | American Classic | 9 chapters (~48,143 words) | — |
| 10 | The Awakening | Kate Chopin | 1899 | American Classic | 39 chapters (~49,661 words) | — |

---

## Architecture

| Layer | Implementation |
| --- | --- |
| **Interface & Graphics** | React 19, TypeScript, Vite 8, Tailwind CSS v4, custom WebGL / GLSL ambient paper shader (`src/shaders/`) |
| **Systems Search & Tooling** | Rust → WebAssembly BM25 + Porter stemmer (`tools/wasm-search/`), Go concurrent corpus CLI (`tools/bookindex/`), Python pipeline (`tools/scripts/`) |
| **Offline, Audio & Backend** | `vite-plugin-pwa` (Workbox), `kokoro-js` Web Worker TTS, `pdfjs-dist`, Firebase Auth + Firestore, Neon PostgreSQL + Vercel Serverless API (`api/`, `db/`) |
| **Quality & Testing** | `oxlint`, Vitest (`jsdom`), Playwright end-to-end smoke suite (`tests/`) |

```text
├── api/                   # Vercel Serverless API routes (/api/passages)
├── db/                    # PostgreSQL migrations & parameterized queries
├── docs/                  # Editorial brand guide (BRAND.md) & design tokens (tokens.json)
├── public/
│   ├── books/             # Curated catalog (index.json + per-chapter JSONs)
│   ├── brand/             # Light, dark, and monochrome SVG marks
│   ├── covers/            # Edition cover artwork
│   ├── dictionary.json    # Bundled WordNet 3.1 offline lexicon (42,120 headwords)
│   └── wasm/              # Compiled Rust WebAssembly search engine
├── src/
│   ├── components/        # Organized by domain: audio, intro, library, modals, reader, ui, views
│   ├── lib/               # Organized by domain: app, audio, books, language, sync
│   └── shaders/           # GLSL fragment shader for reading room illumination
├── tests/                 # Playwright E2E smoke suite (e2e_smoke.py)
└── tools/
    ├── bookindex/         # Go concurrent corpus validator & indexer
    ├── wasm-search/       # Rust WASM crate (BM25 + Porter stemmer)
    └── scripts/           # Python ingestion & glossary generation scripts
```

---

## Run Locally

```bash
npm install
npm run dev        # Start local dev server at http://localhost:5173
npm run lint       # Run oxlint across the codebase
npm test           # Run Vitest unit suite
npm run build      # TypeScript check + production PWA build

# Optional Rust WASM & Go tooling checks
cd tools/wasm-search && cargo test
cd tools/bookindex && go test ./... && go run . check -dir ../../public/books
```

### End-to-End Smoke Suite

```bash
pip install playwright && playwright install chromium
npm run build
npx vite preview --port 4173 --strictPort
python tests/e2e_smoke.py
```

### Adding Public-Domain Books (Optional)

```bash
python tools/scripts/prepare_book.py --gutenberg-id 1342 --id pride-and-prejudice \
  --title "Pride and Prejudice" --author "Jane Austen" --year 1813

python tools/scripts/generate_explanations.py --id pride-and-prejudice --chapters 1-5
python tools/scripts/check_book.py --id pride-and-prejudice
```

---

## Brand & Licences

- **Brand & Design Tokens**: [BRAND.md](docs/BRAND.md), [tokens.json](docs/tokens.json), and vector marks in [`public/brand/`](public/brand/).
- **WordNet 3.1**: Princeton WordNet is copyright 2006 by Princeton University and licensed for free use, modification, and distribution without fee, provided attribution is kept.
- **Texts**: All bundled books are public-domain editions sourced via Project Gutenberg.
