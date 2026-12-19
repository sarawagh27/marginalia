# Prompt pack: taking Classics Reader from starter to shippable

Paste **PROMPT 0** into your AI coding agent (Claude Code, or any agent that can read and edit this repo and run commands) at the start of every session. Then use the phase prompts one at a time.

---

## PROMPT 0: project context (paste first, every session)

```
You are helping me build "Classics Reader": a free, installable web app (PWA) that helps
beginners read difficult English classic literature. It must work well on phones and laptops
and be good enough that real people use it every day.

HARD CONSTRAINTS
- Everything must stay free to build, host and run. Static hosting (Cloudflare Pages / Netlify /
  Vercel / GitHub Pages). No paid APIs at runtime. AI is used only OFFLINE, once per book, by
  scripts/generate_explanations.py, and its output is committed as JSON. Do not add a runtime
  AI call unless I ask, and if I do it must be rate-limited and free-tier only.
- Only public-domain books (Project Gutenberg / Standard Ebooks).
- Keep user data on the device (localStorage). No accounts unless I ask.
- Keep the app fast, accessible (keyboard, screen reader, contrast) and mobile-first.

STACK: Vite + React 19 + TypeScript (strict) + Tailwind v4 + vite-plugin-pwa. Python 3 scripts with
no third-party dependencies.

CURRENT STATE (already built and working)
- Reader: tap-a-word meanings (per-chapter glossary first, free dictionaryapi.dev fallback), modern-English
  paraphrase per paragraph (off / on tap / always side-by-side), chapter recap, spoiler-safe "Who's who",
  difficulty badge, reading-time estimate, chapter progress bar, bookmarks, read-aloud (browser speech),
  "report a problem" link (src/config.ts FEEDBACK_URL), themes (light/sepia/dark), text size, saved position.
- Home: daily reading goal + streak (counts only ACTIVE reading time), "Continue reading", install prompt,
  AI-disclosure footer.
- Saved: words with spaced-repetition review (Leitner boxes), bookmarks, JSON backup/restore.
- Search within a book (original + modern text) with jump-to-passage.
- Data format: public/books/index.json + public/books/<id>/chapter-N.json (see src/types.ts).
- Scripts: scripts/prepare_book.py (Gutenberg -> chapter JSON), scripts/generate_explanations.py
  (free-tier LLM -> paraphrases, recap, characters, glossary, difficulty; resumable),
  scripts/check_book.py (quality report).
- Tests: tests/e2e_smoke.py (Playwright smoke test of the whole user flow).

WORKING RULES
1. Before changing anything, read README.md and the files you will touch. Keep changes small and focused.
2. After every change run: `npm run build` (includes type-check) and `npm run lint`. Fix all errors.
3. Run the e2e smoke test (see README "Testing") for any UI change and add/extend tests for new features.
4. Never reduce accessibility or break the existing features listed above.
5. Do not invent book content. Never write paraphrases by hand for a whole book; use the scripts and
   then review a sample.
6. At the end of each task, tell me in 3-5 lines what changed and what I should check on my phone.

First, read the repo and summarise in 10 lines how it works, then wait for my next instruction.
```

---

## PHASE A: Content (this decides whether people come back)

Goal: 8-10 finished books. Do this before adding more features.

### Prompt A1: one full book, end to end

```
Add the full text of "Pride and Prejudice" (Project Gutenberg id 1342) as a complete book.
1. Run scripts/prepare_book.py to create the chapters. Verify the chapter count (it should be 61) and that
   no table-of-contents or licence text leaked into the chapters. Fix --chapter-regex if needed.
2. Explain how to set LLM_API_KEY, LLM_BASE_URL and LLM_MODEL for a provider with a free tier, and run
   scripts/generate_explanations.py in batches of ~5 chapters so I can stay within free limits.
   Stop and tell me if the API returns rate-limit errors, and how long to wait.
3. After each batch run scripts/check_book.py and show me the report. Fix parse failures by re-running.
4. Show me 5 random paragraphs with their paraphrases so I can judge quality. Improve the prompts in
   scripts/generate_explanations.py if the paraphrases are weak (too literal, too long, missing irony).
Do not commit API keys. Add a .env.example and make sure .env is git-ignored.
```

### Prompt A2: add more books

```
Add these public-domain books using the same pipeline (prepare_book.py, then generate_explanations.py,
then check_book.py): "The Adventures of Sherlock Holmes" (Gutenberg 1661), "Alice's Adventures in
Wonderland" (11), "The Strange Case of Dr Jekyll and Mr Hyde" (43), "Frankenstein" (84),
"Dracula" (345), "Great Expectations" (1400), "Jane Eyre" (1260), "The Picture of Dorian Gray" (174).
For books where chapters are not headed "Chapter N" (e.g. Sherlock Holmes stories, which use roman
numerals and titles), adapt prepare_book.py with a --chapter-regex option and document the regex per
book in scripts/BOOKS.md. Add one-line blurbs written for beginners. Work one book at a time and
report the check_book.py result for each.
```

### Prompt A3: bake the dictionary into the app (no runtime dependency)

```
The app currently falls back to https://api.dictionaryapi.dev for words not in a chapter glossary.
Make it work fully offline and remove the third-party dependency:
- Add a script scripts/build_dictionary.py that builds a compact JSON dictionary (word -> short plain
  definition) from a free, openly licensed source (e.g. WordNet or Wiktionary extracts). Check and
  record the licence in the README and show attribution in the app footer.
- Load it lazily (one fetch, cached by the service worker) and use it between the chapter glossary and
  the web fallback. Keep the API fallback only as a last resort.
- Keep the download small (<1.5 MB gzipped). Report the final size.
```

### Prompt A4: Shakespeare and plays

```
Design and add support for plays. Plays are structured as acts, scenes, speaker names and lines, not
paragraphs. Extend src/types.ts and the reader so a "play" chapter renders speaker labels and stage
directions, and each speech can have a modern-English paraphrase. Update prepare_book.py and
generate_explanations.py accordingly, then add "Romeo and Juliet" (Gutenberg 1513). Keep existing
prose books working.
```

---

## PHASE B: Make the reading experience excellent

### Prompt B1: offline per book

```
Add a "Download for offline reading" button on each book card. It should precache all chapter JSON files
for that book through the service worker (use the Cache API from the page, not a bundle rebuild), show
progress, and show a "Downloaded" state with a "Remove download" option. Verify by running the built app
offline in Playwright. Handle storage errors and quota limits gracefully.
```

### Prompt B2: highlights and notes

```
Add highlighting and notes. Selecting text in the reader should offer "Highlight" (4 colours) and
"Add note". Store them locally like bookmarks, show them in the Saved page (new Highlights tab) with
"Go to passage", and include them in backup/restore. Make selection work well on touch devices without
fighting the tap-a-word feature.
```

### Prompt B3: reading comfort

```
Add: line-spacing and font-family options (a dyslexia-friendly font option such as Atkinson
Hyperlegible, bundled locally, not from a CDN), a "focus mode" that hides everything except the text,
and keyboard shortcuts on desktop (j/k or arrows for chapters, / for search, m for modern English).
Persist the choices in settings and include them in the Aa panel.
```

### Prompt B4: smarter habit loop

```
Improve retention without being annoying: a weekly summary card on the home screen (minutes read,
words learned, chapters finished), a per-book progress percentage, and a "finished chapter" moment that
suggests the next chapter and any saved words from this chapter that are due for review. Use only local
data. Add gentle copy, no guilt-tripping about missed days; allow a one-day "streak freeze" per week.
```

---

## PHASE C: Quality, trust and ship-readiness

### Prompt C1: tests and CI

```
Turn tests/e2e_smoke.py into a proper automated suite: add Vitest unit tests for src/lib (stats streaks,
spaced repetition, backup validation, sentence extraction, dictionary variants) and keep the Playwright
e2e flow. Add a GitHub Actions workflow that runs `npm ci`, `npm run build`, `npm run lint`, the unit
tests, and the e2e test on every push and pull request. Keep CI free-tier friendly.
```

### Prompt C2: accessibility and performance audit

```
Audit the app against WCAG 2.2 AA and fix what you find: colour contrast in all three themes, focus
order and visible focus rings, screen-reader labels for the tap-a-word buttons (they are role=button
spans), the word sheet dialog (focus trap, Escape to close, return focus), reduced-motion support, and
text resizing to 200%. Run Lighthouse (mobile) and get Performance, Accessibility, Best Practices and
PWA scores to 90+. Report before and after scores.
```

### Prompt C3: deploy for free

```
Deploy the app to Cloudflare Pages (or Netlify) from the GitHub repo. Give me exact click-by-click
steps for someone who has never done it, the build settings (build command npm run build, output dir
dist), and how to verify the PWA installs on Android Chrome and iPhone Safari. Then:
- set FEEDBACK_URL in src/config.ts to a GitHub "new issue" URL (use the {ref} placeholder),
- add Cloudflare Web Analytics (privacy-friendly, no cookies) and mention it in the footer,
- add a simple /about page section with credits, licences (Project Gutenberg texts, dictionary source),
  and the AI-disclosure text,
- set sensible cache headers (immutable hashed assets, short cache for book JSON).
```

### Prompt C4: first real users

```
Prepare a 1-week test with 10 beginner readers. Write: (a) a short message I can send to friends/classmates,
(b) a 6-question feedback form (Google Form text) that asks what confused them, what they'd use daily,
and what is missing, (c) a checklist of what to measure (day-2 and day-7 return, minutes read, words
saved, chapters finished) using only the local data and what I can ask people to send, and (d) how to
decide what to build next from the results. Do not add tracking that identifies individuals.
```

---

## PHASE D: Only after people use it

### Prompt D1: accounts and sync (optional)

```
Add optional sign-in with Supabase's free tier so progress, words, bookmarks and settings sync across
devices. Local-first: the app must keep working without an account and merge local and cloud data without
losing anything. Use row-level security, no secrets in the client except the public anon key, and
document the setup. Keep JSON backup/restore working.
```

### Prompt D2: "ask about this passage" (optional, free-tier only)

```
Add an optional "Ask about this passage" feature using a Cloudflare Worker that calls a free-tier LLM.
Requirements: strict per-IP and global rate limits, tiny context (just the selected paragraph, its
chapter recap and the question), no chat history stored, answers limited to the supplied text, a clear
"AI answer, may be wrong" label, graceful message when the free quota is used up, and the app must
work fully without it. Explain the free limits and what happens when they are reached.
```

---

## How to use this pack

1. Start a session, paste **PROMPT 0**.
2. Paste one phase prompt. Let the agent work. Run the app on your phone and laptop.
3. Reply with what is wrong or confusing. Repeat.
4. Do not start Phase D until real people have used Phase A to C.

Suggested order: A1, A2, C3 (deploy early!), B1, B4, C1, C2, C4, then B2/B3/A3/A4, then D if needed.
