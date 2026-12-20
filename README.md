<p align="center">
  <img src="public/og-card.png" alt="Marginalia — Classic literature, with quiet help in the margins" width="840" />
</p>

<h1 align="center">Marginalia</h1>

<p align="center">
  Read classic literature with margin glossaries, plain-English notes, neural studio narration, and cross-device cloud sync.<br/>
  <strong><a href="https://marginalia-nine-xi.vercel.app">Open Marginalia</a></strong> · <a href="#screenshots">Screenshots</a> · <a href="#included-library">Library</a> · <a href="#run-locally">Run locally</a>
</p>

---

## Screenshots

| Desktop Reading Room (Margin Notes) | Reading Studio & Presets |
| :---: | :---: |
| <img src="docs/screenshots/desktop.png" alt="Desktop side-by-side modern English reader" width="460" /> | <img src="docs/screenshots/settings.png" alt="Non-blocking Reading Studio popover" width="460" /> |

| Mobile Library (Paper) | Mobile Reader (Dark) | Cloud Account (Midnight) |
| :---: | :---: | :---: |
| <img src="docs/screenshots/home.png" alt="Mobile library shelf" width="240" /> | <img src="docs/screenshots/reader-dark.png" alt="Mobile reader in dark theme" width="240" /> | <img src="docs/screenshots/auth-midnight.png" alt="Cloud sync account dialog in midnight theme" width="340" /> |

---

## Features

- **Editorial Reading Room**: Four calibrated rooms (**Paper**, **Sepia**, **Dark**, **Midnight**), `Newsreader` serif / `Instrument Sans` / `Atkinson Hyperlegible` typefaces, narrow–wide measure controls, drop caps, reading ruler, and Focus Mode.
- **Tap-a-Word & Margin Help**: Instant meanings layered from per-chapter glossaries, the bundled **Princeton WordNet 3.1** offline dictionary (`~76,500` words), and live dictionary lookup when online.
- **Plain-English Notes & Chapter Guides**: Toggle paragraph translations off, on tap, or side-by-side in the margin, paired with *"Before you read"* recaps and spoiler-safe character lists.
- **Studio Neural Read Aloud**: Offline `kokoro-js` WebAssembly neural speech inside a dedicated Web Worker plus browser speech fallback, with pace control and paragraph tracking.
- **Vocabulary Flashcards, Highlights & PDF Import**: Save words in context for Leitner spaced-repetition review, highlight passages in four ink tints, export PNG quote cards, and import `.pdf` or `.txt` books client-side.
- **Offline PWA & Cloud Sync**: Works offline once cached; optional **Firebase Auth** (Google & Email) and **Cloud Firestore** sync progress, vocabulary, notes, and imported books across devices.

---

## Included Library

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

## Run Locally

```bash
npm install
npm run dev        # http://localhost:5173
npm run lint       # oxlint
npm test           # Vitest unit suite
npm run build      # TypeScript check + production PWA build
```

### End-to-End Smoke Suite

```bash
pip install playwright && playwright install chromium
npm run build && npx vite preview --port 4173 &
python tests/e2e_smoke.py
```

### Adding Public-Domain Books (Optional)

```bash
python scripts/prepare_book.py --gutenberg-id 1342 --id pride-and-prejudice \
  --title "Pride and Prejudice" --author "Jane Austen" --year 1813

python scripts/generate_explanations.py --id pride-and-prejudice --chapters 1-5
python scripts/check_book.py --id pride-and-prejudice
```

---

## Brand & Licences

- **Design Tokens & Brand Assets**: [tokens.json](tokens.json), [BRAND.md](BRAND.md), and SVG marks in [`public/brand/`](public/brand/).
- **WordNet 3.1**: Princeton WordNet is copyright 2006 by Princeton University and licensed for free use, modification, and distribution without fee, provided attribution is kept.
- **Texts**: All bundled books are public-domain editions sourced via Project Gutenberg.
