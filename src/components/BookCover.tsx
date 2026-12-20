import type { BookCover as CoverTone } from '../types'

const PALETTES: Record<CoverTone, { field: string; band: string; bandInk: string; ink: string; muted: string }> = {
  oxblood: {
    field: '#2d1615',
    band: '#f5efe4',
    bandInk: '#2d1615',
    ink: '#f7f1e6',
    muted: '#d8c3b8',
  },
  navy: {
    field: '#121822',
    band: '#f3efe6',
    bandInk: '#121822',
    ink: '#f5f2eb',
    muted: '#bcc6d6',
  },
  slate: {
    field: '#141414',
    band: '#f4efe6',
    bandInk: '#141414',
    ink: '#f5f2eb',
    muted: '#bdb8ae',
  },
  forest: {
    field: '#13241c',
    band: '#f4efe6',
    bandInk: '#13241c',
    ink: '#f5f2ea',
    muted: '#bac9be',
  },
  ochre: {
    field: '#2c1f12',
    band: '#f6efe2',
    bandInk: '#2c1f12',
    ink: '#f9f2e4',
    muted: '#dccab2',
  },
}

function CenterEmblem({ bookId, color }: { bookId?: string; color: string }) {
  if (bookId === 'crime-and-punishment') {
    return (
      <svg viewBox="0 0 24 20" className="h-3.5 w-4 shrink-0" fill="none" aria-hidden="true">
        <path d="M12 3.5V16.5M6 7H18M9 16.5H15" stroke={color} strokeWidth="1.2" strokeLinecap="round" />
        <path d="M6 7L4.5 11.5H7.5L6 7ZM18 7L16.5 11.5H19.5L18 7Z" stroke={color} strokeWidth="1.1" strokeLinejoin="round" />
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
        <path d="M3.5 16L9 6.5L12.5 12L15.5 8L20.5 16H3.5Z" stroke={color} strokeWidth="1.2" strokeLinejoin="round" />
        <circle cx="16.5" cy="4.8" r="1.1" fill={color} />
      </svg>
    )
  }
  if (bookId === 'white-nights') {
    return (
      <svg viewBox="0 0 24 20" className="h-3.5 w-4 shrink-0" fill="none" aria-hidden="true">
        <circle cx="12" cy="6" r="2.2" stroke={color} strokeWidth="1.25" />
        <path d="M3 14.5C7 9.5 17 9.5 21 14.5" stroke={color} strokeWidth="1.25" strokeLinecap="round" />
        <path d="M5 17.5H19" stroke={color} strokeWidth="1.1" strokeLinecap="round" />
      </svg>
    )
  }
  if (bookId === 'pride-and-prejudice') {
    return (
      <svg viewBox="0 0 24 20" className="h-3.5 w-4 shrink-0" fill="none" aria-hidden="true">
        <path d="M4 16C8.5 13.5 10.5 9.5 12 3.5C13.5 9.5 15.5 13.5 20 16" stroke={color} strokeWidth="1.25" strokeLinecap="round" />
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
        <path d="M6.5 16.5V9C6.5 5.9 9 3.5 12 3.5C15 3.5 17.5 5.9 17.5 9V16.5" stroke={color} strokeWidth="1.25" />
        <path d="M12 6.5V15M9 10.5H15" stroke={color} strokeWidth="1.2" strokeLinecap="round" />
      </svg>
    )
  }
  if (bookId === 'the-great-gatsby') {
    return (
      <svg viewBox="0 0 24 20" className="h-3.5 w-4 shrink-0" fill="none" aria-hidden="true">
        <circle cx="12" cy="7.5" r="2.2" fill={color} />
        <path d="M12 11.5L5.5 16.5M12 11.5V16.5M12 11.5L18.5 16.5" stroke={color} strokeWidth="1.2" strokeLinecap="round" />
      </svg>
    )
  }
  if (bookId === 'the-awakening') {
    return (
      <svg viewBox="0 0 24 20" className="h-3.5 w-4 shrink-0" fill="none" aria-hidden="true">
        <circle cx="12" cy="8" r="2.4" stroke={color} strokeWidth="1.2" />
        <path d="M3.5 13C6.5 11.2 9 11.2 12 13C15 14.8 17.5 14.8 20.5 13" stroke={color} strokeWidth="1.2" strokeLinecap="round" />
        <path d="M5 16.2C7.5 14.8 9.5 14.8 12 16.2C14.5 17.6 16.5 17.6 19 16.2" stroke={color} strokeWidth="1.1" strokeLinecap="round" />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 24 20" className="h-3.5 w-4 shrink-0" fill="none" aria-hidden="true">
      <path d="M4 5.5C7 4.5 10 5 12 6.5C14 5 17 4.5 20 5.5V15.5C17 14.5 14 15 12 16.5C10 15 7 14.5 4 15.5V5.5Z" stroke={color} strokeWidth="1.2" strokeLinejoin="round" />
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
        className="flex h-20 w-14 shrink-0 flex-col overflow-hidden rounded-l-[2px] rounded-r-[4px] border border-black/25 border-r-2 border-r-page-edge text-center"
        style={{
          backgroundColor: p.field,
          color: p.ink,
          boxShadow:
            'inset 3px 0 5px -2px rgba(255,255,255,0.2), inset -2px 0 3px -1px rgba(0,0,0,0.4), 0 4px 10px -4px rgba(20,16,12,0.35)',
        }}
      >
        <div className="flex flex-1 items-center justify-center px-1">
          <p className="line-clamp-2 text-[7px] font-medium leading-tight opacity-90">{author}</p>
        </div>
        <div
          className="flex h-3.5 items-center justify-center"
          style={{ backgroundColor: p.band, color: p.bandInk }}
        >
          <CenterEmblem bookId={bookId} color={p.bandInk} />
        </div>
        <div className="flex flex-1 items-center justify-center px-1">
          <p className="font-editorial line-clamp-2 text-[8.5px] font-medium leading-tight">
            {title}
          </p>
        </div>
      </div>
    )
  }

  const titleSize =
    title.length > 26
      ? 'text-[9.5px] leading-[1.12]'
      : title.length > 16
        ? 'text-[10.5px] leading-[1.14]'
        : 'text-[12px] leading-[1.14]'

  const edLabel =
    edition !== undefined ? `No. ${String(edition).padStart(2, '0')}` : 'Marginalia'

  return (
    <div
      aria-hidden="true"
      className="flex h-36 w-24 shrink-0 flex-col overflow-hidden rounded-l-[2px] rounded-r-[5px] border border-black/25 border-r-2 border-r-page-edge text-center"
      style={{
        backgroundColor: p.field,
        color: p.ink,
        boxShadow:
          'inset 4px 0 7px -3px rgba(255,255,255,0.22), inset -2px 0 4px -2px rgba(0,0,0,0.45), 0 8px 18px -8px rgba(20,16,12,0.45)',
      }}
    >
      {/* Top half: Author centered with calm breathing room */}
      <div className="flex flex-1 items-center justify-center px-2.5 pt-1">
        <p className="line-clamp-2 max-w-[4.35rem] text-[8.5px] font-medium leading-[1.25] tracking-[0.01em] opacity-95">
          {author}
        </p>
      </div>

      {/* Center horizontal cream band */}
      <div
        className="flex h-5 items-center justify-center gap-1 px-1"
        style={{ backgroundColor: p.band, color: p.bandInk }}
      >
        <span className="text-[4.5px] font-semibold">Marginalia</span>
        <CenterEmblem bookId={bookId} color={p.bandInk} />
        <span className="text-[4.5px] font-semibold">Editions</span>
      </div>

      {/* Bottom half: Title centered + quiet edition marker */}
      <div className="flex flex-1 flex-col items-center justify-between px-2 pb-1.5 pt-2">
        <p className={`font-editorial my-auto line-clamp-3 font-medium ${titleSize}`}>{title}</p>
        <span
          className="text-[6.5px] font-semibold tabular-nums"
          style={{ color: p.muted }}
        >
          {edLabel}
        </span>
      </div>
    </div>
  )
}
