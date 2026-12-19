import { FileText, Upload, X } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { parseImportedBook } from '../lib/customBooks'
import { extractPdfText } from '../lib/pdfImport'
import type { BookCover, BookMeta, Chapter } from '../types'
import ModalDialog from './ModalDialog'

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
  const [pdfStatus, setPdfStatus] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleFile = async (file: File | undefined) => {
    if (!file) return
    setError(null)
    setPdfStatus(null)
    const fallbackTitle = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ')

    if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
      try {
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

    if (!title.trim()) setTitle(fallbackTitle)
    const text = await file.text()
    setRawText(text)
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    try {
      const parsed = parseImportedBook({ title, author, cover, rawText })
      onImport(parsed.meta, parsed.chapters)
      setTitle('')
      setAuthor('')
      setRawText('')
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
            Import a book (.pdf or .txt)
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
          Drop a PDF or plain text file (for example your own PDF edition or a Project Gutenberg
          file), or paste text below. Chapters are detected automatically and saved privately on this
          device.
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
              Choose .pdf or .txt
            </button>
            <span className="hidden text-xs text-muted sm:inline">or drop file here</span>
          </div>

          <input
            ref={fileRef}
            type="file"
            accept=".pdf,application/pdf,.txt,text/plain,.md"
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
            onChange={(e) => setRawText(e.target.value)}
            placeholder="Extracted PDF text or pasted text appears here"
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
