import type { BookCover as CoverTone } from '../types'

const PALETTES: Record<
  CoverTone,
  { field: string; ink: string; muted: string; foil: string; edge: string }
> = {
  oxblood: {
    field: '#361918',
    ink: '#f6efe4',
    muted: '#d6bfb4',
    foil: 'rgba(246, 239, 228, 0.2)',
    edge: '#d8cfc0',
  },
  navy: {
    field: '#151e2c',
    ink: '#f3efe6',
    muted: '#b9c4d6',
    foil: 'rgba(243, 239, 230, 0.2)',
    edge: '#d8cfc0',
  },
  slate: {
    field: '#1d1d1c',
    ink: '#f3efe6',
    muted: '#bcb7ad',
    foil: 'rgba(243, 239, 230, 0.2)',
    edge: '#d8cfc0',
  },
  forest: {
    field: '#162b21',
    ink: '#f4efe5',
    muted: '#b7c8bc',
    foil: 'rgba(244, 239, 229, 0.2)',
    edge: '#d8cfc0',
  },
  ochre: {
    field: '#382716',
    ink: '#f7f0e2',
    muted: '#dac6ac',
    foil: 'rgba(247, 240, 226, 0.2)',
    edge: '#d8cfc0',
  },
}

function CenterEmblem({ bookId, color }: { bookId?: string; color: string }) {
  if (bookId === 'crime-and-punishment') {
    return (
      <svg viewBox="0 0 24 20" className="h-3.5 w-4 shrink-0" fill="none" aria-hidden="true">
        <path
          d="M12 3.5V16.5M6 7H18M9 16.5H15"
          stroke={color}
          strokeWidth="1.2"
          strokeLinecap="round"
        />
        <path
          d="M6 7L4.5 11.5H7.5L6 7ZM18 7L16.5 11.5H19.5L18 7Z"
          stroke={color}
          strokeWidth="1.1"
          strokeLinejoin="round"
        />
      </svg>
    )
  }
  if (bookId === 'dorian-gray') {
    return (
      <svg viewBox="0 0 24 20" className="h-3.5 w-4 shrink-0" fill="none" aria-hidden="true">
        <rect x="6.5" y="3" width="11" height="14" rx="1" stroke={color} strokeWidth="1.2" />
        <ellipse cx="12" cy="10" rx="2.7" ry="4" stroke={color} strokeWidth="1.15" />
      </svg>
    )
  }
  if (bookId === 'frankenstein') {
    return (
      <svg viewBox="0 0 24 20" className="h-3.5 w-4 shrink-0" fill="none" aria-hidden="true">
        <path
          d="M3.5 16L9 6.5L12.5 12L15.5 8L20.5 16H3.5Z"
          stroke={color}
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        <circle cx="16.5" cy="4.8" r="1.1" fill={color} />
      </svg>
    )
  }
  if (bookId === 'white-nights') {
    return (
      <svg viewBox="0 0 24 20" className="h-3.5 w-4 shrink-0" fill="none" aria-hidden="true">
        <circle cx="12" cy="6" r="2.2" stroke={color} strokeWidth="1.25" />
        <path
          d="M3 14.5C7 9.5 17 9.5 21 14.5"
          stroke={color}
          strokeWidth="1.25"
          strokeLinecap="round"
        />
        <path d="M5 17.5H19" stroke={color} strokeWidth="1.1" strokeLinecap="round" />
      </svg>
    )
  }
  if (bookId === 'pride-and-prejudice') {
    return (
      <svg viewBox="0 0 24 20" className="h-3.5 w-4 shrink-0" fill="none" aria-hidden="true">
        <path
          d="M4 16C8.5 13.5 10.5 9.5 12 3.5C13.5 9.5 15.5 13.5 20 16"
          stroke={color}
          strokeWidth="1.25"
          strokeLinecap="round"
        />
        <circle cx="12" cy="13.5" r="1.8" stroke={color} strokeWidth="1.2" />
      </svg>
    )
  }
  if (bookId === 'alice-in-wonderland') {
    return (
      <svg viewBox="0 0 24 20" className="h-3.5 w-4 shrink-0" fill="none" aria-hidden="true">
        <circle cx="12" cy="6.5" r="3" stroke={color} strokeWidth="1.25" />
        <path d="M10 9.5L8.5 16.5H15.5L14 9.5" stroke={color} strokeWidth="1.25" />
      </svg>
    )
  }
  if (bookId === 'sherlock-holmes') {
    return (
      <svg viewBox="0 0 24 20" className="h-3.5 w-4 shrink-0" fill="none" aria-hidden="true">
        <circle cx="10.5" cy="8.5" r="4.2" stroke={color} strokeWidth="1.25" />
        <path d="M13.8 11.8L18.5 16.5" stroke={color} strokeWidth="1.4" strokeLinecap="round" />
      </svg>
    )
  }
  if (bookId === 'romeo-and-juliet') {
    return (
      <svg viewBox="0 0 24 20" className="h-3.5 w-4 shrink-0" fill="none" aria-hidden="true">
        <path
          d="M6.5 16.5V9C6.5 5.9 9 3.5 12 3.5C15 3.5 17.5 5.9 17.5 9V16.5"
          stroke={color}
          strokeWidth="1.25"
        />
        <path d="M12 6.5V15M9 10.5H15" stroke={color} strokeWidth="1.2" strokeLinecap="round" />
      </svg>
    )
  }
  if (bookId === 'the-great-gatsby') {
    return (
      <svg viewBox="0 0 24 20" className="h-3.5 w-4 shrink-0" fill="none" aria-hidden="true">
        <circle cx="12" cy="7.5" r="2.2" fill={color} />
        <path
          d="M12 11.5L5.5 16.5M12 11.5V16.5M12 11.5L18.5 16.5"
          stroke={color}
          strokeWidth="1.2"
          strokeLinecap="round"
        />
      </svg>
    )
  }
  if (bookId === 'the-awakening') {
    return (
      <svg viewBox="0 0 24 20" className="h-3.5 w-4 shrink-0" fill="none" aria-hidden="true">
        <circle cx="12" cy="8" r="2.4" stroke={color} strokeWidth="1.2" />
        <path
          d="M3.5 13C6.5 11.2 9 11.2 12 13C15 14.8 17.5 14.8 20.5 13"
          stroke={color}
          strokeWidth="1.2"
          strokeLinecap="round"
        />
        <path
          d="M5 16.2C7.5 14.8 9.5 14.8 12 16.2C14.5 17.6 16.5 17.6 19 16.2"
          stroke={color}
          strokeWidth="1.1"
          strokeLinecap="round"
        />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 24 20" className="h-3.5 w-4 shrink-0" fill="none" aria-hidden="true">
      <path
        d="M4 5.5C7 4.5 10 5 12 6.5C14 5 17 4.5 20 5.5V15.5C17 14.5 14 15 12 16.5C10 15 7 14.5 4 15.5V5.5Z"
        stroke={color}
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path d="M12 6.5V16.5" stroke={color} strokeWidth="1.1" />
    </svg>
  )
}

interface Props {
  bookId?: string
  title: string
  author: string
  cover?: CoverTone
  edition?: number
  size?: 'sm' | 'md'
}

export default function BookCover({
  bookId,
  title,
  author,
  cover = 'slate',
  edition,
  size = 'md',
}: Props) {
  const p = PALETTES[cover] ?? PALETTES.slate

  if (size === 'sm') {
    return (
      <div
        aria-hidden="true"
        className="relative flex h-20 w-14 shrink-0 overflow-hidden rounded-l-[2px] rounded-r-[4px] border border-white/12 text-center"
        style={{
          backgroundColor: p.field,
          color: p.ink,
          boxShadow: '0 6px 14px -6px rgba(0, 0, 0, 0.45)',
        }}
      >
        <span className="pointer-events-none absolute inset-y-0 left-[4px] w-px bg-black/35" />
        <span className="pointer-events-none absolute inset-y-0 left-[5px] w-px bg-white/8" />
        <span
          className="pointer-events-none absolute inset-y-0.5 right-0 w-[2px] opacity-65"
          style={{ backgroundColor: p.edge }}
        />

        <div
          className="relative my-1 ml-[7px] mr-[4px] flex flex-1 flex-col items-center justify-between rounded-[1px] border px-1 py-1.5"
          style={{ borderColor: p.foil }}
        >
          <CenterEmblem bookId={bookId} color={p.muted} />
          <p className="font-editorial line-clamp-2 text-[8.5px] font-medium leading-[1.12]">
            {title}
          </p>
        </div>
      </div>
    )
  }

  const titleSize =
    title.length > 26
      ? 'text-[10px] leading-[1.15]'
      : title.length > 16
        ? 'text-[11px] leading-[1.15]'
        : 'text-[12.5px] leading-[1.15]'

  const edLabel =
    edition !== undefined ? `No. ${String(edition).padStart(2, '0')}` : 'Marginalia'

  return (
    <div
      aria-hidden="true"
      className="relative flex h-36 w-24 shrink-0 overflow-hidden rounded-l-[3px] rounded-r-[5px] border border-white/12 text-center"
      style={{
        backgroundColor: p.field,
        color: p.ink,
        boxShadow:
          '0 14px 26px -12px rgba(0, 0, 0, 0.55), 0 3px 8px -3px rgba(0, 0, 0, 0.3)',
      }}
    >
      {/* Subtle spine hinge groove */}
      <span className="pointer-events-none absolute inset-y-0 left-[7px] w-px bg-black/40" />
      <span className="pointer-events-none absolute inset-y-0 left-[8px] w-px bg-white/8" />
      {/* Trimmed paper fore-edge */}
      <span
        className="pointer-events-none absolute inset-y-[2px] right-0 w-[2px] opacity-65"
        style={{ backgroundColor: p.edge }}
      />

      {/* Recessed inner cloth frame */}
      <div
        className="relative my-[5px] ml-[11px] mr-[5px] flex flex-1 flex-col items-center justify-between rounded-[2px] border px-1.5 py-2.5"
        style={{ borderColor: p.foil }}
      >
        <p
          className="line-clamp-2 max-w-[4.4rem] text-[8px] font-medium leading-[1.25]"
          style={{ color: p.muted }}
        >
          {author}
        </p>

        <div className="my-auto flex flex-col items-center gap-1.5">
          <CenterEmblem bookId={bookId} color={p.muted} />
          <span className="h-px w-5 opacity-30" style={{ backgroundColor: p.muted }} />
          <p className={`font-editorial line-clamp-3 font-medium ${titleSize}`}>{title}</p>
        </div>

        <span
          className="text-[7px] font-medium tabular-nums opacity-85"
          style={{ color: p.muted }}
        >
          {edLabel}
        </span>
      </div>
    </div>
  )
}
