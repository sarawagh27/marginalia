interface Props {
  active: boolean
  className?: string
}

/**
 * Minimal 3-bar indicator showing when ambient sound or narration is playing.
 */
export default function AudioBars({ active, className = '' }: Props) {
  return (
    <span
      aria-hidden="true"
      className={`inline-flex h-3 items-end gap-[2px] ${className}`}
    >
      <span
        className={`w-[2px] rounded-full bg-current ${active ? 'cr-eq-1 h-2.5' : 'h-1 opacity-55'}`}
      />
      <span
        className={`w-[2px] rounded-full bg-current ${active ? 'cr-eq-2 h-3' : 'h-1.5 opacity-55'}`}
      />
      <span
        className={`w-[2px] rounded-full bg-current ${active ? 'cr-eq-3 h-2' : 'h-1 opacity-55'}`}
      />
    </span>
  )
}
