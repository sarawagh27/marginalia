import { ArrowLeft, Search } from 'lucide-react'
import { Fragment, useEffect, useState } from 'react'
import type { BookMeta, Chapter } from '../../types'
import { fetchAllBookChapters } from '../../lib/books/bookLoader'
import { makeSnippet } from '../../lib/sync/bookmarks'
import { indexBookForSearch, searchIndexedBook, type SearchHit } from '../../lib/language/wasmSearch'

interface Props {
  book: BookMeta
  onJump: (chapterIndex: number, paragraphId: string) => void
  onClose: () => void
}

const MAX_HITS = 60

function snippetAround(text: string, query: string): string {
  const lower = text.toLowerCase()
  const needle = query.trim().toLowerCase()
  let i = lower.indexOf(needle)
  let matchLen = needle.length
  if (i < 0) {
    const firstWord = needle.split(/\s+/).find((w) => w.length >= 2)
    if (firstWord) {
      const prefix = firstWord.slice(0, Math.max(3, Math.floor(firstWord.length * 0.65)))
      i = lower.indexOf(prefix)
      matchLen = firstWord.length
    }
  }
  if (i < 0) return makeSnippet(text)
  const start = Math.max(0, i - 50)
  const end = Math.min(text.length, i + matchLen + 90)
  return `${start > 0 ? '…' : ''}${text.slice(start, end)}${end < text.length ? '…' : ''}`
}

function HighlightedSnippet({ text, query }: { text: string; query: string }) {
  const snippet = snippetAround(text, query)
  const q = query.trim()
  if (q.length < 2) return <>{snippet}</>
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const parts = snippet.split(new RegExp(`(${escaped})`, 'gi'))
  return (
    <>
      {parts.map((part, idx) =>
        idx % 2 === 1 ? (
          <mark key={idx} className="rounded bg-accent/20 px-0.5 font-medium text-ink">
            {part}
          </mark>
        ) : (
          <Fragment key={idx}>{part}</Fragment>
        ),
      )}
    </>
  )
}

export default function SearchView({ book, onJump, onClose }: Props) {
  const [chapters, setChapters] = useState<{ bookId: string; list: Chapter[] } | null>(null)
  const [indexedBook, setIndexedBook] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const [query, setQuery] = useState('')
  const [modernOnly, setModernOnly] = useState(false)

  useEffect(() => {
    let cancelled = false
    void fetchAllBookChapters(book)
      .then(async (list) => {
        if (cancelled) return
        setChapters({ bookId: book.id, list })
        await indexBookForSearch(book.id, list)
        if (!cancelled) setIndexedBook(book.id)
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })
    return () => {
      cancelled = true
    }
  }, [book])

  const loaded = chapters?.bookId === book.id ? chapters.list : null
  const q = query.trim()

  let searchResult: { hits: SearchHit[]; engine: 'rust-wasm' | 'js-fallback'; elapsedMs: number } = {
    hits: [],
    engine: 'js-fallback',
    elapsedMs: 0,
  }
  if (loaded && q.length >= 2) {
    if (indexedBook === book.id) {
      searchResult = searchIndexedBook(q, modernOnly, MAX_HITS)
    } else {
      const needle = q.toLowerCase()
      const out: SearchHit[] = []
      for (let ci = 0; ci < loaded.length; ci += 1) {
        for (const p of loaded[ci].paragraphs) {
          const inText = !modernOnly && p.text.toLowerCase().includes(needle)
          const inModern = !inText && (p.modern?.toLowerCase().includes(needle) ?? false)
          if (inText || inModern) {
            out.push({
              chapterIndex: ci,
              chapterTitle: loaded[ci].title,
              paragraphId: p.id,
              speaker: p.speaker,
              text: inText ? p.text : (p.modern ?? ''),
              matchedModern: inModern,
              score: 1,
            })
            if (out.length >= MAX_HITS) break
          }
        }
        if (out.length >= MAX_HITS) break
      }
      searchResult = { hits: out, engine: 'js-fallback', elapsedMs: 0 }
    }
  }

  const { hits, engine, elapsedMs } = searchResult

  return (
    <main id="main-content" className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <div className="mb-5 flex items-center justify-between gap-3">
        <h2 className="font-editorial text-3xl font-medium">Search</h2>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-card px-3 py-1.5 text-xs font-medium hover:bg-raised"
        >
          <ArrowLeft size={14} strokeWidth={1.5} aria-hidden="true" />
          Back
        </button>
      </div>

      <div className="relative">
        <Search
          size={16}
          strokeWidth={1.5}
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted"
          aria-hidden="true"
        />
        <input
          type="search"
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={`Search in ${book.title}`}
          aria-label={`Search in ${book.title}`}
          className="w-full rounded-xl border border-line bg-card py-2.5 pl-10 pr-4 text-base text-ink"
        />
      </div>

      {Boolean(book.guidedChapters && book.guidedChapters > 0) && (
        <label className="mt-3 inline-flex cursor-pointer items-center gap-2 text-xs text-muted">
          <input
            type="checkbox"
            checked={modernOnly}
            onChange={(e) => setModernOnly(e.target.checked)}
            className="h-3.5 w-3.5 accent-[var(--accent)]"
          />
          Search modern-English paraphrases only
        </label>
      )}

      {failed && <p className="mt-4 text-sm text-muted">Couldn&apos;t load the book for searching.</p>}
      {!loaded && !failed && <p className="mt-4 text-sm text-muted">Loading book…</p>}
      {loaded && q.length >= 2 && hits.length === 0 && (
        <p className="mt-4 text-sm text-muted">No matches for “{q}”.</p>
      )}
      {loaded && q.length >= 2 && hits.length > 0 && (
        <p className="mt-3 flex items-center justify-between text-xs text-muted">
          <span>
            {hits.length}
            {hits.length >= MAX_HITS ? '+' : ''} {hits.length === 1 ? 'match' : 'matches'}
          </span>
          {engine === 'rust-wasm' && (
            <span className="tabular-nums">
              {elapsedMs.toFixed(1)} ms · Rust WASM BM25
            </span>
          )}
        </p>
      )}

      <ul className="mt-4 space-y-3">
        {hits.map((h) => (
          <li key={`${h.chapterIndex}:${h.paragraphId}`}>
            <button
              type="button"
              onClick={() => onJump(h.chapterIndex, h.paragraphId)}
              className="w-full rounded-2xl border border-line bg-card p-4 text-left transition-colors hover:border-accent"
            >
              {h.speaker && (
                <p className="mb-1 text-[11px] font-semibold text-accent">
                  {h.speaker}
                </p>
              )}
              <p className="reading text-sm leading-relaxed">
                <HighlightedSnippet text={h.text} query={q} />
              </p>
              <p className="mt-2 text-xs text-muted">
                {h.chapterTitle}
                {h.matchedModern ? ' · in modern English' : ''}
              </p>
            </button>
          </li>
        ))}
      </ul>
      {hits.length >= MAX_HITS && (
        <p className="mt-3 text-xs text-muted">
          Showing the first {MAX_HITS} matches. Try a more specific search.
        </p>
      )}
    </main>
  )
}
