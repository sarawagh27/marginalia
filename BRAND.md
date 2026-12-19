# Marginalia Brand & Design Guide

Marginalia is built to feel like a quiet, well-set edition rather than a SaaS dashboard.

## 1. Brand Marks & Social Assets
- **Light app mark**: `public/brand/marginalia-mark-light.svg` (`#f8f5ef` paper plaque, `#1b1412` ink book/nib, `#8a3b2a` terracotta collar)
- **Dark app mark**: `public/brand/marginalia-mark-dark.svg` (`#161513` warm charcoal plaque, `#efe9de` cream ink, `#e0a074` soft terracotta collar)
- **Monochrome vector**: `public/brand/marginalia-mark-mono.svg` (unboxed ink geometry for stamps, docs, and single-color print)
- **Open Graph share card**: `public/og-card.png` (`1200×630` bookplate card wired in `index.html`)

## 2. Typography & Rhythm
- **Editorial serif**: `Newsreader` for titles, chapter headings, drop caps, and reading prose.
- **Interface sans**: `Instrument Sans` for navigation, filters, forms, settings, and metadata.
- **Accessibility option**: `Atkinson Hyperlegible` available in Reading Studio.
- **Numerals**: Use `tabular-nums` for percentages, reading time, streaks, chapter counts, and sync timestamps.

## 3. Surface Tokens (`tokens.json` & `src/index.css`)
- **Paper (default)**: canvas `#f8f5ef`, surface `#fcfaf6`, raised `#efe9de`, ink `#1e1a15`, accent `#8a3b2a`.
- **Sepia**: aged folio canvas `#f1e6ce`, surface `#f8efdb`, ink `#352919`, accent `#844218`.
- **Dark**: warm lamp-lit charcoal `#161513`, surface `#1f1d1a`, ink `#efe9de`, desaturated terracotta `#e0a074`.
- **Midnight**: deep slate `#0b0d12`, surface `#13161f`, ink `#e8ecf4`, cool slate accent `#7cb2e8`.
- Browser `<meta name="theme-color">` updates dynamically on theme change in `src/App.tsx`.

## 4. Voice & Microcopy
- **Calm and grounded**: Prefer concrete reading language (*"Pick up right where you left off"*, *"Read at your pace"*, *"Quiet help in the margins"*) over hype or marketing superlatives.
- **Respectful of offline use**: State clearly what works offline vs. what syncs across devices without pushy banners.
- **Motion**: Gentle damped easing (`cubic-bezier(0.22, 1, 0.36, 1)`) at `140–200ms`, always respecting `prefers-reduced-motion`.
