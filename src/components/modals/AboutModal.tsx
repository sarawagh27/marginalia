import { X } from 'lucide-react'
import { useId } from 'react'
import ModalDialog from '../ui/ModalDialog'

interface Props {
  open: boolean
  onClose: () => void
}

export default function AboutModal({ open, onClose }: Props) {
  const titleId = useId()

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      labelledBy={titleId}
      className="m-auto max-h-[90svh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-2xl shadow-xl"
    >
      <div className="space-y-4 p-5 text-sm leading-relaxed">
        <div className="flex items-center justify-between border-b border-line pb-3">
          <h1 id={titleId} className="font-editorial text-xl font-medium">
            About Marginalia
          </h1>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close about dialog"
            className="rounded-lg p-1.5 text-muted transition-colors hover:bg-raised hover:text-ink"
          >
            <X size={18} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>

        <section className="space-y-1.5">
          <h2 className="text-xs font-semibold text-muted">How it helps you read</h2>
          <p className="text-sm text-ink">
            Tap any word for an instant offline definition, toggle modern-English paraphrases paragraph
            by paragraph, listen with Read Aloud, highlight passages, and review saved words with
            spaced-repetition flashcards or fill-in-the-blank quizzes.
          </p>
        </section>

        <section className="space-y-1.5">
          <h2 className="text-xs font-semibold text-muted">Texts &amp; AI disclosure</h2>
          <p className="text-xs text-muted">
            All bundled books are public-domain editions sourced from Project Gutenberg. Where
            available, modern-English paraphrases, chapter recaps, character guides, and glossaries
            are pre-generated offline with AI assistance and may contain mistakes; they accompany the
            original text rather than replacing it.
          </p>
        </section>

        <section className="space-y-1.5">
          <h2 className="text-xs font-semibold text-muted">Offline dictionary &amp; privacy</h2>
          <p className="text-xs text-muted">
            Offline dictionary definitions are derived from{' '}
            <a
              href="https://wordnet.princeton.edu/"
              target="_blank"
              rel="noreferrer"
              className="underline hover:text-ink"
            >
              Princeton WordNet 3.1
            </a>{' '}
            (WordNet License), with optional online lookup via Free Dictionary API when you request
            more senses. Your reading progress, imported books, highlights, and saved words stay
            local to this device by default—or sync privately across your devices if you choose to
            sign in.
          </p>
        </section>

        <section className="space-y-2 border-t border-line pt-3">
          <h2 className="text-xs font-semibold text-muted">Desktop keyboard shortcuts</h2>
          <ul className="grid grid-cols-2 gap-2 text-xs text-muted">
            <li>
              <kbd className="rounded border border-line bg-bg px-1.5 py-0.5 text-ink">j</kbd> /{' '}
              <kbd className="rounded border border-line bg-bg px-1.5 py-0.5 text-ink">k</kbd> Next / prev chapter
            </li>
            <li>
              <kbd className="rounded border border-line bg-bg px-1.5 py-0.5 text-ink">t</kbd> Contents &amp; guide
            </li>
            <li>
              <kbd className="rounded border border-line bg-bg px-1.5 py-0.5 text-ink">m</kbd> Cycle modern English
            </li>
            <li>
              <kbd className="rounded border border-line bg-bg px-1.5 py-0.5 text-ink">/</kbd> Search in book
            </li>
            <li>
              <kbd className="rounded border border-line bg-bg px-1.5 py-0.5 text-ink">Esc</kbd> Exit focus / close
            </li>
          </ul>
        </section>
      </div>
    </ModalDialog>
  )
}
