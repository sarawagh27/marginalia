import type { BookCover as CoverTone } from '../../types'
import { appBaseUrl } from '../../lib/app/routes'

const PALETTES: Record<
  CoverTone,
  { field: string; band: string; bandInk: string; ink: string; muted: string; edge: string }
> = {
  oxblood: {
    field: '#2d1615',
    band: '#f5efe4',
    bandInk: '#2d1615',
    ink: '#f7f1e6',
    muted: '#d8c3b8',
    edge: '#dfd6c5',
  },
  navy: {
    field: '#121822',
    band: '#f3efe6',
    bandInk: '#121822',
    ink: '#f5f2eb',
    muted: '#bcc6d6',
    edge: '#dfd6c5',
  },
  slate: {
    field: '#161616',
    band: '#f4efe6',
    bandInk: '#161616',
    ink: '#f5f2eb',
    muted: '#bdb8ae',
    edge: '#dfd6c5',
  },
  forest: {
    field: '#13241c',
    band: '#f4efe6',
    bandInk: '#13241c',
    ink: '#f5f2ea',
    muted: '#bac9be',
    edge: '#dfd6c5',
  },
  ochre: {
    field: '#2c1f12',
    band: '#f6efe2',
    bandInk: '#2c1f12',
    ink: '#f9f2e4',
    muted: '#dccab2',
    edge: '#dfd6c5',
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

const ILLUSTRATED_COVERS = new Set([
  'white-nights',
  'pride-and-prejudice',
  'frankenstein',
  'dorian-gray',
  'romeo-and-juliet',
  'crime-and-punishment',
  'alice-in-wonderland',
  'sherlock-holmes',
  'the-great-gatsby',
  'the-awakening',
])

interface Props {
  bookId?: string
  title: string
  author: string
  cover?: CoverTone
  edition?: number
  size?: 'sm' | 'md' | 'lg'
  ribbon?: boolean
}

function BookmarkRibbon() {
  return (
    <svg
      viewBox="0 0 14 20"
      aria-hidden="true"
      className="pointer-events-none absolute -bottom-2 right-3.5 z-0 h-4 w-3 drop-shadow-sm"
    >
      <path d="M1 0H13V19L7 14.2L1 19V0Z" fill="var(--accent)" />
    </svg>
  )
}

export default function BookCover({
  bookId,
  title,
  author,
  cover = 'slate',
  edition,
  size = 'md',
  ribbon = false,
}: Props) {
  const p = PALETTES[cover] ?? PALETTES.slate

  if (size === 'sm') {
    return (
      <div
        aria-hidden="true"
        className="relative flex h-20 w-14 shrink-0 flex-col overflow-hidden rounded-l-[2px] rounded-r-[4px] border border-white/12 text-center"
        style={{
          backgroundColor: p.field,
          color: p.ink,
          boxShadow: '0 6px 14px -6px rgba(0, 0, 0, 0.45)',
        }}
      >
        <span className="pointer-events-none absolute inset-y-0 left-[4px] z-10 w-px bg-black/35" />
        <span className="pointer-events-none absolute inset-y-0 left-[5px] z-10 w-px bg-white/8" />
        <span
          className="pointer-events-none absolute inset-y-0.5 right-0 z-10 w-[2px] opacity-65"
          style={{ backgroundColor: p.edge }}
        />

        <div className="flex flex-1 items-center justify-center pl-1.5 pr-1">
          <p className="line-clamp-2 text-[7px] font-medium leading-tight opacity-90">{author}</p>
        </div>
        <div
          className="flex h-3.5 items-center justify-center"
          style={{ backgroundColor: p.band, color: p.bandInk }}
        >
          <CenterEmblem bookId={bookId} color={p.bandInk} />
        </div>
        <div className="flex flex-1 items-center justify-center pl-1.5 pr-1">
          <p className="font-editorial line-clamp-2 text-[8.5px] font-medium leading-tight">
            {title}
          </p>
        </div>
      </div>
    )
  }

  if ((size === 'lg' || size === 'md') && bookId && ILLUSTRATED_COVERS.has(bookId)) {
    const base = appBaseUrl()
    const isLg = size === 'lg'
    const artTitleSize = isLg
      ? title.length > 24
        ? 'text-[13px] leading-[1.14]'
        : title.length > 16
          ? 'text-[14px] leading-[1.14]'
          : 'text-[15.5px] leading-[1.14]'
      : title.length > 24
        ? 'text-[9.5px] leading-[1.12]'
        : title.length > 15
          ? 'text-[10.5px] leading-[1.12]'
          : 'text-[11.5px] leading-[1.12]'

    return (
      <div aria-hidden="true" className="relative shrink-0 cr-cover-lift">
        {ribbon && <BookmarkRibbon />}
        <div
          className={`relative z-10 flex flex-col justify-between overflow-hidden border border-white/14 text-center ${
            isLg
              ? 'aspect-[2/3] w-full max-w-[10.5rem] rounded-l-[3px] rounded-r-[7px]'
              : 'h-36 w-24 rounded-l-[3px] rounded-r-[5px]'
          }`}
          style={{
            backgroundColor: p.field,
            color: p.ink,
            boxShadow: isLg
              ? '0 20px 36px -16px rgba(0, 0, 0, 0.58), 0 6px 12px -6px rgba(0, 0, 0, 0.35)'
              : '0 14px 26px -12px rgba(0, 0, 0, 0.55), 0 3px 8px -3px rgba(0, 0, 0, 0.3)',
          }}
        >
          <img
            src={`${base}covers/${bookId}.webp`}
            alt=""
            loading="lazy"
            decoding="async"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover"
          />

          {/* Soft spine cylinder shading, hover sheen & hinge groove */}
          <span
            className={`pointer-events-none absolute inset-y-0 left-0 z-10 ${isLg ? 'w-4' : 'w-2.5'}`}
            style={{
              background:
                'linear-gradient(to right, rgba(0,0,0,0.34) 0%, rgba(255,255,255,0.08) 42%, rgba(0,0,0,0) 100%)',
            }}
          />
          <span
            className="pointer-events-none absolute inset-y-0 left-1 z-10 w-3 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
            style={{
              background:
                'linear-gradient(to right, rgba(255,255,255,0.16), rgba(255,255,255,0))',
            }}
          />
          <span
            className={`pointer-events-none absolute inset-y-0 z-10 w-px bg-black/45 ${
              isLg ? 'left-[8px]' : 'left-[5px]'
            }`}
          />
          <span
            className={`pointer-events-none absolute inset-y-0 z-10 w-px bg-white/12 ${
              isLg ? 'left-[9px]' : 'left-[6px]'
            }`}
          />

          {/* Trimmed archival paper fore-edge */}
          <span
            className={`pointer-events-none absolute right-0 z-10 opacity-75 ${
              isLg ? 'inset-y-[3px] w-[3px]' : 'inset-y-[2px] w-[2px]'
            }`}
            style={{ backgroundColor: p.edge }}
          />

          {/* Upper negative space: Author */}
          <div
            className={`relative z-10 bg-gradient-to-b from-black/30 to-transparent ${
              isLg ? 'px-4 pt-4 pb-3' : 'px-2.5 pt-2 pb-1.5'
            }`}
          >
            <p
              className={`line-clamp-1 font-medium leading-tight drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)] ${
                isLg ? 'text-[10px]' : 'text-[7.5px]'
              }`}
              style={{ color: p.muted }}
            >
              {author}
            </p>
          </div>

          {/* Lower negative space: Title + Edition */}
          <div
            className={`relative z-10 flex flex-col items-center bg-gradient-to-t from-black/55 via-black/20 to-transparent ${
              isLg ? 'gap-1 px-3.5 pb-3.5 pt-6' : 'gap-0.5 px-2 pb-1.5 pt-4'
            }`}
          >
            <p
              className={`font-editorial line-clamp-2 font-medium drop-shadow-[0_1px_3px_rgba(0,0,0,0.8)] ${artTitleSize}`}
              style={{ color: p.ink }}
            >
              {title}
            </p>
            {edition !== undefined && (
              <span
                className={`font-medium tabular-nums opacity-85 ${isLg ? 'text-[8px]' : 'text-[6.5px]'}`}
                style={{ color: p.muted }}
              >
                No. {String(edition).padStart(2, '0')}
              </span>
            )}
          </div>
        </div>
      </div>
    )
  }

  const titleSize =
    title.length > 26
      ? 'text-[9.5px] leading-[1.14]'
      : title.length > 16
        ? 'text-[10.5px] leading-[1.14]'
        : 'text-[12px] leading-[1.14]'

  const edLabel =
    edition !== undefined ? `No. ${String(edition).padStart(2, '0')}` : 'Marginalia'

  return (
    <div aria-hidden="true" className="relative shrink-0 cr-cover-lift">
      {ribbon && <BookmarkRibbon />}
      <div
        className="relative z-10 flex h-36 w-24 flex-col overflow-hidden rounded-l-[3px] rounded-r-[5px] border border-white/12 text-center"
        style={{
          backgroundColor: p.field,
          color: p.ink,
          boxShadow:
            '0 14px 26px -12px rgba(0, 0, 0, 0.55), 0 3px 8px -3px rgba(0, 0, 0, 0.3)',
        }}
      >
        {/* Subtle spine hinge groove */}
        <span className="pointer-events-none absolute inset-y-0 left-[6px] z-10 w-px bg-black/35" />
        <span className="pointer-events-none absolute inset-y-0 left-[7px] z-10 w-px bg-white/8" />
        <span
          className="pointer-events-none absolute inset-y-0 left-1 z-10 w-3 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
          style={{
            background:
              'linear-gradient(to right, rgba(255,255,255,0.14), rgba(255,255,255,0))',
          }}
        />
        {/* Trimmed paper fore-edge */}
        <span
          className="pointer-events-none absolute inset-y-[2px] right-0 z-10 w-[2px] opacity-65"
          style={{ backgroundColor: p.edge }}
        />

        {/* Top half: Author centered with calm breathing room */}
        <div className="flex flex-1 items-center justify-center pl-3 pr-2.5 pt-1">
          <p className="line-clamp-2 max-w-[4.35rem] text-[8.5px] font-medium leading-[1.25] opacity-95">
            {author}
          </p>
        </div>

        {/* Center horizontal cream band with clean emblem and delicate flanking rules */}
        <div
          className="flex h-5 items-center justify-center gap-2 px-2"
          style={{ backgroundColor: p.band, color: p.bandInk }}
        >
          <span className="h-px w-3 opacity-30" style={{ backgroundColor: p.bandInk }} />
          <CenterEmblem bookId={bookId} color={p.bandInk} />
          <span className="h-px w-3 opacity-30" style={{ backgroundColor: p.bandInk }} />
        </div>

        {/* Bottom half: Title centered + quiet edition marker */}
        <div className="flex flex-1 flex-col items-center justify-between pb-1.5 pl-3 pr-2.5 pt-2">
          <p className={`font-editorial my-auto line-clamp-3 font-medium ${titleSize}`}>{title}</p>
          <span
            className="text-[6.5px] font-semibold tabular-nums"
            style={{ color: p.muted }}
          >
            {edLabel}
          </span>
        </div>
      </div>
    </div>
  )
}
