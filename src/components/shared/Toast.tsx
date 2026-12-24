import { Check } from 'lucide-react'

interface Props {
  message: string | null
}

/**
 * Quiet bottom-center status pill for non-intrusive confirmations
 * (bookmarking, highlighting, word saves, sync actions).
 */
export default function Toast({ message }: Props) {
  if (!message) return null

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-5 z-50 max-sm:bottom-20 flex justify-center px-4"
    >
      <div className="cr-page-enter inline-flex items-center gap-2 rounded-full border border-line bg-card/95 px-4 py-2 text-xs font-medium text-ink shadow-lg backdrop-blur">
        <Check size={13} strokeWidth={2} className="text-accent" aria-hidden="true" />
        <span>{message}</span>
      </div>
    </div>
  )
}
