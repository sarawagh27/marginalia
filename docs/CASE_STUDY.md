# Case study: Marginalia

**A free reading room for classic literature, with help beside the line instead of in another tab.**

[Live site](https://read-marginalia.vercel.app) · [Source](https://github.com/sarawagh27/marginalia)

## The problem

Old books are hard to read for small reasons: a word nobody uses any more, a character from forty pages ago, a sentence that needs a second look. Each one sends you to a search engine, where you lose your place and may meet a spoiler.

I wanted the answer to sit beside the line, with no account and nothing to install.

## What I built

Twenty unabridged books, 602 chapters in all. Tap a word for its meaning. Open a plain-English version under a paragraph of a guided chapter. See who a character is without learning what happens to them. It also searches whole books, reads aloud, works offline and opens your own EPUB and PDF files.

React and TypeScript run the interface. Reading, search and narration all happen in the browser. The two online parts, sync and short links, are optional.

## Four decisions

### A 3D bookshelf without WebGL

The shelf had to feel like real hardcovers and stay smooth on a phone. WebGL would have meant a 3D library, and book titles drawn as pictures. Instead, each book is a CSS 3D box in one shared perspective, moved by transforms only. A phone draws about 7 of the 20 books at a time.

**The cost:** no realistic lighting. Shading has to be painted on.

### Download nothing until it is needed

Firebase is about 212 KB compressed, and most readers never sign in, so only people who do download it. On a simulated phone with slow internet, that and similar changes gave:

| Page | Before | After |
| --- | --- | --- |
| Main page | 6.0 s | 2.6 s |
| Link to a book | 5.1 s | 2.9 s |

### Search with no server

Whole-book search is about 200 lines of TypeScript, using BM25 ranking and word stemming. It is free to run, works offline, and never sends anyone's searches anywhere.

**The cost:** the browser has to load the book's text before it can search it.

### Dropping Spotify after building it

I wanted readers to play their own music, so I built a version with Spotify's player and tested it. Without a Spotify sign-in it played only previews, and so did my own browser, which blocks third-party cookies. Spotify's script also needed `unsafe-eval`, which would have weakened the site's security rules.

I replaced it with three public-domain piano recordings. They play in full for everyone, work offline after the first play, and use the volume control and sleep timer that were already there.

**The cost:** three pieces, not a reader's own library.

## How I know it works

Every push runs unit tests that open all 602 chapters, a browser test of the full reading flow, accessibility checks on the main screens in four themes and two screen sizes, and tests of the database rules.

## What I would do next

- Finish the plain-English guides. Some books only have their opening chapters guided.
- Watch new readers use it, following the [test plan](USER_TESTING.md), and fix what trips them up.
