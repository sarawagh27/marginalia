import { FileText, Upload, X } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { buildImportedBook, parseImportedBook } from '../../lib/books/customBooks'
import { extractEpub } from '../../lib/books/epubImport'
import { assertImportSize } from '../../lib/books/importLimits'
import { extractPdfText } from '../../lib/books/pdfImport'
import type { BookCover, BookMeta, Chapter } from '../../types'
import ModalDialog from '../shared/ModalDialog'

const COVER_CHOICES: { id: BookCover; label: string; color: string }[] = [
  { id: 'slate', label: 'Obsidian', color: '#141414' },
  { id: 'oxblood', label: 'Oxblood', color: '#2d1615' },
  { id: 'navy', label: 'Midnight', color: '#121822' },
  { id: 'forest', label: 'Forest', color: '#13241c' },
  { id: 'ochre', label: 'Umber', color: '#2c1f12' },
]

interface Props {
  open: boolean
  onClose: () => void
  onImport: (meta: BookMeta, chapters: Chapter[]) => void
}

export default function ImportBookModal({ open, onClose, onImport }: Props) {
  const titleId = useId()
  const fileRef = useRef<HTMLInputElement>(null)
  const [title, setTitle] = useState('')
  const [author, setAuthor] = useState('')
  const [cover, setCover] = useState<BookCover>('slate')
  const [rawText, setRawText] = useState('')
  const [epubChapters, setEpubChapters] = useState<Chapter[] | null>(null)
  const [pdfStatus, setPdfStatus] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleFile = async (file: File | undefined) => {
    if (!file) return
    setError(null)
    setPdfStatus(null)
    setEpubChapters(null)
    const fallbackTitle = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ')
    const lowerName = file.name.toLowerCase()

    if (file.type === 'application/epub+zip' || lowerName.endsWith('.epub')) {
      try {
        assertImportSize(file, 'EPUB')
        setPdfStatus('Reading EPUB…')
        const bytes = new Uint8Array(await file.arrayBuffer())
        const extracted = await extractEpub(bytes, (done, total) => {
          setPdfStatus(`Reading EPUB… ${done} of ${total} sections`)
        })
        setEpubChapters(extracted.chapters)
        setRawText(extracted.previewText)
        if (!title.trim()) setTitle(extracted.title || fallbackTitle)
        if (!author.trim() && extracted.author) setAuthor(extracted.author)
        setPdfStatus(`Extracted ${extracted.chapters.length} chapters`)
      } catch (err) {
        setPdfStatus(null)
        setError(err instanceof Error ? err.message : 'Could not read that EPUB file.')
      }
      return
    }

    if (file.type === 'application/pdf' || lowerName.endsWith('.pdf')) {
      try {
        assertImportSize(file, 'PDF')
        setPdfStatus('Opening PDF…')
        const extracted = await extractPdfText(file, (page, total) => {
          setPdfStatus(`Reading PDF… page ${page} of ${total}`)
        })
        setRawText(extracted.text)
        if (!title.trim()) setTitle(extracted.title || fallbackTitle)
        if (!author.trim() && extracted.author) setAuthor(extracted.author)
        setPdfStatus(`Extracted ${extracted.pageCount} pages`)
      } catch (err) {
        setPdfStatus(null)
        setError(err instanceof Error ? err.message : 'Could not read that PDF file.')
      }
      return
    }

    try {
      assertImportSize(file, 'text')
      setRawText(await file.text())
      if (!title.trim()) setTitle(fallbackTitle)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read that file.')
    }
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    try {
      const parsed = epubChapters
        ? buildImportedBook({ title, author, cover, chapters: epubChapters })
        : parseImportedBook({ title, author, cover, rawText })
      onImport(parsed.meta, parsed.chapters)
      setTitle('')
      setAuthor('')
      setRawText('')
      setEpubChapters(null)
      setPdfStatus(null)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not import that text.')
    }
  }

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      labelledBy={titleId}
      className="m-auto max-h-[90svh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-2xl shadow-xl"
    >
      <form onSubmit={submit} className="space-y-4 p-5 text-sm">
        <div className="flex items-center justify-between border-b border-line pb-3">
          <h1 id={titleId} className="font-editorial text-xl font-medium">
            Import a book (.epub, .pdf or .txt)
          </h1>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close import dialog"
            className="rounded-lg p-1.5 text-muted transition-colors hover:bg-raised hover:text-ink"
          >
            <X size={18} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>

        <p className="text-xs leading-relaxed text-muted">
          Drop an EPUB, PDF, or plain text file (for example a Project Gutenberg edition), or paste
          text below. Chapters are detected automatically and saved privately on this device.
        </p>

        <div
          onDragOver={(e) => {
            e.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDragging(false)
            void handleFile(e.dataTransfer.files?.[0])
          }}
          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed p-3.5 transition-colors ${
            dragging ? 'border-accent bg-raised' : 'border-line bg-bg'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-lg border border-line bg-card px-3 py-2 text-xs font-medium text-ink transition-colors hover:bg-raised"
            >
              <Upload size={15} strokeWidth={1.5} aria-hidden="true" />
              Choose .epub, .pdf or .txt
            </button>
            <span className="hidden text-xs text-muted sm:inline">or drop file here</span>
          </div>

          <input
            ref={fileRef}
            type="file"
            accept=".epub,application/epub+zip,.pdf,application/pdf,.txt,text/plain,.md"
            className="hidden"
            onChange={(e) => void handleFile(e.target.files?.[0])}
          />

          <div className="flex items-center gap-2 text-xs text-muted tabular-nums">
            {pdfStatus && (
              <span className="inline-flex items-center gap-1 text-accent">
                <FileText size={13} strokeWidth={1.5} aria-hidden="true" />
                {pdfStatus}
              </span>
            )}
            {rawText && (
              <span>{rawText.trim().split(/\s+/).length.toLocaleString()} words</span>
            )}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="import-title" className="mb-1 block text-xs font-medium text-muted">
              Title
            </label>
            <input
              id="import-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="White Nights"
              className="w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink"
            />
          </div>
          <div>
            <label htmlFor="import-author" className="mb-1 block text-xs font-medium text-muted">
              Author
            </label>
            <input
              id="import-author"
              type="text"
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              placeholder="Fyodor Dostoevsky"
              className="w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink"
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-3">
          <span className="text-xs font-medium text-muted">Edition cover</span>
          <div className="flex items-center gap-2">
            {COVER_CHOICES.map((c) => (
              <button
                key={c.id}
                type="button"
                aria-label={`Cover ${c.label}`}
                aria-pressed={cover === c.id}
                onClick={() => setCover(c.id)}
                className={`h-6 w-6 rounded-full border transition-transform ${
                  cover === c.id ? 'scale-110 ring-2 ring-accent ring-offset-1' : 'border-line'
                }`}
                style={{ backgroundColor: c.color }}
              />
            ))}
          </div>
        </div>

        <div>
          <label htmlFor="import-text" className="mb-1 block text-xs font-medium text-muted">
            Book or passage text
          </label>
          <textarea
            id="import-text"
            rows={6}
            required
            value={rawText}
            onChange={(e) => {
              setRawText(e.target.value)
              if (epubChapters) setEpubChapters(null)
            }}
            placeholder="Extracted book text or pasted text appears here"
            className="w-full rounded-lg border border-line bg-bg px-3 py-2 text-xs leading-relaxed text-ink"
          />
        </div>

        {error && (
          <p role="alert" className="text-xs text-accent">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2 border-t border-line pt-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-line px-4 py-2 text-xs font-medium text-muted hover:text-ink"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rounded-lg bg-accent px-4 py-2 text-xs font-medium text-bg transition-opacity hover:opacity-90"
          >
            Add to library
          </button>
        </div>
      </form>
    </ModalDialog>
  )
}
