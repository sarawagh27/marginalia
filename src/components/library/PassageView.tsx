import { ArrowRight, BookOpen, Check, Copy, Eye } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { BookMeta } from '../../types'
import BrandMark from '../shared/BrandMark'
import { fetchSharedPassage, type SharedPassageRecord } from '../../lib/sync/passagesApi'

interface Props {
  passageId: string
  books: BookMeta[]
  onOpenPassage: (bookId: string, chapterIndex: number, paragraphId?: string) => void
  onOpenLibrary: () => void
}

export default function PassageView({ passageId, books, onOpenPassage, onOpenLibrary }: Props) {
  const [state, setState] = useState<{
    id: string
    record: SharedPassageRecord | 'busy' | null
  }>({ id: '', record: null })
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    let cancelled = false
    void fetchSharedPassage(passageId).then((record) => {
      if (!cancelled) setState({ id: passageId, record })
    })
    return () => {
      cancelled = true
    }
  }, [passageId])

  const loading = state.id !== passageId
  const busy = !loading && state.record === 'busy'
  const record = !loading && state.record !== 'busy' ? state.record : null
  const matchingBook = record ? books.find((b) => b.id === record.bookId) : undefined

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      // Ignore clipboard failures
    }
  }

  return (
    <div className="min-h-dvh bg-bg text-ink">
      <header className="border-b border-line bg-bg">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between px-5 sm:px-8">
          <button
            type="button"
            onClick={onOpenLibrary}
            className="flex items-center gap-2.5 rounded-lg py-1 text-left transition-opacity hover:opacity-80"
          >
            <BrandMark className="h-7 w-7 shrink-0" />
            <span className="font-editorial text-lg font-medium tracking-tight text-ink">
              Marginalia
            </span>
          </button>
          <button
            type="button"
            onClick={onOpenLibrary}
            className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-card px-3.5 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-raised"
          >
            <BookOpen className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
            <span>Open library</span>
          </button>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-3xl px-5 py-12 sm:px-8 sm:py-16">
        {loading && (
          <div className="rounded-2xl border border-line bg-card p-8 text-sm text-muted">
            Opening shared passage…
          </div>
        )}

        {!loading && !record && (
          <div className="space-y-4 rounded-2xl border border-line bg-card p-8">
            <h1 className="font-editorial text-2xl font-medium text-ink">
              {busy ? 'Too many passages opened at once' : 'Passage link not found'}
            </h1>
            <p className="text-sm leading-relaxed text-muted">
              {busy
                ? 'We could not open this link just yet. Try again in a minute.'
                : 'This passage link may have expired or been mistyped. You can explore the full public-domain library directly in Marginalia.'}
            </p>
            <button
              type="button"
              onClick={onOpenLibrary}
              className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2 text-xs font-medium text-bg hover:opacity-90"
            >
              <span>Browse library</span>
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.7} aria-hidden="true" />
            </button>
          </div>
        )}

        {!loading && record && (
          <article className="overflow-hidden rounded-2xl border border-line bg-card folio-shadow">
            <div className="space-y-6 p-7 sm:p-10">
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-muted">
                <span>
                  {record.bookTitle}
                  {record.author ? ` · ${record.author}` : ''} · {record.chapterTitle}
                </span>
                <span className="inline-flex items-center gap-2">
                  {typeof record.views === 'number' && (
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Eye className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                      {record.views}
                    </span>
                  )}
                  <span className="rounded-md border border-line bg-bg px-2 py-0.5 text-[11px]">
                    {record.storage === 'postgres' ? 'PostgreSQL permalink' : 'Portable permalink'}
                  </span>
                </span>
              </div>

              <blockquote className="font-editorial text-pretty text-2xl leading-[1.6] text-ink sm:text-[1.7rem]">
                “{record.quote.replace(/^[“"]|[”"]$/g, '')}”
              </blockquote>

              {record.note && (
                <aside className="rounded-xl border border-line bg-bg/70 p-4">
                  <p className="text-[11px] font-medium text-muted">Margin note</p>
                  <p className="mt-1 text-sm leading-relaxed text-ink">{record.note}</p>
                </aside>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-raised/45 px-7 py-4 sm:px-10">
              <button
                type="button"
                onClick={() => void copyLink()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-card px-3.5 py-2 text-xs font-medium text-ink transition-colors hover:bg-raised"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-accent" strokeWidth={1.8} aria-hidden="true" />
                    <span>Link copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                    <span>Copy link</span>
                  </>
                )}
              </button>

              {matchingBook ? (
                <button
                  type="button"
                  onClick={() =>
                    onOpenPassage(record.bookId, record.chapterIndex, record.paragraphId)
                  }
                  className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2 text-xs font-medium text-bg transition-opacity hover:opacity-90"
                >
                  <span>Read in {matchingBook.title}</span>
                  <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.7} aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onOpenLibrary}
                  className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2 text-xs font-medium text-bg transition-opacity hover:opacity-90"
                >
                  <span>Open library</span>
                  <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.7} aria-hidden="true" />
                </button>
              )}
            </div>
          </article>
        )}
      </main>
    </div>
  )
}
