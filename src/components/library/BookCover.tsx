import type { BookCover as CoverTone } from '../../types'
import { appBaseUrl } from '../../lib/sync/routes'
import SpineColophon from '../intro/SpineColophon'
import { HARDCOVER_PALETTES } from '../intro/hardcoverPalettes'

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

interface Props {
  bookId?: string
  title: string
  author: string
  year?: number | string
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
      className="pointer-events-none absolute -bottom-3 right-3.5 z-0 h-5 w-3.5 drop-shadow-sm"
    >
      <path d="M1 0H13V19L7 14.2L1 19V0Z" fill="var(--accent)" />
    </svg>
  )
}

export default function BookCover({
  bookId,
  title,
  author,
  year,
  cover = 'slate',
  edition,
  size = 'md',
  ribbon = false,
}: Props) {
  const p = PALETTES[cover] ?? PALETTES.slate
  const collectorSpec = bookId ? HARDCOVER_PALETTES[bookId] : undefined

  if (bookId && collectorSpec) {
    const base = appBaseUrl()
    const isLg = size === 'lg'
    const isSm = size === 'sm'
    const embossShadow = collectorSpec.darkCoverInk
      ? '0 1px 0 rgba(255, 255, 255, 0.28)'
      : '0 1px 2px rgba(0, 0, 0, 0.45)'
    const artTitleSize = isLg
      ? title.length > 18
        ? 'text-[12.5px] leading-[1.05]'
        : 'text-[15px] leading-[1.04]'
      : isSm
        ? title.length > 18
          ? 'text-[5.5px] leading-[1.05]'
          : 'text-[6.5px] leading-[1.05]'
        : title.length > 18
          ? 'text-[8.5px] leading-[1.05]'
          : 'text-[10.5px] leading-[1.04]'

    return (
      <div aria-hidden="true" className="relative shrink-0 self-start cr-cover-lift">
        {ribbon && <BookmarkRibbon />}
        <div
          className={`relative z-10 flex flex-col justify-between overflow-hidden text-center ${
            isLg
              ? 'aspect-[2/3] w-full max-w-[10.5rem] rounded-l-[2px] rounded-r-[5px]'
              : isSm
                ? 'aspect-[2/3] w-14 rounded-l-[2px] rounded-r-[3px]'
                : 'h-36 w-24 rounded-l-[2px] rounded-r-[4px]'
          }`}
          style={{
            backgroundColor: collectorSpec.color,
            color: collectorSpec.coverInk,
            boxShadow: isLg
              ? '0 20px 36px -16px rgba(0, 0, 0, 0.58), 0 6px 12px -6px rgba(0, 0, 0, 0.35)'
              : isSm
                ? '0 8px 16px -6px rgba(0, 0, 0, 0.48)'
                : '0 14px 26px -12px rgba(0, 0, 0, 0.55), 0 3px 8px -3px rgba(0, 0, 0, 0.3)',
          }}
        >
          <img
            src={`${base}covers/shelf/${encodeURIComponent(bookId)}.webp`}
            alt=""
            loading={isSm ? 'eager' : 'lazy'}
            decoding="async"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center select-none"
          />

          {/* Matte cloth grain */}
          <span
            aria-hidden="true"
            className="press-cloth-grain pointer-events-none absolute inset-0 opacity-[0.07] mix-blend-overlay"
          />

          {/* French groove cover hinge crease & studio top-down lighting */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10"
            style={{
              background: isSm
                ? 'linear-gradient(90deg, rgba(0,0,0,0.3) 0, rgba(255,255,255,0.14) 1.5px, rgba(0,0,0,0.22) 4px, transparent 9px)'
                : 'linear-gradient(90deg, rgba(0,0,0,0.3) 0, rgba(255,255,255,0.16) 2px, rgba(0,0,0,0.1) 5px, rgba(0,0,0,0.26) 6px, transparent 13px), linear-gradient(180deg, rgba(255,255,255,0.08) 0%, transparent 18%, transparent 82%, rgba(0,0,0,0.16) 100%)',
            }}
          />

          {/* Subtle hover light sweep */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-1 z-10 w-3 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
            style={{
              background:
                'linear-gradient(to right, rgba(255,255,255,0.16), rgba(255,255,255,0))',
            }}
          />

          {/* Flush top-right foil colophon tab matching showcase */}
          {!isSm && (
            <span
              aria-hidden="true"
              style={{
                background: collectorSpec.tabBg,
                color: collectorSpec.tabInk,
              }}
              className={`pointer-events-none absolute right-0 top-0 z-10 flex items-center justify-center shadow-sm ${
                isLg ? 'h-4 w-4' : 'h-3 w-3'
              }`}
            >
              <SpineColophon className={isLg ? 'h-2.5 w-2.5' : 'h-2 w-2'} />
            </span>
          )}

          {/* Centered foil-stamped title, year rule, and author inside cartouche margins */}
          <div
            style={{ textShadow: embossShadow }}
            className={`pointer-events-none relative z-10 flex h-full flex-col items-center justify-between text-center ${
              isLg
                ? 'px-[12%] pb-[10%] pt-[11%]'
                : isSm
                  ? 'px-[12%] pb-[9.5%] pt-[11%]'
                  : 'px-[12%] pb-[10%] pt-[11%]'
            }`}
          >
            <div className="flex flex-col items-center">
              <p className={`font-press-serif line-clamp-2 tracking-[-0.015em] ${artTitleSize}`}>
                {title}
              </p>
              {!isSm && year !== undefined && (
                <div className={`flex items-center gap-1 opacity-75 ${isLg ? 'mt-1' : 'mt-0.5'}`}>
                  <span
                    aria-hidden="true"
                    style={{ background: collectorSpec.coverInk }}
                    className={isLg ? 'h-px w-2.5' : 'h-px w-1.5'}
                  />
                  <span
                    className={`font-press-mono tracking-[0.12em] ${
                      isLg ? 'text-[6.5px]' : 'text-[4.8px]'
                    }`}
                  >
                    {year}
                  </span>
                  <span
                    aria-hidden="true"
                    style={{ background: collectorSpec.coverInk }}
                    className={isLg ? 'h-px w-2.5' : 'h-px w-1.5'}
                  />
                </div>
              )}
            </div>

            <p
              className={`font-press-mono line-clamp-1 uppercase opacity-90 ${
                author.length > 17 && !isLg ? 'tracking-[0.03em]' : 'tracking-[0.14em]'
              } ${
                isLg ? 'text-[7.5px]' : isSm ? 'text-[4px]' : 'text-[5.2px]'
              }`}
            >
              {isSm ? author.split(' ').at(-1) : author}
            </p>
          </div>
        </div>
      </div>
    )
  }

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

  const titleSize =
    title.length > 26
      ? 'text-[9.5px] leading-[1.14]'
      : title.length > 16
        ? 'text-[10.5px] leading-[1.14]'
        : 'text-[12px] leading-[1.14]'

  const edLabel =
    edition !== undefined ? `No. ${String(edition).padStart(2, '0')}` : 'Marginalia'

  return (
    <div aria-hidden="true" className="relative shrink-0 self-start cr-cover-lift">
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
