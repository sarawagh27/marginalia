import { Check, Copy, Download, Link2, X } from 'lucide-react'
import { useId, useMemo, useState } from 'react'
import { createShareablePassage } from '../../lib/sync/passagesApi'
import { makeSnippet } from '../../lib/sync/bookmarks'
import type { ShareLink } from '../../lib/sync/shares'
import {
  copyQuoteCardImage,
  downloadQuoteCard,
  renderQuoteCardCanvas,
  type QuoteCardInput,
  type QuoteCardTheme,
} from '../../lib/sync/quoteCard'
import ModalDialog from './ModalDialog'

interface Props {
  open: boolean
  input: QuoteCardInput | null
  /** Called with each new link that can be deleted later */
  onShared: (share: ShareLink) => void
  onClose: () => void
}

const THEMES: { id: QuoteCardTheme; label: string; bg: string; dot: string }[] = [
  { id: 'edition', label: 'Edition', bg: '#2d1615', dot: '#f5efe4' },
  { id: 'paper', label: 'Paper', bg: '#f8f5ef', dot: '#8a3b2a' },
  { id: 'sepia', label: 'Sepia', bg: '#f3ebd9', dot: '#944424' },
  { id: 'dark', label: 'Dark', bg: '#171614', dot: '#d99b6c' },
  { id: 'midnight', label: 'Midnight', bg: '#0c0e14', dot: '#95b5d8' },
]

export default function QuoteCardModal({ open, input, onShared, onClose }: Props) {
  const titleId = useId()
  const [theme, setTheme] = useState<QuoteCardTheme>('edition')
  const [includeUrl, setIncludeUrl] = useState(true)
  const [copied, setCopied] = useState(false)
  const [linkCopied, setLinkCopied] = useState<'postgres' | 'stateless' | null>(null)
  const [holdsPassage, setHoldsPassage] = useState(false)
  const [sharingLink, setSharingLink] = useState(false)
  const [copyError, setCopyError] = useState<string | null>(null)

  const previewUrl = useMemo(() => {
    if (!open || !input) return null
    const canvas = renderQuoteCardCanvas({ ...input, theme, includeUrl })
    return canvas ? canvas.toDataURL('image/png') : null
  }, [open, input, theme, includeUrl])

  if (!input) return null

  const currentInput: QuoteCardInput = { ...input, theme, includeUrl }
  const canCopyImage =
    typeof ClipboardItem !== 'undefined' && Boolean(navigator.clipboard?.write)

  const handleCopy = async () => {
    setCopyError(null)
    try {
      const ok = await copyQuoteCardImage(currentInput)
      if (!ok) {
        setCopyError('Clipboard image copy is not supported in this browser. Use Download PNG.')
        return
      }
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      setCopyError('Could not copy image to clipboard. Use Download PNG instead.')
    }
  }

  const handleShareLink = async () => {
    if (!input.bookId) return
    setCopyError(null)
    setSharingLink(true)
    try {
      const res = await createShareablePassage({
        bookId: input.bookId,
        bookTitle: input.bookTitle,
        author: input.author,
        chapterIndex: input.chapterIndex ?? 0,
        chapterTitle: input.chapterTitle ?? 'Passage',
        paragraphId: input.paragraphId,
        quote: input.quote,
        note: input.note,
        cover: input.cover,
        theme,
      })
      // Before copying: if the clipboard fails the link still exists and must stay deletable
      if (res.deleteKey) {
        onShared({
          id: res.id,
          key: res.deleteKey,
          bookTitle: input.bookTitle,
          chapterTitle: input.chapterTitle ?? 'Passage',
          snippet: makeSnippet(input.quote),
          savedAt: Date.now(),
        })
      }
      setHoldsPassage(res.storage === 'stateless')
      const shareUrl = `${window.location.origin}${res.path}`
      await navigator.clipboard?.writeText(shareUrl)
      setLinkCopied(res.storage)
      window.setTimeout(() => setLinkCopied(null), 2400)
    } catch {
      setCopyError('Could not copy share link to clipboard.')
    } finally {
      setSharingLink(false)
    }
  }

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      labelledBy={titleId}
      className="m-auto max-h-[92svh] w-[calc(100%-2rem)] max-w-xl overflow-y-auto rounded-2xl shadow-xl"
    >
      <div className="space-y-4 p-5 text-sm">
        <div className="flex items-center justify-between border-b border-line pb-3">
          <h1 id={titleId} className="font-editorial text-xl font-medium">
            Quote card studio
          </h1>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quote card studio"
            className="rounded-lg p-1.5 text-muted transition-colors hover:bg-raised hover:text-ink"
          >
            <X size={18} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>

        <div className="overflow-hidden rounded-xl border border-line bg-bg">
          {previewUrl ? (
            <img
              src={previewUrl}
              alt={`Quote card preview for ${input.bookTitle}`}
              className="aspect-[3/2] w-full object-cover"
            />
          ) : (
            <div className="flex aspect-[3/2] items-center justify-center text-xs text-muted">
              Rendering card…
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Card theme">
            {THEMES.map((t) => {
              const active = theme === t.id
              return (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setTheme(t.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? 'border-accent bg-raised text-ink'
                      : 'border-line bg-card text-muted hover:text-ink'
                  }`}
                >
                  <span
                    className="flex h-3.5 w-3.5 items-center justify-center rounded-full border border-line"
                    style={{ backgroundColor: t.bg }}
                    aria-hidden="true"
                  >
                    <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: t.dot }} />
                  </span>
                  {t.label}
                </button>
              )
            })}
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-muted">
            <input
              type="checkbox"
              checked={includeUrl}
              onChange={(e) => setIncludeUrl(e.target.checked)}
              className="cr-switch"
            />
            <span>Include link stamp</span>
          </label>
        </div>

        {copyError && (
          <p role="alert" className="text-xs text-accent">
            {copyError}
          </p>
        )}

        {holdsPassage && (
          <p role="status" className="text-xs text-muted">
            The passage is stored in this link itself, so it can’t be deleted later.
          </p>
        )}

        {input.note?.trim() && input.bookId && !input.bookId.startsWith('custom-') && (
          <p className="text-xs text-muted">
            A passage link includes your note. Anyone with the link can read it.
          </p>
        )}

        <div className="flex flex-wrap justify-end gap-2.5 border-t border-line pt-3">
          {input.bookId && !input.bookId.startsWith('custom-') && (
            <button
              type="button"
              disabled={sharingLink}
              onClick={() => void handleShareLink()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-bg px-4 py-2 text-xs font-medium text-ink transition-colors hover:bg-raised disabled:opacity-60"
            >
              {linkCopied ? (
                <>
                  <Check size={14} strokeWidth={1.7} className="text-accent" aria-hidden="true" />
                  <span>{linkCopied === 'postgres' ? 'Link copied (SQL)' : 'Link copied'}</span>
                </>
              ) : (
                <>
                  <Link2 size={14} strokeWidth={1.5} aria-hidden="true" />
                  <span>{sharingLink ? 'Creating link…' : 'Copy passage link'}</span>
                </>
              )}
            </button>
          )}
          {canCopyImage && (
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-bg px-4 py-2 text-xs font-medium text-ink transition-colors hover:bg-raised"
            >
              {copied ? (
                <>
                  <Check size={14} strokeWidth={1.7} className="text-accent" aria-hidden="true" />
                  <span>Copied PNG</span>
                </>
              ) : (
                <>
                  <Copy size={14} strokeWidth={1.5} aria-hidden="true" />
                  <span>Copy image</span>
                </>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => downloadQuoteCard(currentInput)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-medium text-bg transition-opacity hover:opacity-90"
          >
            <Download size={14} strokeWidth={1.5} aria-hidden="true" />
            <span>Download PNG</span>
          </button>
        </div>
      </div>
    </ModalDialog>
  )
}
