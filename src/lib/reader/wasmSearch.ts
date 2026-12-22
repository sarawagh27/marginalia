import type { Chapter } from '../../types'
import { appBaseUrl } from '../sync/routes'

interface WasmExports extends WebAssembly.Exports {
  memory: WebAssembly.Memory
  alloc: (len: number) => number
  dealloc: (ptr: number, len: number) => void
  reset_index: () => void
  add_document: (isModern: number, ptr: number, len: number) => number
  search_bm25: (ptr: number, len: number, modernOnly: number, limit: number) => number
  results_u32_ptr: () => number
  stem_word: (ptr: number, len: number) => number
  out_bytes_ptr: () => number
}

export interface SearchableDoc {
  chapterIndex: number
  chapterTitle: string
  paragraphId: string
  speaker?: string
  text: string
  isModern: boolean
}

export interface SearchHit {
  chapterIndex: number
  chapterTitle: string
  paragraphId: string
  speaker?: string
  text: string
  matchedModern: boolean
  score: number
}

export interface SearchResponse {
  hits: SearchHit[]
  engine: 'rust-wasm' | 'js-fallback'
  elapsedMs: number
}

const encoder = new TextEncoder()
const decoder = new TextDecoder()

let wasmExports: WasmExports | null = null
let wasmInitPromise: Promise<boolean> | null = null
let indexedSignature: string | null = null
let indexedDocs: SearchableDoc[] = []

function withUtf8Ptr<T>(
  exports: WasmExports,
  input: string,
  fn: (ptr: number, len: number) => T,
): T {
  const bytes = encoder.encode(input)
  if (bytes.length === 0) return fn(0, 0)
  const ptr = exports.alloc(bytes.length)
  try {
    // Re-read buffer after alloc in case linear memory grew
    new Uint8Array(exports.memory.buffer, ptr, bytes.length).set(bytes)
    return fn(ptr, bytes.length)
  } finally {
    exports.dealloc(ptr, bytes.length)
  }
}

export function isWasmReady(): boolean {
  return wasmExports !== null
}

/** Instantiate the compiled Rust search engine once (or from supplied bytes in tests). */
export async function initWasmSearch(bytes?: BufferSource): Promise<boolean> {
  if (wasmExports) return true
  if (bytes) {
    try {
      const { instance } = await WebAssembly.instantiate(bytes, {})
      wasmExports = instance.exports as WasmExports
      return true
    } catch {
      return false
    }
  }
  if (wasmInitPromise) return wasmInitPromise

  wasmInitPromise = (async () => {
    if (typeof WebAssembly === 'undefined' || typeof fetch === 'undefined') return false
    try {
      const url = `${appBaseUrl()}wasm/marginalia_search.wasm`
      const res = await fetch(url)
      if (!res.ok) return false
      if (typeof WebAssembly.instantiateStreaming === 'function') {
        try {
          const { instance } = await WebAssembly.instantiateStreaming(res.clone(), {})
          wasmExports = instance.exports as WasmExports
          return true
        } catch {
          // Fall through to ArrayBuffer instantiation if Content-Type is generic
        }
      }
      const buf = await res.arrayBuffer()
      const { instance } = await WebAssembly.instantiate(buf, {})
      wasmExports = instance.exports as WasmExports
      return true
    } catch {
      return false
    }
  })()

  return wasmInitPromise
}

/** Synchronous Porter stemmer via Rust WASM once loaded; returns null before WASM warms. */
export function stemWordSync(word: string): string | null {
  if (!wasmExports || !word.trim()) return null
  const len = withUtf8Ptr(wasmExports, word, (ptr, byteLen) =>
    wasmExports!.stem_word(ptr, byteLen),
  )
  if (len === 0) return null
  const outPtr = wasmExports.out_bytes_ptr()
  return decoder.decode(new Uint8Array(wasmExports.memory.buffer, outPtr, len))
}

function buildDocsFromChapters(chapters: Chapter[]): SearchableDoc[] {
  const docs: SearchableDoc[] = []
  for (let ci = 0; ci < chapters.length; ci += 1) {
    const ch = chapters[ci]
    for (const p of ch.paragraphs) {
      if (p.text) {
        docs.push({
          chapterIndex: ci,
          chapterTitle: ch.title,
          paragraphId: p.id,
          speaker: p.speaker,
          text: p.text,
          isModern: false,
        })
      }
      if (p.modern) {
        docs.push({
          chapterIndex: ci,
          chapterTitle: ch.title,
          paragraphId: p.id,
          speaker: p.speaker,
          text: p.modern,
          isModern: true,
        })
      }
    }
  }
  return docs
}

/** Index a loaded book's chapters into Rust WASM memory (no-op if already indexed for this book). */
export async function indexBookForSearch(bookId: string, chapters: Chapter[]): Promise<boolean> {
  const signature = `${bookId}:${chapters.length}`
  const docs = buildDocsFromChapters(chapters)
  indexedDocs = docs

  const ready = await initWasmSearch()
  if (!ready || !wasmExports) {
    indexedSignature = `${signature}:js`
    return false
  }

  if (indexedSignature === `${signature}:wasm`) return true
  wasmExports.reset_index()
  for (const doc of docs) {
    withUtf8Ptr(wasmExports, doc.text, (ptr, len) => {
      wasmExports!.add_document(doc.isModern ? 1 : 0, ptr, len)
    })
  }
  indexedSignature = `${signature}:wasm`
  return true
}

function jsFallbackSearch(query: string, modernOnly: boolean, limit: number): SearchHit[] {
  const needle = query.trim().toLowerCase()
  const out: SearchHit[] = []
  const seen = new Set<string>()
  for (const doc of indexedDocs) {
    if (modernOnly && !doc.isModern) continue
    if (!doc.text.toLowerCase().includes(needle)) continue
    const key = `${doc.chapterIndex}:${doc.paragraphId}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push({
      chapterIndex: doc.chapterIndex,
      chapterTitle: doc.chapterTitle,
      paragraphId: doc.paragraphId,
      speaker: doc.speaker,
      text: doc.text,
      matchedModern: doc.isModern,
      score: 1,
    })
    if (out.length >= limit) break
  }
  return out
}

/** Run ranked BM25 + Porter-stemmed search in Rust WASM (with deterministic JS fallback). */
export function searchIndexedBook(
  query: string,
  modernOnly: boolean,
  limit = 60,
): SearchResponse {
  const trimmed = query.trim()
  if (trimmed.length < 2) {
    return { hits: [], engine: wasmExports ? 'rust-wasm' : 'js-fallback', elapsedMs: 0 }
  }

  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now()
  if (wasmExports) {
    // Request extra candidates so deduplicating original+modern variants of the same paragraph stays rich
    const rawLimit = Math.min(limit * 2, 160)
    const count = withUtf8Ptr(wasmExports, trimmed, (ptr, len) =>
      wasmExports!.search_bm25(ptr, len, modernOnly ? 1 : 0, rawLimit),
    )
    const outPtr = wasmExports.results_u32_ptr()
    const pairs = new Uint32Array(wasmExports.memory.buffer, outPtr, count * 2)
    const hits: SearchHit[] = []
    const seen = new Set<string>()

    for (let i = 0; i < count; i += 1) {
      const docIdx = pairs[i * 2]
      const score = pairs[i * 2 + 1] / 1000
      const doc = indexedDocs[docIdx]
      if (!doc) continue
      const key = `${doc.chapterIndex}:${doc.paragraphId}`
      if (seen.has(key)) continue
      seen.add(key)
      hits.push({
        chapterIndex: doc.chapterIndex,
        chapterTitle: doc.chapterTitle,
        paragraphId: doc.paragraphId,
        speaker: doc.speaker,
        text: doc.text,
        matchedModern: doc.isModern,
        score,
      })
      if (hits.length >= limit) break
    }
    const elapsedMs = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0
    return { hits, engine: 'rust-wasm', elapsedMs }
  }

  const hits = jsFallbackSearch(trimmed, modernOnly, limit)
  const elapsedMs = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0
  return { hits, engine: 'js-fallback', elapsedMs }
}
