import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { Chapter } from '../../types'
import {
  indexBookForSearch,
  initWasmSearch,
  searchIndexedBook,
  stemWordSync,
} from './wasmSearch'

const wasmBytes = readFileSync(
  resolve(process.cwd(), 'public/wasm/marginalia_search.wasm'),
)

const SAMPLE_CHAPTERS: Chapter[] = [
  {
    title: 'Chapter I',
    paragraphs: [
      {
        id: 'p1',
        text: 'It is a truth universally acknowledged, that a single man in possession of a good fortune, must be in want of a wife.',
        modern: 'Everyone agrees that a wealthy single man must be looking for a wife.',
      },
      {
        id: 'p2',
        text: 'My dear Mr. Bennet, have you heard that Netherfield Park is let at last? They are all to be returned before Michaelmas.',
        modern: 'Netherfield Park has finally been rented, and they will return before autumn.',
      },
      {
        id: 'p3',
        text: 'Bingley is a capricious and spirited gentleman with delightful manners.',
      },
    ],
  },
]

describe('Rust WASM search & Porter stemmer', () => {
  it('loads the compiled Rust .wasm module and stems words', async () => {
    const ok = await initWasmSearch(wasmBytes)
    expect(ok).toBe(true)
    expect(stemWordSync('acknowledging')).toBe('acknowledg')
    expect(stemWordSync('vexations')).toBe('vexat')
  })

  it('indexes chapters in WASM linear memory and runs BM25 ranked search', async () => {
    await initWasmSearch(wasmBytes)
    const usedWasm = await indexBookForSearch('test-book', SAMPLE_CHAPTERS)
    expect(usedWasm).toBe(true)

    const exact = searchIndexedBook('Michaelmas', false)
    expect(exact.engine).toBe('rust-wasm')
    expect(exact.hits.map((h) => h.paragraphId)).toEqual(['p2'])

    const stemmed = searchIndexedBook('acknowledge', false)
    expect(stemmed.hits[0]?.paragraphId).toBe('p1')

    const modernOnly = searchIndexedBook('wealthy', true)
    expect(modernOnly.hits.length).toBe(1)
    expect(modernOnly.hits[0]?.matchedModern).toBe(true)
  })
})
