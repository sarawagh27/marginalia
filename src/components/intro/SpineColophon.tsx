/** Stamped book-and-nib monogram emblem shared across spines, covers, and colophons. */
export default function SpineColophon({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M12 4.6v13.4M12 6.9C9.6 5.3 6.7 5 4.6 5.5v10.8c2.3-.2 5 .5 7.4 2.1 2.4-1.6 5.1-2.3 7.4-2.1V5.5c-2.1-.5-5-.2-7.4 1.4Z"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinejoin="round"
      />
      <path d="M12 2.4 10.7 4.9h2.6L12 2.4Z" fill="currentColor" />
    </svg>
  )
}
