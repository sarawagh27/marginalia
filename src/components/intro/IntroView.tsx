import { startTransition, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react'
import type { BookMeta, Chapter } from '../../types'
import type { Theme } from '../../lib/sync/storage'
import HardcoverArtwork from './HardcoverArtwork'
import LowerEditorialShowcase, { type SpecimenExcerpt } from './LowerEditorialShowcase'
import OpenBookSpread from './OpenBookSpread'
import { isSceneBreak } from '../../lib/reader/literaryGuide'
import SpineColophon from './SpineColophon'
import { HARDCOVER_PALETTES as SPINES, type SpreadPage } from './hardcoverPalettes'

interface Props {
  books: BookMeta[]
  theme: Theme
  onChangeTheme: (theme: Theme) => void
  onOpenLibrary: () => void
  onStartBook: (bookId: string) => void
  onOpenAbout: () => void
}

const COVER_WIDTH = 248
const OPEN_SLOT_PAD = 38
const CLOSED_SLOT_PAD = 18
const DEFAULT_BOOK_ID = 'pride-and-prejudice'

// Left to right along the shelf: brightest books around the middle, where it opens, and dark spines
// set against light ones. Books not listed here go last.
const SHELF_ORDER = [
  'hamlet',
  'wuthering-heights',
  'the-metamorphosis',
  'macbeth',
  'sherlock-holmes',
  'jane-eyre',
  'alice-in-wonderland',
  'crime-and-punishment',
  'pride-and-prejudice',
  'white-nights',
  'romeo-and-juliet',
  'the-great-gatsby',
  'the-awakening',
  'dorian-gray',
  'frankenstein',
  'great-expectations',
  'the-odyssey',
  'dracula',
  'the-brothers-karamazov',
  'notes-from-underground',
]
const shelfPlace = (id: string) => (SHELF_ORDER.indexOf(id) + SHELF_ORDER.length + 1) % (SHELF_ORDER.length + 1)

const ROOM_OPTIONS: { id: Theme; label: string }[] = [
  { id: 'light', label: 'Paper' },
  { id: 'sepia', label: 'Sepia' },
  { id: 'dark', label: 'Dark' },
  { id: 'midnight', label: 'Midnight' },
]

interface StageLayout {
  vw: number
  vh: number
  titleBounds: { left: number; center: number; right: number }[]
  titleTotalW: number
}

type ChapterData = Omit<Chapter, 'glossary'> & {
  glossary?: Record<string, string | { meaning?: string; definition?: string; def?: string }>
}

const sentences = (text: string) => text.match(/[^.!?]+[.!?]+["”’']*\s*|[^.!?]+$/g) ?? [text]

function extractMeaning(
  entry: string | { meaning?: string; definition?: string; def?: string } | undefined,
): string | undefined {
  if (!entry) return undefined
  return typeof entry === 'string' ? entry : (entry.meaning ?? entry.definition ?? entry.def)
}

type StageThemeMode = 'noon' | 'day' | 'night'

/** Renders the Sun (Day), tinted Circle (Noon), or Crescent (Night) glyph cleanly across states. */
function StageThemeIcon({
  mode,
  active,
  stageColor,
  stageTheme,
}: {
  mode: StageThemeMode
  active: boolean
  stageColor: string
  stageTheme: StageThemeMode
}) {
  if (mode === 'day') {
    return (
      <svg viewBox="0 0 18 18" className="h-[17px] w-[17px]" fill="none" aria-hidden="true">
        <circle
          cx="9"
          cy="9"
          r="3"
          fill={active ? 'currentColor' : 'none'}
          stroke="currentColor"
          strokeWidth="1.05"
        />
        <path
          d="M9 1.6v2M9 14.4v2M1.6 9h2M14.4 9h2M3.8 3.8l1.4 1.4M12.8 12.8l1.4 1.4M14.2 3.8l-1.4 1.4M5.2 12.8l-1.4 1.4"
          stroke="currentColor"
          strokeWidth="1.05"
          strokeLinecap="round"
        />
      </svg>
    )
  }
  if (mode === 'night') {
    return (
      <svg
        viewBox="0 0 18 18"
        className="h-[16px] w-[16px]"
        fill={active ? 'currentColor' : 'none'}
        aria-hidden="true"
      >
        <path
          d="M12.9 11.7A5.6 5.6 0 0 1 6.3 5.1a5.6 5.6 0 1 0 6.6 6.6Z"
          stroke="currentColor"
          strokeWidth="1.05"
          strokeLinejoin="round"
        />
      </svg>
    )
  }
  return (
    <span
      aria-hidden="true"
      style={{
        background:
          stageTheme === 'night'
            ? '#e8eff6'
            : `color-mix(in srgb, ${stageColor} 72%, #d8e5f2)`,
        borderColor: 'var(--stage-ink)',
      }}
      className={`h-[14px] w-[14px] rounded-full border transition-transform duration-200 ${
        active ? 'scale-105' : 'group-hover/tbtn:scale-105'
      }`}
    />
  )
}

/** Computes responsive shelf scale directly from available viewport height and width. */
function computeScale(vw: number, vh: number): number {
  const byHeight = Math.max(0.72, (vh - 266) / 372)
  const byWidth = vw < 640 ? (vw - 44) / 290 : vw < 1024 ? 1.32 : 1.72
  return Math.min(1.56, byHeight, byWidth)
}

/** Picks the first short passage in chapter one that contains a glossary word. */
function toSpecimen(id: string, data: ChapterData): SpecimenExcerpt | null {
  for (const p of data.paragraphs ?? []) {
    if (p.kind === 'stage') continue
    const parts = sentences(p.text)
    let count = 1
    while (count < parts.length && parts.slice(0, count + 1).join('').length <= 420) count++
    const text = parts.slice(0, count).join('').trim()
    for (const [term, entry] of Object.entries(data.glossary ?? {})) {
      const at = text.toLowerCase().indexOf(term.toLowerCase())
      if (at < 0) continue
      const meaning = extractMeaning(entry)
      if (!meaning) continue
      return {
        id,
        before: text.slice(0, at),
        word: text.slice(at, at + term.length),
        after: text.slice(at + term.length),
        meaning,
        plain: p.modern ? sentences(p.modern).slice(0, count).join('').trim() : '',
      }
    }
  }
  return null
}

/** Splits chapter one into balanced, unclipped pages for the open-book preview. */
function toSpreadPages(data: ChapterData): SpreadPage[] {
  const pages: SpreadPage[] = []
  const chapterTitle = data.title || 'Chapter I'
  const glossaryEntries = Object.entries(data.glossary ?? {})
  const usable = (data.paragraphs ?? []).filter((p) => p.kind !== 'stage' && p.text.trim() && !isSceneBreak(p.text))

  let bucket: string[] = []
  let bucketChars = 0
  let noteTerm: string | undefined
  let noteMeaning: string | undefined
  let notePlain: string | undefined

  const capForCurrent = () => {
    const base = pages.length === 0 ? 440 : 540
    return noteTerm ? base - 95 : base
  }

  const flush = () => {
    if (bucket.length === 0) return
    pages.push({ chapterTitle, paragraphs: bucket, noteTerm, noteMeaning, notePlain })
    bucket = []
    bucketChars = 0
    noteTerm = undefined
    noteMeaning = undefined
    notePlain = undefined
  }

  for (const p of usable.slice(0, 18)) {
    if (pages.length >= 8) break
    const chunks: string[] = []
    let current = ''
    for (const s of sentences(p.text.trim())) {
      if (current && current.length + s.length > 260) {
        chunks.push(current.trim())
        current = s
      } else {
        current += s
      }
    }
    if (current.trim()) chunks.push(current.trim())

    for (const snippet of chunks) {
      if (pages.length >= 8) break
      if (
        bucket.length > 0 &&
        (bucketChars + snippet.length > capForCurrent() || bucket.length >= 6)
      ) {
        flush()
      }
      if (pages.length >= 8) break
      bucket.push(snippet)
      bucketChars += snippet.length
      if (!noteTerm) {
        for (const [term, entry] of glossaryEntries) {
          if (snippet.toLowerCase().includes(term.toLowerCase())) {
            const m = extractMeaning(entry)
            if (m) {
              noteTerm = term
              noteMeaning = m
              notePlain = p.modern ? sentences(p.modern).slice(0, 2).join('').trim() : undefined
              break
            }
          }
        }
      }
    }
  }
  if (pages.length < 8) flush()
  return pages
}

const prefersReducedMotion = () =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

const MIN_SLOT_WIDTH =
  Math.min(...Object.values(SPINES).map((s) => s.width)) + CLOSED_SLOT_PAD

const NO_CHARACTERS: { name: string; note: string }[] = []

export default function IntroView({
  books,
  theme,
  onChangeTheme,
  onOpenLibrary,
  onStartBook,
  onOpenAbout,
}: Props) {
  const shelf = useMemo(
    () => books.filter((b) => SPINES[b.id]).sort((a, b) => shelfPlace(a.id) - shelfPlace(b.id)),
    [books],
  )
  const shelfCount = shelf.length

  // The shelf rises centred, so it opens on its middle book and stays where it landed
  const initialIdx = Math.max(0, Math.floor((shelfCount - 1) / 2))

  const [pickedIdx, setPickedIdx] = useState<number | null>(null)
  const activeIdx =
    shelfCount === 0 ? -1 : Math.max(0, Math.min(shelfCount - 1, pickedIdx ?? initialIdx))

  const [introOpened, setIntroOpened] = useState(
    () =>
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false),
  )
  const [stageTheme, setStageTheme] = useState<StageThemeMode>(() => {
    if (typeof window === 'undefined') return 'noon'
    const saved = window.localStorage.getItem('cr_stage_theme')
    return saved === 'day' || saved === 'night' || saved === 'noon' ? saved : 'noon'
  })
  const [themeTrayOpen, setThemeTrayOpen] = useState(false)
  const [catalogueOpen, setCatalogueOpen] = useState(false)
  const [spreadOpen, setSpreadOpen] = useState(false)
  const [chapterPayload, setChapterPayload] = useState<{
    id: string
    specimen: SpecimenExcerpt | null
    pages: SpreadPage[]
    recap?: string
    characters: { name: string; note: string }[]
  } | null>(null)
  const [layout, setLayout] = useState<StageLayout>(() => ({
    vw: typeof window !== 'undefined' ? window.innerWidth : 1440,
    vh: typeof window !== 'undefined' ? window.innerHeight : 900,
    titleBounds: [],
    titleTotalW: 0,
  }))

  const viewportRef = useRef<HTMLDivElement | null>(null)
  const trackRef = useRef<HTMLDivElement | null>(null)
  const titleTrackRef = useRef<HTMLDivElement | null>(null)
  const specimenRef = useRef<HTMLElement | null>(null)
  const wheelLockRef = useRef<number>(0)
  const didDragRef = useRef(false)
  const shelfInViewRef = useRef(true)
  const [openBtnHover, setOpenBtnHover] = useState(false)

  const book = activeIdx >= 0 ? shelf[activeIdx] : undefined
  const bookId = book?.id

  useEffect(() => {
    if (shelfCount === 0 || introOpened) return
    const timer = window.setTimeout(() => setIntroOpened(true), 1240)
    return () => window.clearTimeout(timer)
  }, [shelfCount, introOpened])

  // Track viewport width/height and title strip button positions cleanly via ResizeObserver.
  useEffect(() => {
    const vp = viewportRef.current
    if (!vp) return
    const measure = () => {
      const titleTrack = titleTrackRef.current
      const bounds: { left: number; center: number; right: number }[] = []
      if (titleTrack) {
        const items = titleTrack.querySelectorAll<HTMLElement>('[data-title-item]')
        items.forEach((el) =>
          bounds.push({
            left: el.offsetLeft,
            center: el.offsetLeft + el.offsetWidth / 2,
            right: el.offsetLeft + el.offsetWidth,
          }),
        )
      }
      setLayout({
        vw: vp.clientWidth,
        vh: window.innerHeight,
        titleBounds: bounds,
        titleTotalW: titleTrack?.scrollWidth ?? 0,
      })
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(vp)
    if (titleTrackRef.current) ro.observe(titleTrackRef.current)
    window.addEventListener('resize', measure)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [shelfCount])

  useEffect(() => {
    if (!bookId) return
    let stale = false
    fetch(`${import.meta.env.BASE_URL}books/${bookId}/chapter-1.json`)
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((data: ChapterData) => {
        if (stale) return
        setChapterPayload({
          id: bookId,
          specimen: toSpecimen(bookId, data),
          pages: toSpreadPages(data),
          recap: data.recap,
          characters: (data.characters ?? []).slice(0, 3),
        })
      })
      .catch(() => {
        if (!stale) {
          setChapterPayload({ id: bookId, specimen: null, pages: [], characters: [] })
        }
      })
    return () => {
      stale = true
    }
  }, [bookId])

  useEffect(() => {
    if (!catalogueOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCatalogueOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [catalogueOpen])


  const selectIndex = useCallback((idx: number) => {
    if (shelfCount === 0) return
    const clamped = Math.max(0, Math.min(shelfCount - 1, idx))
    shelfInViewRef.current = window.scrollY < 100
    setIntroOpened(true)
    setSpreadOpen(false)
    setOpenBtnHover(false)
    setPickedIdx(clamped)
  }, [shelfCount])

  const selectBookById = useCallback((id: string) => {
    const idx = shelf.findIndex((b) => b.id === id)
    if (idx >= 0) selectIndex(idx)
  }, [shelf, selectIndex])

  const openSpreadFromBelow = useCallback(() => {
    setSpreadOpen(true)
    window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
  }, [])

  // Unified live pointer drag for both the title text strip and the 3D bookshelf. Moves the two
  // tracks directly: React state here would restyle every book on each touch, even a plain scroll.
  const startDrag = (e: ReactPointerEvent) => {
    if (e.button !== 0 || spreadOpen) return
    window.getSelection()?.removeAllRanges()
    didDragRef.current = false
    const startX = e.clientX
    let dx = 0
    const slide = (el: HTMLElement | null, x: number | null) => {
      if (!el) return
      el.style.transition = x === null ? '' : 'none'
      el.style.translate = x === null ? '' : `${x}px`
    }

    const onMove = (ev: PointerEvent) => {
      dx = ev.clientX - startX
      if (Math.abs(dx) > 5) didDragRef.current = true
      if (!didDragRef.current) return
      slide(titleTrackRef.current, dx)
      slide(trackRef.current, dx * 0.55)
    }

    const finishDrag = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', finishDrag)
      window.removeEventListener('pointercancel', finishDrag)
      if (!didDragRef.current) return
      slide(titleTrackRef.current, null)
      slide(trackRef.current, null)

      if (Math.abs(dx) >= 30 && shelfCount > 0) {
        const avgStep = Math.max(150, (layout.titleTotalW / shelfCount) * 0.65)
        const count = Math.max(1, Math.round(Math.abs(dx) / avgStep))
        selectIndex(activeIdx + (dx < 0 ? count : -count))
      }

      window.requestAnimationFrame(() => {
        didDragRef.current = false
      })
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', finishDrag)
    window.addEventListener('pointercancel', finishDrag)
  }

  const scrollToElement = (el: Element | null) => {
    if (!el) return
    const top = Math.max(0, el.getBoundingClientRect().top + window.scrollY)
    window.scrollTo({
      top,
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    })
  }

  const scrollToSpecimen = () => scrollToElement(specimenRef.current)

  const scale = computeScale(layout.vw, layout.vh)
  const pad = layout.vw < 640 ? 16 : 36

  // Clamped shelf horizontal translation & on-screen center of the active volume.
  const { shelfTranslateX, activeBookScreenX, slotCenters } = useMemo(() => {
    if (activeIdx < 0 || shelf.length === 0) {
      return { shelfTranslateX: pad, activeBookScreenX: pad, slotCenters: [] }
    }
    const activeW = COVER_WIDTH + OPEN_SLOT_PAD
    let totalUnits = 0
    const slotCenters: number[] = []
    for (let i = 0; i < shelf.length; i++) {
      const b = shelf[i]
      const isSlotOpen = i === activeIdx && introOpened
      const w = isSlotOpen ? activeW : SPINES[b.id].width + CLOSED_SLOT_PAD
      slotCenters.push((totalUnits + w / 2) * scale)
      totalUnits += w
    }
    const totalPx = totalUnits * scale
    const activeCenterPx = slotCenters[activeIdx]
    if (totalPx + pad * 2 <= layout.vw) {
      const x = (layout.vw - totalPx) / 2
      return { shelfTranslateX: x, activeBookScreenX: x + activeCenterPx, slotCenters }
    }
    if (!introOpened) {
      const x = Math.max(layout.vw - pad - totalPx, Math.min(pad, (layout.vw - totalPx) / 2))
      return { shelfTranslateX: x, activeBookScreenX: x + activeCenterPx, slotCenters }
    }
    const ideal = layout.vw / 2 - activeCenterPx
    const minX = layout.vw - pad - totalPx
    const x = Math.max(minX, Math.min(pad, ideal))
    return { shelfTranslateX: x, activeBookScreenX: x + activeCenterPx, slotCenters }
  }, [shelf, activeIdx, introOpened, scale, layout.vw, pad])

  // Title strip translation centered over the active book cover and clamped within viewport padding.
  const titleTranslateX = useMemo(() => {
    if (activeIdx < 0 || layout.titleBounds.length === 0) return pad
    const b = layout.titleBounds[activeIdx]
    if (!b) return pad
    const ideal = activeBookScreenX - b.center
    const minT = pad - b.left
    const maxT = layout.vw - pad - b.right
    return minT <= maxT ? Math.max(minT, Math.min(maxT, ideal)) : minT
  }, [activeIdx, activeBookScreenX, layout.titleBounds, layout.vw, pad])

  const activeSpec = (bookId && SPINES[bookId]) || SPINES[DEFAULT_BOOK_ID]
  const payload = chapterPayload?.id === bookId ? chapterPayload : null
  const spreadPages = payload?.pages ?? []

  // The page below the shelf is long and out of sight, so it changes book once the slide is over
  const [below, setBelow] = useState({ book, activeSpec, payload, risenIdx: -1 })
  useEffect(() => {
    const timer = window.setTimeout(
      () => startTransition(() => setBelow({ book, activeSpec, payload, risenIdx: introOpened ? activeIdx : -1 })),
      shelfInViewRef.current ? 800 : 0,
    )
    return () => window.clearTimeout(timer)
  }, [book, activeSpec, payload, introOpened, activeIdx])

  // Finished entrance animations still cost work on every frame, so drop them after the books land.
  // will-change (below) keeps each book and shadow as a ready-drawn layer without them.
  const risen = below.risenIdx >= 0
  const riseClass = risen ? '' : 'cr-shelf-rise'
  const settleClass = risen ? '' : 'cr-shadow-settle'

  // How many spines fit beside the open cover. Books further away aren't drawn, which saves a phone
  // most of the shelf's graphics memory. The spare two on each side are added after a slide ends,
  // so the next slide starts with everything ready.
  const reach = Math.ceil((layout.vw / scale - COVER_WIDTH) / MIN_SLOT_WIDTH)
  const isNearShelfView = (idx: number) =>
    !risen || Math.abs(idx - activeIdx) <= reach || Math.abs(idx - below.risenIdx) <= reach + 2

  const stageIsLight =
    stageTheme === 'day'
      ? true
      : stageTheme === 'night'
        ? false
        : Boolean(activeSpec.lightStage)

  const selectStageTheme = (next: StageThemeMode) => {
    setStageTheme(next)
    setThemeTrayOpen(false)
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem('cr_stage_theme', next)
      } catch {
        /* ignore private-mode storage errors */
      }
    }
    if (next === 'day') onChangeTheme('light')
    else if (next === 'night') onChangeTheme('dark')
  }

  const stageVars: CSSProperties & Record<`--${string}`, string> =
    stageTheme === 'day'
      ? ({
          '--stage-bg-top': '#f7f6f2',
          '--stage-bg-mid': '#f1efe8',
          '--stage-bg-floor': '#e2dfd5',
          '--stage-ink': '#191816',
          '--stage-muted': '#5c5850',
          '--stage-line': 'rgba(25, 24, 22, 0.16)',
        })
      : stageTheme === 'night'
        ? ({
            '--stage-bg-top': '#080808',
            '--stage-bg-mid': '#0b0b0b',
            '--stage-bg-floor': '#1a1a1a',
            '--stage-ink': '#f7f7f5',
            '--stage-muted': '#9e9e9a',
            '--stage-line': 'rgba(255, 255, 255, 0.16)',
          })
        : ({
            '--stage-bg-top': activeSpec.stage,
            '--stage-bg-mid': stageIsLight
              ? `color-mix(in srgb, ${activeSpec.stage} 96%, #ffffff)`
              : `color-mix(in srgb, ${activeSpec.stage} 94%, #ffffff)`,
            '--stage-bg-floor': stageIsLight
              ? `color-mix(in srgb, ${activeSpec.stage} 94%, #8c8880)`
              : `color-mix(in srgb, ${activeSpec.stage} 84%, #ffffff)`,
            '--stage-ink': activeSpec.foil,
            '--stage-muted': `color-mix(in srgb, ${activeSpec.foil} 74%, ${activeSpec.stage})`,
            '--stage-line': `color-mix(in srgb, ${activeSpec.foil} 32%, transparent)`,
          })

  const stageBg = `linear-gradient(180deg, ${stageVars['--stage-bg-top']} 0%, ${stageVars['--stage-bg-mid']} 68%, ${stageVars['--stage-bg-floor']} 100%)`
  const [washes, setWashes] = useState([{ id: 0, bg: stageBg }])
  const topWash = washes[washes.length - 1]
  if (topWash.bg !== stageBg) setWashes([topWash, { id: topWash.id + 1, bg: stageBg }])

  return (
    <div className="cr-no-drag min-h-dvh select-none bg-bg text-ink">
      <section
        aria-label="Curated bookshelf showcase"
        onDragStart={(e) => e.preventDefault()}
        style={{ background: stageVars['--stage-bg-top'], color: stageVars['--stage-ink'] }}
        className="relative isolate flex h-dvh min-h-[620px] flex-col justify-between overflow-hidden"
      >
        {washes.map(({ id, bg }) => (
          <div
            key={id}
            aria-hidden="true"
            style={{ background: bg }}
            className="cr-stage-wash pointer-events-none absolute inset-0 -z-10"
          />
        ))}

        {/* Top utility bar. The colour variables stay off the section: changing them there
            restyles every element of every book. */}
        <div style={stageVars} className="relative z-30">
          <header
            style={{ borderColor: 'var(--stage-line)' }}
            className="font-press-mono mx-4 flex h-12 items-center justify-between border-b text-[12px] uppercase tracking-[0.16em] sm:mx-7"
          >
            <span className="text-[15px] font-medium leading-none tracking-[0.08em] sm:text-[17px]">
              Marginalia
            </span>
            <div className="flex items-center gap-4 text-[11px] tracking-[0.12em]">
              <button
                type="button"
                onClick={onOpenAbout}
                style={{ color: 'var(--stage-muted)' }}
                className="hidden min-h-9 transition-opacity hover:opacity-80 sm:inline-flex sm:items-center"
              >
                [ About ]
              </button>
              <button
                type="button"
                onClick={onOpenLibrary}
                className="min-h-9 font-medium transition-opacity hover:opacity-75"
              >
                [ Open Library ]
              </button>
            </div>
          </header>

          {/* Sub-rail */}
          <div className="font-press-mono flex items-center justify-between px-4 py-2.5 text-[11px] uppercase tracking-[0.12em] sm:px-7">
            <button
              type="button"
              aria-expanded={catalogueOpen}
              onClick={() => setCatalogueOpen((prev) => !prev)}
              className="cr-tap transition-opacity hover:opacity-75"
            >
              {catalogueOpen ? '[ × Close Catalogue ]' : '[ Full Catalogue ]'}
            </button>
            {/* Single active theme icon at rest; reveals Day · Noon · Night cleanly on hover */}
            <div
              role="group"
              aria-label="Stage atmosphere themes"
              onMouseLeave={() => setThemeTrayOpen(false)}
              className="group/themes relative z-20 flex h-7 w-7 items-center justify-end"
            >
              {/* Single resting indicator */}
              <button
                type="button"
                tabIndex={-1}
                aria-hidden="true"
                onClick={() => setThemeTrayOpen(true)}
                className={`flex h-7 w-7 cursor-pointer items-center justify-center rounded-full transition-[opacity,scale] duration-200 group-hover/themes:pointer-events-none group-hover/themes:scale-90 group-hover/themes:opacity-0 group-focus-within/themes:pointer-events-none group-focus-within/themes:opacity-0 ${
                  themeTrayOpen ? 'pointer-events-none scale-90 opacity-0' : 'opacity-100'
                }`}
              >
                <StageThemeIcon
                  mode={stageTheme}
                  active
                  stageColor={activeSpec.stage}
                  stageTheme={stageTheme}
                />
              </button>

              {/* Expanded 3-icon horizontal tray sliding left on hover / focus / tap */}
              <div
                className={`absolute -inset-y-1 right-0 flex items-center gap-1.5 pl-3 transition-[opacity,translate] duration-200 ease-out group-hover/themes:pointer-events-auto group-hover/themes:translate-x-0 group-hover/themes:opacity-100 group-focus-within/themes:pointer-events-auto group-focus-within/themes:translate-x-0 group-focus-within/themes:opacity-100 ${
                  themeTrayOpen
                    ? 'pointer-events-auto translate-x-0 opacity-100'
                    : 'pointer-events-none translate-x-2 opacity-0'
                }`}
              >
                {(
                  [
                    { id: 'day', label: 'Day theme' },
                    { id: 'noon', label: 'Noon theme' },
                    { id: 'night', label: 'Night theme' },
                  ] as const
                ).map((item) => {
                  const active = stageTheme === item.id
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={active}
                      aria-label={item.label}
                      onClick={() => selectStageTheme(item.id)}
                      className={`group/tbtn relative flex h-7 w-7 cursor-pointer items-center justify-center rounded-full transition-opacity duration-150 ${
                        active
                          ? 'opacity-100'
                          : 'opacity-50 hover:opacity-100 focus-visible:opacity-100'
                      }`}
                    >
                      <StageThemeIcon
                        mode={item.id}
                        active={active}
                        stageColor={activeSpec.stage}
                        stageTheme={stageTheme}
                      />
                      <span
                        role="tooltip"
                        className="pointer-events-none absolute right-0 top-full mt-1.5 whitespace-nowrap rounded-[2px] border border-white/25 bg-[#181715] px-2 py-0.5 font-sans text-[11px] font-normal normal-case tracking-normal text-[#f5f2eb] opacity-0 shadow-md transition-opacity duration-150 group-hover/tbtn:opacity-100 group-focus-visible/tbtn:opacity-100"
                      >
                        {item.label}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        </div>

        {/* In-stage Stripe Press 2-column [ FULL CATALOGUE ] dropdown with click-outside backdrop & Esc */}
        {catalogueOpen && (
          <>
            <div
              aria-hidden="true"
              onClick={() => setCatalogueOpen(false)}
              className="absolute inset-x-0 bottom-0 top-[5.25rem] z-20 bg-black/35 backdrop-blur-[2px]"
            />
            <aside
              role="dialog"
              aria-label="Full catalogue index"
              style={{
                ...stageVars,
                background: stageTheme === 'night' ? '#121110' : 'color-mix(in srgb, var(--stage-bg-top) 94%, #0f0e0d)',
                borderColor: 'var(--stage-line)',
                color: 'var(--stage-ink)',
              }}
              className="font-press-mono absolute left-4 top-[5.25rem] z-30 grid max-h-[calc(100dvh-7.5rem)] w-[calc(100%-2rem)] max-w-[44rem] grid-cols-1 overflow-hidden border shadow-[0_24px_60px_rgba(0,0,0,0.48)] sm:left-7 sm:grid-cols-[minmax(0,1.45fr)_minmax(0,0.85fr)]"
            >
              {/* Left column: LIBRARY (alphabetical / shelf list with edition highlight) */}
              <div
                style={{ borderColor: 'var(--stage-line)' }}
                className="flex min-h-0 flex-col border-b sm:border-b-0 sm:border-r"
              >
                <div
                  style={{ borderColor: 'var(--stage-line)', color: 'var(--stage-muted)' }}
                  className="flex items-center justify-between border-b px-3.5 py-2.5 text-[10px] uppercase tracking-[0.14em]"
                >
                  <span>Library ({shelfCount})</span>
                  <button
                    type="button"
                    onClick={() => setCatalogueOpen(false)}
                    className="cursor-pointer transition-opacity hover:opacity-80 sm:hidden"
                  >
                    [ Esc ]
                  </button>
                </div>
                <ul className="max-h-[46vh] overflow-y-auto py-1 text-[10.5px] uppercase tracking-[0.09em] sm:max-h-[calc(100dvh-11rem)]">
                  {shelf.map((item, idx) => {
                    const isCurrent = item.id === bookId
                    const highlightBg = stageTheme === 'day' ? '#191816' : activeSpec.foil
                    const highlightInk = stageIsLight ? '#f7f3eb' : '#161412'
                    return (
                      <li
                        key={item.id}
                        style={{ borderColor: 'color-mix(in srgb, var(--stage-line) 55%, transparent)' }}
                        className="border-b last:border-b-0"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            selectIndex(idx)
                            setCatalogueOpen(false)
                          }}
                          style={
                            isCurrent
                              ? { background: highlightBg, color: highlightInk }
                              : undefined
                          }
                          className="flex w-full cursor-pointer items-center justify-between gap-2 px-3.5 py-2 text-left transition-colors hover:bg-[color-mix(in_srgb,var(--stage-ink)_10%,transparent)]"
                        >
                          <span className="flex min-w-0 items-center gap-2 truncate">
                            <span className={isCurrent ? 'opacity-100' : 'opacity-55'}>
                              [▸]
                            </span>
                            <span className="truncate font-medium">{item.title}</span>
                          </span>
                          <span className="shrink-0 text-[9.5px] opacity-75">{item.year}</span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </div>

              {/* Right column: SECTIONS + quick views matching Stripe Press */}
              <div className="flex flex-col justify-between">
                <div>
                  <div
                    style={{ borderColor: 'var(--stage-line)', color: 'var(--stage-muted)' }}
                    className="flex items-center justify-between border-b px-3.5 py-2.5 text-[10px] uppercase tracking-[0.14em]"
                  >
                    <span>Sections</span>
                    <button
                      type="button"
                      onClick={() => setCatalogueOpen(false)}
                      className="hidden cursor-pointer transition-opacity hover:opacity-80 sm:inline"
                    >
                      [ Esc ]
                    </button>
                  </div>
                  <nav aria-label="Catalogue sections" className="py-1 text-[10.5px] uppercase tracking-[0.1em]">
                    <button
                      type="button"
                      onClick={() => {
                        setCatalogueOpen(false)
                        window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
                      }}
                      className="block w-full cursor-pointer px-3.5 py-2 text-left transition-colors hover:bg-[color-mix(in_srgb,var(--stage-ink)_10%,transparent)]"
                    >
                      [▸] Bookshelf
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCatalogueOpen(false)
                        scrollToElement(document.getElementById('apparatus'))
                      }}
                      className="block w-full cursor-pointer px-3.5 py-2 text-left transition-colors hover:bg-[color-mix(in_srgb,var(--stage-ink)_10%,transparent)]"
                    >
                      [▸] Apparatus
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCatalogueOpen(false)
                        scrollToSpecimen()
                      }}
                      className="block w-full cursor-pointer px-3.5 py-2 text-left transition-colors hover:bg-[color-mix(in_srgb,var(--stage-ink)_10%,transparent)]"
                    >
                      [▸] Edition Dossier
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCatalogueOpen(false)
                        scrollToElement(document.getElementById('colophon'))
                      }}
                      className="block w-full cursor-pointer px-3.5 py-2 text-left transition-colors hover:bg-[color-mix(in_srgb,var(--stage-ink)_10%,transparent)]"
                    >
                      [▸] Colophon
                    </button>

                    <p
                      style={{ color: 'var(--stage-muted)' }}
                      className="mt-2 px-3.5 pb-1 pt-2 text-[9.5px] uppercase tracking-[0.14em]"
                    >
                      Reader
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setCatalogueOpen(false)
                        onOpenLibrary()
                      }}
                      className="block w-full cursor-pointer px-3.5 py-1.5 text-left opacity-85 transition-colors hover:bg-[color-mix(in_srgb,var(--stage-ink)_10%,transparent)] hover:opacity-100"
                    >
                      /LIBRARY
                    </button>
                    {book && (
                      <button
                        type="button"
                        onClick={() => {
                          setCatalogueOpen(false)
                          onStartBook(book.id)
                        }}
                        className="block w-full cursor-pointer px-3.5 py-1.5 text-left opacity-85 transition-colors hover:bg-[color-mix(in_srgb,var(--stage-ink)_10%,transparent)] hover:opacity-100"
                      >
                        /READ CURRENT
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setCatalogueOpen(false)
                        setSpreadOpen(true)
                      }}
                      className="block w-full cursor-pointer px-3.5 py-1.5 text-left opacity-85 transition-colors hover:bg-[color-mix(in_srgb,var(--stage-ink)_10%,transparent)] hover:opacity-100"
                    >
                      /3D SPREAD
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCatalogueOpen(false)
                        onOpenAbout()
                      }}
                      className="block w-full cursor-pointer px-3.5 py-1.5 text-left opacity-85 transition-colors hover:bg-[color-mix(in_srgb,var(--stage-ink)_10%,transparent)] hover:opacity-100"
                    >
                      /ABOUT & LICENCES
                    </button>
                  </nav>
                </div>
              </div>
            </aside>
          </>
        )}

        {/* Title strip + true-perspective 3D bookshelf */}
        <div className="relative flex min-h-0 flex-1 flex-col justify-center py-1">
          {/* Synchronized condensed serif title strip (drag left/right, scroll, or click) */}
          <div
            aria-label="Browse editions by title. Click or drag left and right to move."
            onPointerDown={startDrag}
            onWheel={(e) => {
              if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) || Math.abs(e.deltaX) < 12) return
              const now = performance.now()
              if (now - wheelLockRef.current < 220) return
              wheelLockRef.current = now
              selectIndex(activeIdx + (e.deltaX > 0 ? 1 : -1))
            }}
            className="font-title relative z-0 mb-0.5 w-full pb-3.5 touch-pan-y select-none overflow-hidden whitespace-nowrap leading-none tracking-[-0.02em] cursor-grab active:cursor-grabbing"
          >
            <div
              ref={titleTrackRef}
              style={{ transform: `translateX(${titleTranslateX}px)` }}
              className="flex w-max items-baseline gap-8 md:gap-11 motion-safe:transition-transform motion-safe:duration-700 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)]"
            >
              {shelf.map((item, idx) => {
                const active = idx === activeIdx
                const tag = item.format === 'play' ? 'Play' : 'Hardcover'
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-title-item
                    onClick={() => {
                      if (didDragRef.current) return
                      selectIndex(idx)
                    }}
                    className={`inline-flex shrink-0 items-start text-[clamp(2.8rem,2.64rem+0.845vw,3.7rem)] font-normal tracking-[-1.6px] [-webkit-text-stroke:0.25px] transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-4 cursor-grab active:cursor-grabbing ${active ? 'not-italic' : Math.abs(idx - activeIdx) === 1 ? 'italic opacity-75' : 'italic opacity-50'}`}
                  >
                    <span>{item.title}</span>
                    <span className="ml-1.5 mt-[0.2em] text-[11px] font-normal leading-none not-italic tracking-normal opacity-80">
                      ({tag})
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* 3D Perspective Shelf Viewport */}
          <div
            ref={viewportRef}
            role="group"
            aria-label="Bookshelf. Use left and right arrow keys, click, drag, or horizontal scroll to browse editions."
            style={{ '--s': scale } as CSSProperties}
            className="relative z-10 w-full touch-pan-y text-ink select-none overflow-x-clip overflow-y-visible pb-[calc(22px*var(--s))] pt-1 [perspective-origin:50%_46%] [perspective:1380px]"
            onKeyDown={(e) => {
              const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
              if (!step || shelfCount === 0 || spreadOpen) return
              e.preventDefault()
              const nextIdx = Math.max(0, Math.min(shelfCount - 1, activeIdx + step))
              selectIndex(nextIdx)
              const nextEl = trackRef.current?.querySelector<HTMLElement>(
                `[data-slot-index="${nextIdx}"] [data-focus-anchor]`,
              )
              nextEl?.focus({ preventScroll: true })
            }}
            onWheel={(e) => {
              if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) || Math.abs(e.deltaX) < 12) return
              const now = performance.now()
              if (now - wheelLockRef.current < 220) return
              wheelLockRef.current = now
              selectIndex(activeIdx + (e.deltaX > 0 ? 1 : -1))
            }}
            onPointerDown={startDrag}
          >
            {/* Sliding 3D shelf track */}
            <div
              ref={trackRef}
              style={{
                transform: `translateX(${Math.round(shelfTranslateX)}px)`,
              }}
              className={`relative flex h-[calc(376px*var(--s))] w-full [transform-style:preserve-3d] motion-safe:transition-[transform,translate,opacity] motion-safe:duration-700 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] ${spreadOpen ? 'pointer-events-none max-md:opacity-0' : ''}`}
            >
              {shelf.map((b, idx) => {
                if (!isNearShelfView(idx)) return null
                const open = idx === activeIdx && introOpened
                const spec = SPINES[b.id]
                const slotWidth = (spec.width + CLOSED_SLOT_PAD) * scale
                const dist = Math.abs(idx - initialIdx)
                const deltaFromActive = idx - activeIdx
                const shadowSkew = open
                  ? -3
                  : Math.max(-22, Math.min(22, -deltaFromActive * 4.5))
                // Far-off books, and those almost edge-on near the middle, show plain cloth: artwork
                // squeezed into a few pixels only looks jagged
                const plainSide =
                  !open &&
                  (Math.abs(deltaFromActive) > 2 ||
                    Math.abs(shelfTranslateX + slotCenters[idx] - layout.vw / 2) < slotWidth)
                const riseVars = {
                  '--rise-delay': `${60 + dist * 24}ms`,
                  '--rise-from': `${340 + dist * 46}px`,
                  '--rise-apex': `${-112 + dist * 44}px`,
                } as CSSProperties

                return (
                  <div
                    key={b.id}
                    data-slot-index={idx}
                    style={
                      {
                        '--h': `${spec.height}px`,
                        '--w': `${spec.width}px`,
                        '--d': `${COVER_WIDTH}px`,
                        width: slotWidth,
                        // Slides by transform, not width, so the browser never re-lays out the shelf. Whole pixels keep covers sharp
                        transform: `translateX(${Math.round(slotCenters[idx] - slotWidth / 2)}px)`,
                        ...riseVars,
                      } as CSSProperties
                    }
                    className={`${open && spreadOpen ? 'opacity-0' : ''} group absolute bottom-0 left-0 flex h-[calc(var(--h)*var(--s))] items-end justify-center [transform-style:preserve-3d] motion-safe:transition-transform motion-safe:duration-700 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)]`}
                  >
                    {/* Tight contact occlusion shadow directly under resting base */}
                    <span
                      key={open ? 'contact-open' : 'contact-shut'}
                      aria-hidden="true"
                      className={`${open ? '' : settleClass} pointer-events-none absolute will-change-[transform,opacity] opacity-(--shadow-opacity) starting:opacity-0 top-[calc(100%-2px)] z-0 h-[calc(10px*var(--s))] rounded-full blur-[3px] motion-safe:transition-[transform,scale,opacity] motion-safe:duration-500 ${
                        open
                          ? 'w-[calc(var(--d)*var(--s))] [--shadow-opacity:0.45]'
                          : 'w-[calc(var(--w)*var(--s)+4px)] [--shadow-opacity:0.75] group-hover:scale-90 group-hover:[--shadow-opacity:0.3]'
                      }`}
                      style={{
                        background: stageIsLight
                          ? 'rgba(18, 16, 14, 0.42)'
                          : 'rgba(0, 0, 0, 0.72)',
                      }}
                    />

                    {/* Radially fanned overhead studio floor shadow */}
                    <span
                      key={open ? 'floor-open' : 'floor-shut'}
                      aria-hidden="true"
                      className={`${open ? '' : settleClass} pointer-events-none absolute will-change-[transform,opacity] opacity-(--shadow-opacity) starting:opacity-0 top-full z-0 origin-top blur-[10px] motion-safe:transition-[transform,opacity] motion-safe:duration-500 ${
                        open
                          ? 'h-[calc(86px*var(--s))] w-[calc(var(--d)*var(--s))] [transform:translate(calc(4px*var(--s)),calc(6px*var(--s)))_skewX(var(--skew))] [--shadow-opacity:0.72]'
                          : 'h-[calc(54px*var(--s))] w-[calc(var(--w)*var(--s)+6px)] [transform:skewX(var(--skew))] [--shadow-opacity:0.48] group-hover:[transform:translate(calc(2px*var(--s)),calc(5px*var(--s)))_skewX(var(--skew))_scaleY(1.55)] group-hover:[--shadow-opacity:0.72]'
                      }`}
                      style={{
                        '--skew': `${shadowSkew}deg`,
                        background: stageIsLight
                          ? 'linear-gradient(180deg, rgba(20, 18, 15, 0.28) 0%, rgba(20, 18, 15, 0.1) 52%, transparent 100%)'
                          : 'linear-gradient(180deg, rgba(0, 0, 0, 0.65) 0%, rgba(0, 0, 0, 0.26) 54%, transparent 100%)',
                      } as CSSProperties}
                    />

                    {/* Shares the shelf's perspective, so each book shows a side that recedes towards the middle.
                        Anything that flattens (opacity, will-change: opacity) would hide the sides. */}
                    <div className={`${riseClass} will-change-transform flex h-full w-full items-end justify-center [transform-style:preserve-3d]`}>
                      {/* Real 3D Hardcover Volume */}
                      <div
                        className={`relative h-full w-[calc(var(--w)*var(--s))] [transform-style:preserve-3d] motion-safe:transition-transform motion-safe:duration-700 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] ${
                            open
                              ? '[transform:translateZ(18px)_rotateY(-90deg)]'
                              : '[transform:translateZ(calc(-0.5*var(--d)*var(--s)))_rotateY(0deg)] group-hover:[transform:translateZ(calc(-0.5*var(--d)*var(--s)+40px))_rotateY(0deg)]'
                          }`}
                        >
                          {/* 1. Spine Face (+Z) */}
                          <button
                            type="button"
                            data-focus-anchor={!open ? true : undefined}
                            tabIndex={!open ? 0 : -1}
                            aria-pressed={open}
                            aria-label={`${b.title} by ${b.author}`}
                            onClick={() => {
                              if (didDragRef.current) return
                              selectIndex(idx)
                            }}
                            style={{
                              transform: 'translateZ(calc(0.5 * var(--d) * var(--s)))',
                              color: spec.spineInk,
                              background: `linear-gradient(90deg, rgba(255,255,255,0.14) 0%, rgba(255,255,255,0.04) 14%, transparent 32%, rgba(0,0,0,0.1) 78%, rgba(0,0,0,0.28) 100%), linear-gradient(180deg, rgba(255,255,255,0.06) 0%, transparent 10%, transparent 88%, rgba(0,0,0,0.18) 100%), ${spec.spineBg ?? spec.color}`,
                            }}
                            className="absolute inset-0 flex cursor-pointer flex-col items-center justify-between gap-[calc(10px*var(--s))] overflow-hidden rounded-[1px] px-[calc(6px*var(--s))] py-[calc(16px*var(--s))] shadow-[8px_10px_20px_-4px_rgba(0,0,0,0.44),inset_0_1px_0_rgba(255,255,255,0.08),inset_0_-2px_4px_rgba(0,0,0,0.28)] [backface-visibility:hidden] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current motion-safe:transition-shadow motion-safe:duration-500 group-hover:shadow-[0_6px_44px_10px_rgba(0,0,0,0.72),inset_0_1px_0_rgba(255,255,255,0.12),inset_0_-2px_4px_rgba(0,0,0,0.28)]"
                          >
                            <span
                              aria-hidden="true"
                              className="press-cloth-grain pointer-events-none absolute inset-0 opacity-[0.07] mix-blend-overlay"
                            />
                            <span className="relative shrink-0 whitespace-nowrap pt-[calc(2px*var(--s))] font-sans text-[calc(8px*var(--s))] leading-none tracking-[0.03em] opacity-85 [writing-mode:vertical-rl]">
                              {b.author}
                            </span>
                            <span className="font-press-serif relative my-auto min-h-0 overflow-hidden whitespace-nowrap text-[calc(15.5px*var(--s))] leading-none tracking-[-0.01em] [writing-mode:vertical-rl]">
                              {b.title}
                            </span>
                            <SpineColophon className="relative h-[calc(17px*var(--s))] w-[calc(17px*var(--s))] shrink-0 opacity-75" />
                          </button>

                          {/* 2. Left Side Face / Back Board (-X) */}
                          <div
                            aria-hidden="true"
                            style={{
                              width: 'calc(var(--d) * var(--s))',
                              left: 'calc(0.5 * (var(--w) - var(--d)) * var(--s))',
                              transform:
                                // Tucked 1px behind the spine, so no light shows through the seam
                                'rotateY(-90deg) translateZ(calc(0.5 * var(--w) * var(--s) - 1px))',
                              background: `linear-gradient(180deg, rgba(255,255,255,0.1) 0%, transparent 24%, rgba(0,0,0,0.2) 100%), linear-gradient(90deg, rgba(0,0,0,0.6), rgba(0,0,0,0.14)), ${spec.color}`,
                            }}
                            className="pointer-events-none absolute top-0 h-full overflow-hidden [backface-visibility:hidden]"
                          >
                            <span className="press-cloth-grain pointer-events-none absolute inset-0 opacity-[0.07] mix-blend-overlay" />
                          </div>

                          {/* 3. Right Side Face = Endpaper Block + Hinged Front Cover (+X) */}
                          <div
                            style={{
                              width: 'calc(var(--d) * var(--s))',
                              left: 'calc(0.5 * (var(--w) - var(--d)) * var(--s))',
                              transform:
                                'rotateY(90deg) translateZ(calc(0.5 * var(--w) * var(--s)))',
                            }}
                            className="absolute top-0 h-full [transform-style:preserve-3d] [backface-visibility:hidden]"
                          >
                            {/* Endpaper & stacked cream paper block revealed when hovering + Open book + */}
                            <div
                              aria-hidden="true"
                              style={{
                                background: spec.color,
                                transform: 'translateZ(-1px)',
                              }}
                              className={`${open ? '' : 'invisible'} absolute inset-0 overflow-hidden rounded-r-[3px] p-[2px_3px_2px_0] shadow-[8px_12px_24px_-6px_rgba(0,0,0,0.45)]`}
                            >
                              <div
                                className="relative h-full w-full overflow-hidden rounded-r-[2px] bg-[#ede7d9]"
                                style={{
                                  backgroundImage: `repeating-linear-gradient(45deg, ${spec.foil}22 0 1px, transparent 1px 7px), repeating-linear-gradient(-45deg, ${spec.foil}22 0 1px, transparent 1px 7px)`,
                                }}
                              >
                                <div
                                  className="absolute inset-y-0 right-0 w-[10px]"
                                  style={{
                                    background:
                                      'repeating-linear-gradient(90deg, #eae3d3 0px, #d1c8b6 1.4px, #f4efe3 2.5px)',
                                    boxShadow: 'inset 2px 0 4px rgba(0,0,0,0.16)',
                                  }}
                                />
                              </div>
                            </div>

                            {/* Hinged front hardcover board that swings ajar on Open Book hover */}
                            <div
                              style={{
                                background: spec.color,
                                transform:
                                  open && openBtnHover && !spreadOpen
                                    ? 'translateZ(2px) rotateY(-18deg)'
                                    : open
                                      ? 'translateZ(2px) rotateY(0deg)'
                                      : 'translateZ(-1px) rotateY(0deg)',
                              }}
                              className="absolute inset-0 origin-left rounded-r-[3px] shadow-[10px_14px_26px_-6px_rgba(0,0,0,0.48),inset_0_1px_0_rgba(255,255,255,0.16),inset_0_-2px_6px_rgba(0,0,0,0.35)] group-hover:shadow-[0_8px_52px_10px_rgba(0,0,0,0.66),inset_0_1px_0_rgba(255,255,255,0.16),inset_0_-2px_6px_rgba(0,0,0,0.35)] [backface-visibility:hidden] [transform-style:preserve-3d] motion-safe:transition-[transform,box-shadow] motion-safe:duration-300 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)]"
                            >
                              {/* Clipped cover plate, cloth grain, hinge groove, sheen & colophon tab */}
                              <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-r-[3px]">
                                <div className={`h-full w-full ${plainSide ? 'invisible' : ''}`}>
                                  <HardcoverArtwork
                                    book={b}
                                    palette={spec}
                                    showPlate={Math.abs(deltaFromActive) <= 2}
                                  />
                                </div>

                                {/* Matte cloth/paper grain across the cover */}
                                <span
                                  aria-hidden="true"
                                  className="press-cloth-grain pointer-events-none absolute inset-0 opacity-[0.07] mix-blend-overlay"
                                />

                                {/* Realistic French groove / cover hinge crease + studio top-down light */}
                                <div
                                  aria-hidden="true"
                                  className="pointer-events-none absolute inset-0"
                                  style={{
                                    background:
                                      'linear-gradient(90deg, rgba(0,0,0,0.3) 0, rgba(255,255,255,0.16) 4px, rgba(0,0,0,0.1) 9px, rgba(0,0,0,0.28) 11px, rgba(255,255,255,0.14) 12px, transparent 22px), linear-gradient(180deg, rgba(255,255,255,0.08) 0%, transparent 18%, transparent 82%, rgba(0,0,0,0.16) 100%)',
                                  }}
                                />

                                {/* The cover falls into shade as it recedes, when seen from the side */}
                                <div
                                  aria-hidden="true"
                                  className={`pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgba(0,0,0,0.12),rgba(0,0,0,0.6))] motion-safe:transition-opacity motion-safe:duration-500 ${open ? 'opacity-0' : ''}`}
                                />

                                {/* Flush top-right foil colophon tab (only when opened) */}
                                <span
                                  aria-hidden="true"
                                  style={{
                                    background: spec.tabBg,
                                    color: spec.tabInk,
                                  }}
                                  className={`pointer-events-none absolute right-0 top-0 flex h-[calc(24px*var(--s))] w-[calc(24px*var(--s))] items-center justify-center shadow-sm motion-safe:transition-opacity motion-safe:duration-300 ${
                                    open ? 'opacity-100' : 'opacity-0'
                                  }`}
                                >
                                  <SpineColophon className="h-[calc(13px*var(--s))] w-[calc(13px*var(--s))]" />
                                </span>
                              </div>

                              {/* Centered frosted pill buttons locked to the front cover face */}
                              {open && !spreadOpen && (
                                <div
                                  style={{ transform: 'translateZ(6px)' }}
                                  className="pointer-events-none absolute inset-x-0 top-1/2 z-20 flex -translate-y-1/2 items-center justify-center gap-[calc(7px*var(--s))] px-[calc(10px*var(--s))]"
                                >
                                  <button
                                    type="button"
                                    data-focus-anchor
                                    onPointerDown={(e) => e.stopPropagation()}
                                    onClick={scrollToSpecimen}
                                    className="pointer-events-auto cursor-pointer whitespace-nowrap rounded-full border border-black/12 bg-[#f3f2ee]/92 px-[calc(11px*var(--s))] py-[calc(6px*var(--s))] font-sans text-[calc(9.5px*var(--s))] font-medium tracking-[-0.01em] text-[#161513] shadow-[0_6px_18px_rgba(0,0,0,0.24)] transition-[background-color,color,border-color,transform] duration-200 hover:scale-[1.03] hover:border-transparent hover:bg-[#161513] hover:text-[#f5f2eb] focus-visible:bg-[#161513] focus-visible:text-[#f5f2eb] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#161513]"
                                  >
                                    + Book details +
                                  </button>
                                  <button
                                    type="button"
                                    onPointerDown={(e) => e.stopPropagation()}
                                    onMouseEnter={() => setOpenBtnHover(true)}
                                    onMouseLeave={() => setOpenBtnHover(false)}
                                    onFocus={() => setOpenBtnHover(true)}
                                    onBlur={() => setOpenBtnHover(false)}
                                    onClick={() => {
                                      setOpenBtnHover(false)
                                      setSpreadOpen(true)
                                    }}
                                    className="pointer-events-auto cursor-pointer whitespace-nowrap rounded-full border border-black/12 bg-[#f3f2ee]/92 px-[calc(11px*var(--s))] py-[calc(6px*var(--s))] font-sans text-[calc(9.5px*var(--s))] font-medium tracking-[-0.01em] text-[#161513] shadow-[0_6px_18px_rgba(0,0,0,0.24)] transition-[background-color,color,border-color,transform] duration-200 hover:scale-[1.03] hover:border-transparent hover:bg-[#161513] hover:text-[#f5f2eb] focus-visible:bg-[#161513] focus-visible:text-[#f5f2eb] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#161513]"
                                  >
                                    + Open book +
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {spreadOpen && book && (
            <OpenBookSpread
              key={book.id}
              book={book}
              palette={activeSpec}
              pages={spreadPages}
              stageIsLight={stageIsLight}
              onClose={() => setSpreadOpen(false)}
              onStartBook={onStartBook}
            />
          )}
        </div>

        {/* Bottom stage rail matching Stripe Press footer bar */}
        <div
          style={stageVars}
          className="font-press-mono relative z-20 flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 text-[11.5px] uppercase tracking-[0.08em] sm:px-7 sm:text-[12px]"
        >
          <div className="min-w-0 truncate">
            {book ? <span>[▸] {book.title}</span> : <span>[▸] Marginalia Editions</span>}
          </div>
          {book && (
            <div className="flex items-center gap-3.5 sm:gap-4">
              {spreadOpen ? (
                <button
                  type="button"
                  onClick={() => setSpreadOpen(false)}
                  className="cr-tap cursor-pointer transition-opacity hover:opacity-75"
                >
                  Close Book [-]
                </button>
              ) : (
                <button
                  type="button"
                  onMouseEnter={() => setOpenBtnHover(true)}
                  onMouseLeave={() => setOpenBtnHover(false)}
                  onClick={() => {
                    setOpenBtnHover(false)
                    setSpreadOpen(true)
                  }}
                  className="cr-tap cursor-pointer transition-opacity hover:opacity-75"
                >
                  Open Book [+]
                </button>
              )}
              <span aria-hidden="true" style={{ color: 'var(--stage-line)' }}>
                |
              </span>
              <button
                type="button"
                onClick={scrollToSpecimen}
                className="cr-tap cursor-pointer transition-opacity hover:opacity-75"
              >
                View Details [+]
              </button>
            </div>
          )}
        </div>
      </section>

      <LowerEditorialShowcase
        book={below.book}
        shelf={shelf}
        activeSpec={below.activeSpec}
        stageTheme={stageTheme}
        specimen={below.payload?.specimen ?? null}
        recap={below.payload?.recap}
        characters={below.payload?.characters ?? NO_CHARACTERS}
        specimenRef={specimenRef}
        onSelectBookById={selectBookById}
        onStartBook={onStartBook}
        onOpenSpread={openSpreadFromBelow}
        onOpenLibrary={onOpenLibrary}
      />

      <footer
        id="colophon"
        className="relative overflow-hidden border-t border-white/10 bg-[#0d0c0b] text-[#f2ede4]"
      >
        <span
          aria-hidden="true"
          className="press-cloth-grain pointer-events-none absolute inset-0 opacity-[0.045] mix-blend-overlay"
        />

        <div className="relative mx-auto max-w-[1440px] px-4 pb-8 pt-12 sm:px-7 sm:pb-10 sm:pt-14">
          {/* Top full-width editorial manifesto with quiet upper fade (Stripe Press rhythm, Marginalia voice) */}
          <div className="relative">
            <p className="font-press-mono relative z-10 flex items-center gap-2 text-[10.5px] uppercase tracking-[0.14em] text-[#9b948a]">
              <span style={{ color: activeSpec.lightStage ? '#e4cfa3' : activeSpec.foil }}>
                <SpineColophon className="h-3.5 w-3.5" />
              </span>
              <span>[ Colophon · Living Margins ]</span>
            </p>
            <div className="mt-2">
              <p className="font-press-serif max-w-5xl text-[clamp(1.75rem,2.6vw+0.75rem,2.9rem)] leading-[1.15] tracking-[-0.02em] text-[#f5efe4]">
                Classic literature was meant to be read with pleasure—not across open dictionary
                tabs. Every Marginalia volume pairs unabridged public-domain texts with quiet inline
                definitions, spoiler-safe recaps, and offline studio voice.
              </p>
            </div>
          </div>

          {/* Spacious open middle: direct edition actions & Reading Paper selector (no boxes or dummy form) */}
          <div className="mt-16 grid gap-10 sm:mt-20 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
            <div className="max-w-lg">
              <p className="font-press-mono text-[10.5px] uppercase tracking-[0.14em] text-[#9b948a]">
                [ Step Into The Reader ]
              </p>
              <div className="mt-3 flex items-baseline justify-between gap-4 border-b border-white/20 pb-2.5">
                <span className="font-editorial text-lg text-[#e7dfd3]">
                  {book ? `${book.title} — ${book.author}` : `${shelfCount} Curated Editions`}
                </span>
                {book && (
                  <span className="font-press-mono shrink-0 text-[10.5px] tracking-[0.08em] text-[#9b948a]">
                    {book.chapters.length} CH · {book.year}
                  </span>
                )}
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-2.5">
                {book && (
                  <button
                    type="button"
                    onClick={() => onStartBook(book.id)}
                    className="cursor-pointer whitespace-nowrap rounded-full border border-white/45 bg-transparent px-4 py-1.5 font-sans text-[12px] font-medium tracking-[-0.01em] text-[#f5efe4] transition-colors hover:border-white hover:bg-white hover:text-[#0d0c0b]"
                  >
                    + Read {book.title} +
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenLibrary}
                  className="cursor-pointer whitespace-nowrap rounded-full border border-white/20 bg-transparent px-4 py-1.5 font-sans text-[12px] font-medium tracking-[-0.01em] text-[#cfc7ba] transition-colors hover:border-white/55 hover:text-[#f5efe4]"
                >
                  + Full Library ({shelfCount}) +
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSpreadOpen(true)
                    window.scrollTo({
                      top: 0,
                      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
                    })
                  }}
                  className="cursor-pointer whitespace-nowrap rounded-full border border-white/20 bg-transparent px-4 py-1.5 font-sans text-[12px] font-medium tracking-[-0.01em] text-[#cfc7ba] transition-colors hover:border-white/55 hover:text-[#f5efe4]"
                >
                  + 3D Spread +
                </button>
              </div>
            </div>

            {/* Minimal inline Reading Paper selector */}
            <div className="md:text-right">
              <p className="font-press-mono text-[10px] uppercase tracking-[0.14em] text-[#8f887e]">
                [ Reading Paper ]
              </p>
              <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 md:justify-end">
                {ROOM_OPTIONS.map((opt) => {
                  const active = theme === opt.id
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        onChangeTheme(opt.id)
                        if (stageTheme !== 'noon') {
                          const synced =
                            opt.id === 'dark' || opt.id === 'midnight' ? 'night' : 'day'
                          setStageTheme(synced)
                          try {
                            window.localStorage.setItem('cr_stage_theme', synced)
                          } catch {
                            /* ignore private-mode storage errors */
                          }
                        }
                      }}
                      style={
                        active
                          ? { color: activeSpec.lightStage ? '#e4cfa3' : activeSpec.foil }
                          : undefined
                      }
                      className={`font-press-mono cursor-pointer text-[11px] uppercase tracking-[0.1em] transition-colors ${
                        active
                          ? 'underline underline-offset-4'
                          : 'text-[#8f887e] hover:text-[#f5efe4]'
                      }`}
                    >
                      {active ? `▸ ${opt.label}` : opt.label}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>

          {/* Sparse two-tier Stripe Press style base */}
          <div className="mt-16 flex flex-wrap items-end justify-between gap-6 text-[11px] leading-relaxed text-[#9b948a] sm:mt-20">
            <p className="max-w-md">
              Unabridged{' '}
              <span className="text-[#d6cec1]">Project Gutenberg</span> editions with{' '}
              <a
                href="https://wordnet.princeton.edu/"
                className="text-[#d6cec1] underline decoration-white/35 underline-offset-4 hover:text-white"
              >
                WordNet 3.1
              </a>{' '}
              margin definitions. Progress &amp; vocabulary stay on your device unless you sign in.
            </p>

            <nav
              aria-label="Footer navigation"
              className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[#d6cec1]"
            >
              <button
                type="button"
                onClick={onOpenLibrary}
                className="cursor-pointer underline decoration-white/30 underline-offset-4 transition-colors hover:text-white"
              >
                Library
              </button>
              <span aria-hidden="true" className="text-white/25">
                |
              </span>
              <button
                type="button"
                onClick={() => {
                  setCatalogueOpen(true)
                  window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
                }}
                className="cursor-pointer underline decoration-white/30 underline-offset-4 transition-colors hover:text-white"
              >
                Catalogue
              </button>
              <span aria-hidden="true" className="text-white/25">
                |
              </span>
              <button
                type="button"
                onClick={onOpenAbout}
                className="cursor-pointer underline decoration-white/30 underline-offset-4 transition-colors hover:text-white"
              >
                About &amp; Licences
              </button>
              <span aria-hidden="true" className="text-white/25">
                |
              </span>
              <button
                type="button"
                onClick={() =>
                  window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
                }
                className="cursor-pointer underline decoration-white/30 underline-offset-4 transition-colors hover:text-white"
              >
                Top ↑
              </button>
            </nav>
          </div>

          <div className="font-press-mono mt-10 flex flex-wrap items-end justify-between gap-4 border-t border-white/10 pt-5 text-[10px] leading-relaxed tracking-[0.04em] text-[#8f887e]">
            <div>
              <p className="text-[#cfc7ba]">Marginalia Editions</p>
              <p>Public-Domain Literature · Local-First &amp; Offline-Ready</p>
            </div>
            <div className="sm:text-right">
              <p className="text-[#cfc7ba]">Set in Cormorant Garamond &amp; Newsreader</p>
              <p>{shelfCount} Curated Volumes + EPUB / PDF / TXT Import</p>
            </div>
          </div>
        </div>
      </footer>
    </div>
  )
}
