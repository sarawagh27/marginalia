# Marginalia Brand & Design Guide

Marginalia is built to feel like a quiet, well-set edition rather than a SaaS dashboard.

## 1. Brand Marks & Social Assets
- **Light app mark**: `public/brand/marginalia-mark-light.svg` (`#f8f5ef` paper plaque, `#1b1412` ink book/nib, `#8a3b2a` terracotta collar)
- **Dark app mark**: `public/brand/marginalia-mark-dark.svg` (`#161513` warm charcoal plaque, `#efe9de` cream ink, `#e0a074` soft terracotta collar)
- **Monochrome vector**: `public/brand/marginalia-mark-mono.svg` (unboxed ink geometry for stamps, docs, and single-color print)
- **Open Graph share card**: `public/og-card.jpg` (`1200×630` bookplate card wired in `index.html`)

## 2. Typography & Rhythm
- **Editorial serif**: `Newsreader` for titles, chapter headings, drop caps, and reading prose.
- **Interface sans**: `Instrument Sans` for navigation, filters, forms, settings, and metadata.
- **Accessibility option**: `Atkinson Hyperlegible` available in Reading Studio.
- **Numerals**: Use `tabular-nums` for percentages, reading time, streaks, chapter counts, and sync timestamps.

## 3. Surface Tokens (`tokens.json` & `src/index.css`)
- **Paper (default)**: canvas `#f8f5ef`, surface `#fcfaf6`, raised `#efe9de`, ink `#1e1a15`, accent `#8a3b2a`.
- **Sepia**: aged folio canvas `#f3ebd9`, surface `#faf4e8`, ink `#2c2218`, accent `#944424`.
- **Dark**: warm lamp-lit charcoal `#171614`, surface `#211f1c`, ink `#ebe5da`, desaturated terracotta `#d99b6c`.
- **Midnight**: deep slate `#0c0e14`, surface `#141822`, ink `#e7ebf3`, cool slate accent `#95b5d8`.
- Browser `<meta name="theme-color">` updates dynamically on theme change in `src/App.tsx`.

## 4. Voice & Microcopy
- **Calm and grounded**: Prefer concrete reading language (*"Pick up right where you left off"*, *"Read at your pace"*, *"Quiet help in the margins"*) over hype or marketing superlatives.
- **Respectful of offline use**: State clearly what works offline vs. what syncs across devices without pushy banners.
- **Motion**: Gentle damped easing (`cubic-bezier(0.22, 1, 0.36, 1)`) at `140–200ms`, always respecting `prefers-reduced-motion`.
