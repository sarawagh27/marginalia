import { useId } from 'react'
import ModalDialog from './ModalDialog'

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
      className="m-auto max-h-[90svh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-[4px] shadow-[0_24px_64px_rgba(0,0,0,0.4)]"
    >
      <div className="space-y-4 p-6 text-sm leading-relaxed sm:p-7">
        <div className="flex items-start justify-between gap-4 border-b border-line pb-4">
          <div>
            <p className="font-press-mono text-[10px] uppercase tracking-[0.14em] text-muted">
              [ Colophon &amp; Licences ]
            </p>
            <h1 id={titleId} className="font-press-serif mt-1.5 text-[1.75rem] leading-none tracking-[-0.02em]">
              About Marginalia
            </h1>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close about dialog"
            className="font-press-mono shrink-0 cursor-pointer pt-0.5 text-[10.5px] uppercase tracking-[0.1em] text-muted transition-colors hover:text-ink"
          >
            [ Esc ]
          </button>
        </div>

        <section className="space-y-1.5">
          <h2 className="font-press-mono text-[10px] uppercase tracking-[0.12em] text-muted">
            How it helps you read
          </h2>
          <p className="text-sm text-ink">
            Tap any word for an instant offline definition, toggle modern-English paraphrases paragraph
            by paragraph, listen with Read Aloud, highlight passages, and review saved words with
            spaced-repetition flashcards or fill-in-the-blank quizzes.
          </p>
        </section>

        <section className="space-y-1.5">
          <h2 className="font-press-mono text-[10px] uppercase tracking-[0.12em] text-muted">
            Texts &amp; AI disclosure
          </h2>
          <p className="text-xs text-muted">
            All bundled books are public-domain editions sourced from Project Gutenberg. Where
            available, modern-English paraphrases, chapter recaps, character guides, and glossaries
            are pre-generated offline with AI assistance and may contain mistakes; they accompany the
            original text rather than replacing it.
          </p>
        </section>

        <section className="space-y-1.5">
          <h2 className="font-press-mono text-[10px] uppercase tracking-[0.12em] text-muted">
            Offline dictionary &amp; privacy
          </h2>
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

        <section className="space-y-2.5 border-t border-line pt-4">
          <h2 className="font-press-mono text-[10px] uppercase tracking-[0.12em] text-muted">
            Keyboard shortcuts
          </h2>
          <ul className="grid grid-cols-1 gap-2 text-xs text-muted sm:grid-cols-2">
            <li>
              <kbd className="font-press-mono rounded-[2px] border border-line bg-bg px-1.5 py-0.5 text-[10.5px] text-ink">←</kbd>{' '}
              /{' '}
              <kbd className="font-press-mono rounded-[2px] border border-line bg-bg px-1.5 py-0.5 text-[10.5px] text-ink">→</kbd>{' '}
              Browse shelf editions
            </li>
            <li>
              <kbd className="font-press-mono rounded-[2px] border border-line bg-bg px-1.5 py-0.5 text-[10.5px] text-ink">j</kbd>{' '}
              /{' '}
              <kbd className="font-press-mono rounded-[2px] border border-line bg-bg px-1.5 py-0.5 text-[10.5px] text-ink">k</kbd>{' '}
              Next / prev chapter
            </li>
            <li>
              <kbd className="font-press-mono rounded-[2px] border border-line bg-bg px-1.5 py-0.5 text-[10.5px] text-ink">t</kbd>{' '}
              Contents &amp; guide
            </li>
            <li>
              <kbd className="font-press-mono rounded-[2px] border border-line bg-bg px-1.5 py-0.5 text-[10.5px] text-ink">m</kbd>{' '}
              Cycle modern English
            </li>
            <li>
              <kbd className="font-press-mono rounded-[2px] border border-line bg-bg px-1.5 py-0.5 text-[10.5px] text-ink">/</kbd>{' '}
              Search in book
            </li>
            <li>
              <kbd className="font-press-mono rounded-[2px] border border-line bg-bg px-1.5 py-0.5 text-[10.5px] text-ink">Esc</kbd>{' '}
              Exit focus / close
            </li>
          </ul>
        </section>
      </div>
    </ModalDialog>
  )
}
