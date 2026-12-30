import { useState } from 'react'

const TIPS_KEY = 'cr:readerTips'

function tipsSeen(): boolean {
  try {
    return localStorage.getItem(TIPS_KEY) === '1'
  } catch {
    return true
  }
}

/** Shown above the text until dismissed: the reader's best tools are invisible until you try them */
export default function FirstReadTips({ hasModern }: { hasModern: boolean }) {
  const [seen, setSeen] = useState(tipsSeen)
  if (seen) return null

  const dismiss = () => {
    try {
      localStorage.setItem(TIPS_KEY, '1')
    } catch {
      // storage unavailable: hide it for this visit
    }
    setSeen(true)
  }

  return (
    <section
      aria-labelledby="first-read-tips"
      className="rounded-2xl border border-accent/35 bg-card p-4 leading-relaxed"
    >
      <h3 id="first-read-tips" className="font-medium text-ink">
        New here? Try these as you read
      </h3>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-ink/90 marker:text-accent">
        <li>
          <strong className="font-medium">Tap any word</strong> to see what it means.
        </li>
        {hasModern && (
          <li>
            <strong className="font-medium">Hard paragraph?</strong>{' '}
            <span className="md:hidden">Tap the small book icon at its end</span>
            <span className="max-md:hidden">Choose “Show modern English” below it</span> for a
            plain version.
          </li>
        )}
        <li>
          <strong className="font-medium">Select a sentence</strong> to highlight it or add a note.
        </li>
        <li>
          <strong className="font-medium">Press Aa</strong> at the top to change the paper, typeface
          and text size.
        </li>
      </ul>
      <button
        type="button"
        onClick={dismiss}
        className="mt-3 rounded-xl bg-accent px-4 py-2 text-xs font-medium text-bg transition-opacity hover:opacity-90 pointer-coarse:min-h-10"
      >
        Got it
      </button>
    </section>
  )
}
