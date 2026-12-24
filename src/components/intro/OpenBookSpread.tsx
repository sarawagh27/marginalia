import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import type { BookMeta } from '../../types'
import type { HardcoverPalette, SpreadPage } from './hardcoverPalettes'

interface Props {
  book: BookMeta
  palette: HardcoverPalette
  pages: SpreadPage[]
  stageIsLight: boolean
  onClose: () => void
  onStartBook: (bookId: string) => void
}

type TurnDirection = 'next' | 'prev'
type HighlighterInk = 'yellow' | 'pink'
type ToolMode = 'none' | 'magnifier' | 'pen'

interface HighlightStroke {
  ink: HighlighterInk
  points: [number, number][]
}

interface FlipState {
  fromIdx: number
  toIdx: number
  dir: TurnDirection
  deg: number
  animating: boolean
  commitOnEnd: boolean
}

const INK_COLOR: Record<HighlighterInk, string> = {
  yellow: 'rgba(250, 224, 52, 0.62)',
  pink: 'rgba(244, 114, 182, 0.54)',
}

const LOUPE_ZOOM = 1.55

/** Crisp SVG highlighter marker anchored cleanly at its chisel nib tip (18, 111). */
function HighlighterCursor({
  x,
  y,
  ink,
}: {
  x: number
  y: number
  ink: HighlighterInk
}) {
  const body = ink === 'yellow' ? '#f3dc3c' : '#f17ab4'
  const shade = ink === 'yellow' ? '#d8bd1b' : '#cf5292'
  const highlight = ink === 'yellow' ? '#fdf39c' : '#fbb6d8'
  const cap = ink === 'yellow' ? '#e7ce2b' : '#dc5c9c'

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute z-40"
      style={{
        left: `${x}px`,
        top: `${y}px`,
        transform: 'translate(-18px, -111px) rotate(14deg)',
        transformOrigin: '18px 111px',
        filter: 'drop-shadow(5px 10px 8px rgba(0,0,0,0.34))',
      }}
    >
      <svg width="34" height="114" viewBox="0 0 34 114" fill="none">
        <rect x="7" y="4" width="20" height="10" rx="4" fill={cap} />
        <rect x="6" y="12" width="22" height="72" rx="3" fill={body} />
        <rect x="6" y="12" width="7" height="72" rx="2" fill={highlight} opacity="0.55" />
        <rect x="21" y="12" width="7" height="72" rx="2" fill={shade} opacity="0.55" />
        <path d="M8 84h18l-3 15H11L8 84Z" fill={cap} />
        <path d="M11 99h12l-2 4H13l-2-4Z" fill="#2c2925" opacity="0.2" />
        <path d="M13 103h8l-1.5 8-5-1.5-1.5-6.5Z" fill={body} />
      </svg>
    </div>
  )
}

interface PageFaceProps {
  book: BookMeta
  spreadIdx: number
  side: 'left' | 'right'
  pages: SpreadPage[]
  strokes: HighlightStroke[]
  stageIsLight: boolean
  interactive: boolean
  showCornerCurl?: boolean
  onStartBook: (bookId: string) => void
}

/** Single crisp archival paper leaf (either verso/left or recto/right) with inline strokes. */
function PageFace({
  book,
  spreadIdx,
  side,
  pages,
  strokes,
  stageIsLight,
  interactive,
  showCornerCurl = false,
  onStartBook,
}: PageFaceProps) {
  const isLeft = side === 'left'
  const isTitleSpread = spreadIdx === 0
  const pageData = isTitleSpread
    ? undefined
    : isLeft
      ? pages[(spreadIdx - 1) * 2]
      : pages[(spreadIdx - 1) * 2 + 1]
  const pageNum = isTitleSpread
    ? isLeft
      ? 2
      : 3
    : isLeft
      ? (spreadIdx - 1) * 2 + 1
      : (spreadIdx - 1) * 2 + 2
  const isOpeningChapter = !isTitleSpread && isLeft && pageNum === 1

  const paperBg = isLeft
    ? 'linear-gradient(90deg, #eae5d9 0%, #f4f1ea 9%, #f7f4ec 72%, #eae4d8 93%, #c5bdb0 100%)'
    : 'linear-gradient(270deg, #eae5d9 0%, #f4f1ea 9%, #f7f4ec 72%, #eae4d8 93%, #c5bdb0 100%)'

  const gutterBg = isLeft
    ? 'linear-gradient(90deg, transparent 0%, rgba(28,22,16,0.06) 45%, rgba(28,22,16,0.24) 100%)'
    : 'linear-gradient(270deg, transparent 0%, rgba(28,22,16,0.06) 45%, rgba(28,22,16,0.22) 100%)'

  return (
    <div
      className={`group/page relative flex h-full w-full min-h-0 flex-col justify-between overflow-hidden px-[clamp(18px,2.8vw,38px)] py-[clamp(16px,2.4vw,30px)] ${
        isLeft ? 'pr-[clamp(22px,3.2vw,42px)]' : 'pl-[clamp(22px,3.2vw,42px)]'
      }`}
      style={{ background: paperBg }}
    >
      {/* Fine archival paper grain */}
      <div
        aria-hidden="true"
        className="press-cloth-grain pointer-events-none absolute inset-0 z-10 opacity-[0.06]"
      />

      {/* Cylindrical inner spine gutter shadow */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-y-0 z-10 w-9 sm:w-12 ${
          isLeft ? 'right-0' : 'left-0'
        }`}
        style={{ background: gutterBg }}
      />

      {/* Warm reading-lamp illumination layer in Night / dark stage themes (below highlighter ink) */}
      {!stageIsLight && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[15] mix-blend-multiply"
          style={{
            background: isLeft
              ? 'radial-gradient(ellipse 135% 75% at 136% 74%, #fffef2 0%, #f1e3bc 34%, #baaa92 68%, #8e806b 100%)'
              : 'radial-gradient(ellipse 135% 75% at 36% 74%, #fffef2 0%, #f1e3bc 34%, #baaa92 68%, #8e806b 100%)',
          }}
        />
      )}

      {/* Subtle corner page-curl shadow on outer edge inviting physical flip */}
      {interactive && showCornerCurl && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute bottom-0 z-20 h-11 w-11 opacity-0 transition-opacity duration-200 group-hover/page:opacity-100 ${
            isLeft ? 'left-0' : 'right-0'
          }`}
          style={{
            background: isLeft
              ? 'linear-gradient(45deg, rgba(28,22,16,0.16) 0%, rgba(244,241,234,0.92) 48%, transparent 52%)'
              : 'linear-gradient(315deg, rgba(28,22,16,0.16) 0%, rgba(244,241,234,0.92) 48%, transparent 52%)',
          }}
        />
      )}

      {isTitleSpread ? (
        isLeft ? (
          <div className="h-full w-full" />
        ) : (
          <>
            <div />
            <div className="relative z-10 mx-auto flex w-full max-w-[15rem] flex-col items-start pl-[10%] text-left text-[#1d1a16]">
              <h2 className="font-press-serif text-[clamp(18px,2.35vw,28px)] font-normal leading-[1.08] tracking-[-0.02em]">
                {book.title}
              </h2>
              <span aria-hidden="true" className="my-2.5 block h-px w-5 bg-[#1d1a16]/75" />
              <p className="font-press-serif text-[clamp(13px,1.45vw,17px)] leading-[1.2] text-[#2c2721]">
                {book.author}
              </p>
              <p className="font-press-mono mt-1.5 text-[clamp(8px,0.75vw,9.5px)] uppercase tracking-[0.14em] text-[#6d6458]">
                {book.year} · Marginalia Edition
              </p>
            </div>
            <div className="relative z-20 flex items-center justify-end">
              {interactive && (
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation()
                    onStartBook(book.id)
                  }}
                  className="font-press-mono cursor-pointer text-[clamp(8px,0.78vw,9.5px)] uppercase tracking-[0.12em] text-[#5e554a] underline decoration-[#5e554a]/45 underline-offset-4 transition-colors hover:text-[#1a1714]"
                >
                  Open full reader [→]
                </button>
              )}
            </div>
          </>
        )
      ) : (
        <>
          {/* Running header */}
          <div
            className={`relative z-10 mb-1.5 flex items-center gap-2 text-[clamp(7px,0.72vw,9px)] uppercase tracking-[0.14em] text-[#756b5e] ${
              isLeft ? 'justify-between' : 'justify-end'
            }`}
          >
            <span className="font-press-mono truncate">
              {isLeft ? book.title : (pageData?.chapterTitle ?? 'Chapter I')}
            </span>
          </div>

          {/* Body paragraphs */}
          {pageData ? (
            <div className="relative z-10 min-h-0 flex-1 overflow-hidden">
              {isOpeningChapter && (
                <div className="mb-2.5 sm:mb-3">
                  <h3 className="font-press-serif text-[clamp(16px,1.9vw,22px)] leading-[1.1] tracking-[-0.015em] text-[#1a1714]">
                    {pageData.chapterTitle}
                  </h3>
                  <div className="mt-1.5 h-px w-8 bg-[#1a1714]/25" />
                </div>
              )}
              <div
                className="space-y-1.5 font-editorial text-[clamp(10px,1.08vw,12.5px)] leading-[1.54] text-[#1f1b17]"
                style={{ textAlign: 'justify', hyphens: 'auto' }}
              >
                {pageData.paragraphs.map((para, pIdx) => (
                  <p
                    key={pIdx}
                    className={!isOpeningChapter || pIdx > 0 ? 'indent-3.5' : undefined}
                  >
                    {para}
                  </p>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex-1" />
          )}

          {/* Margin glossary footnote */}
          {pageData?.noteTerm && pageData?.noteMeaning && (
            <aside className="relative z-10 mt-1.5 pt-1">
              <div className="mb-1 h-px w-8 bg-[#1a1714]/25" />
              <p className="font-editorial text-[clamp(8.5px,0.88vw,10.5px)] leading-[1.35] text-[#4e463b]">
                <span className="font-semibold text-[#1a1714]">{pageData.noteTerm}:</span>{' '}
                {pageData.noteMeaning}
              </p>
            </aside>
          )}

          {/* Footer folio */}
          <div className="relative z-20 mt-1 flex items-center justify-between gap-2 pt-0.5">
            {isLeft ? (
              <span className="font-press-mono text-[clamp(7.5px,0.75vw,9.5px)] tabular-nums text-[#6d6458]">
                {pageNum}
              </span>
            ) : (
              <>
                {interactive ? (
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation()
                      onStartBook(book.id)
                    }}
                    className="font-press-mono cursor-pointer text-[clamp(7.5px,0.76vw,9.5px)] uppercase tracking-[0.1em] text-[#7a3425] underline decoration-[#7a3425]/45 underline-offset-4 transition-opacity hover:opacity-75"
                  >
                    Open full reader [→]
                  </button>
                ) : (
                  <span />
                )}
                <span className="font-press-mono text-[clamp(7.5px,0.75vw,9.5px)] tabular-nums text-[#6d6458]">
                  {pageNum}
                </span>
              </>
            )}
          </div>
        </>
      )}

      {/* Highlighter ink layer cropped cleanly to this half-spread (moves physically during page flip!) */}
      {strokes.length > 0 && (
        <svg
          aria-hidden="true"
          viewBox={isLeft ? '0 0 500 700' : '500 0 500 700'}
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 z-20 h-full w-full overflow-hidden mix-blend-multiply"
        >
          {strokes.map((stroke, idx) => {
            if (stroke.points.length === 0) return null
            const pts = stroke.points
              .map(
                ([nx, ny], ptIdx) =>
                  `${ptIdx === 0 ? 'M' : 'L'}${(nx * 1000).toFixed(1)},${(ny * 700).toFixed(1)}`,
              )
              .join(' ')
            const d =
              stroke.points.length === 1
                ? `${pts} l 0.1 0.1`
                : pts
            return (
              <path
                key={idx}
                d={d}
                fill="none"
                stroke={INK_COLOR[stroke.ink]}
                strokeWidth="17"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )
          })}
        </svg>
      )}
    </div>
  )
}

interface SpreadCompositeProps {
  book: BookMeta
  pages: SpreadPage[]
  clampedSpread: number
  totalSpreads: number
  flip: FlipState | null
  strokesBySpread: Record<number, HighlightStroke[]>
  liveStroke: HighlightStroke | null
  stageIsLight: boolean
  interactive: boolean
  onStartBook: (bookId: string) => void
  onFlipTransitionEnd: () => void
}

/** Complete two-page physical flip-book assembly reused at 1x and inside the circular magnifier loupe. */
function SpreadComposite({
  book,
  pages,
  clampedSpread,
  totalSpreads,
  flip,
  strokesBySpread,
  liveStroke,
  stageIsLight,
  interactive,
  onStartBook,
  onFlipTransitionEnd,
}: SpreadCompositeProps) {
  const strokesFor = useCallback(
    (idx: number) => {
      const base = strokesBySpread[idx] ?? []
      return liveStroke && idx === clampedSpread ? [...base, liveStroke] : base
    },
    [strokesBySpread, liveStroke, clampedSpread],
  )

  const leftSpreadIdx =
    flip && flip.dir === 'prev' ? flip.toIdx : flip ? flip.fromIdx : clampedSpread
  const rightSpreadIdx =
    flip && flip.dir === 'next' ? flip.toIdx : flip ? flip.fromIdx : clampedSpread

  const flipProgress = flip ? Math.sin((Math.abs(flip.deg) * Math.PI) / 180) : 0

  return (
    <div className="relative grid h-full w-full grid-cols-2 rounded-[2px] bg-[#f4f1ea] [transform-style:preserve-3d]">
      {/* Left base page */}
      <div className="relative h-full min-h-0 overflow-hidden [transform-style:preserve-3d]">
        <PageFace
          book={book}
          spreadIdx={leftSpreadIdx}
          side="left"
          pages={pages}
          strokes={strokesFor(leftSpreadIdx)}
          stageIsLight={stageIsLight}
          interactive={interactive && !flip}
          showCornerCurl={leftSpreadIdx > 0}
          onStartBook={onStartBook}
        />
      </div>

      {/* Right base page */}
      <div className="relative h-full min-h-0 overflow-hidden [transform-style:preserve-3d]">
        <PageFace
          book={book}
          spreadIdx={rightSpreadIdx}
          side="right"
          pages={pages}
          strokes={strokesFor(rightSpreadIdx)}
          stageIsLight={stageIsLight}
          interactive={interactive && !flip}
          showCornerCurl={rightSpreadIdx < totalSpreads - 1}
          onStartBook={onStartBook}
        />
      </div>

      {/* Dynamic under-leaf shadow cast across the resting spread while a sheet turns */}
      {flip && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-y-0 z-20 w-1/2 ${
            Math.abs(flip.deg) < 90
              ? flip.dir === 'next'
                ? 'right-0'
                : 'left-0'
              : flip.dir === 'next'
                ? 'left-0'
                : 'right-0'
          }`}
          style={{
            background:
              flip.dir === 'next'
                ? Math.abs(flip.deg) < 90
                  ? `linear-gradient(90deg, rgba(0,0,0,${(flipProgress * 0.24).toFixed(3)}) 0%, transparent 55%)`
                  : `linear-gradient(270deg, rgba(0,0,0,${(flipProgress * 0.22).toFixed(3)}) 0%, transparent 55%)`
                : Math.abs(flip.deg) < 90
                  ? `linear-gradient(270deg, rgba(0,0,0,${(flipProgress * 0.24).toFixed(3)}) 0%, transparent 55%)`
                  : `linear-gradient(90deg, rgba(0,0,0,${(flipProgress * 0.22).toFixed(3)}) 0%, transparent 55%)`,
          }}
        />
      )}

      {/* Center stitched spine crease */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-1/2 z-20 w-[2px] -translate-x-1/2"
        style={{
          background:
            'linear-gradient(180deg, rgba(0,0,0,0.18), rgba(0,0,0,0.34) 50%, rgba(0,0,0,0.2))',
        }}
      />

      {/* True two-sided 3D turning leaf carrying real typography & highlights on both faces */}
      {flip && (
        <div
          onTransitionEnd={(e) => {
            if (e.propertyName === 'transform' && e.target === e.currentTarget) {
              onFlipTransitionEnd()
            }
          }}
          className={`pointer-events-none absolute inset-y-0 z-30 w-1/2 [transform-style:preserve-3d] ${
            flip.dir === 'next' ? 'left-1/2 origin-left' : 'left-0 origin-right'
          }`}
          style={{
            transform: `rotateY(${flip.deg}deg)`,
            transition: flip.animating
              ? 'transform 560ms cubic-bezier(0.32, 0.08, 0.24, 1)'
              : 'none',
          }}
        >
          {/* Front face of the turning leaf (outgoing page) */}
          <div
            className="absolute inset-0 overflow-hidden shadow-[0_8px_28px_rgba(0,0,0,0.22)] [backface-visibility:hidden]"
            style={{ transform: 'rotateY(0deg)' }}
          >
            <PageFace
              book={book}
              spreadIdx={flip.fromIdx}
              side={flip.dir === 'next' ? 'right' : 'left'}
              pages={pages}
              strokes={strokesFor(flip.fromIdx)}
              stageIsLight={stageIsLight}
              interactive={false}
              onStartBook={onStartBook}
            />
          </div>

          {/* Back face of the turning leaf (incoming page) */}
          <div
            className="absolute inset-0 overflow-hidden shadow-[0_8px_28px_rgba(0,0,0,0.22)] [backface-visibility:hidden]"
            style={{ transform: 'rotateY(180deg)' }}
          >
            <PageFace
              book={book}
              spreadIdx={flip.toIdx}
              side={flip.dir === 'next' ? 'left' : 'right'}
              pages={pages}
              strokes={strokesFor(flip.toIdx)}
              stageIsLight={stageIsLight}
              interactive={false}
              onStartBook={onStartBook}
            />
          </div>
        </div>
      )}
    </div>
  )
}

/**
 * Centered physical 3D open-book flip reader layered over the shelf stage:
 * patterned endpaper rim, two-sided 3D page-turning leaves with drag-to-flip,
 * Night reading lamp lighting, 1.55x optical magnifier loupe, and chisel-nib highlighter pen.
 */
export default function OpenBookSpread({
  book,
  palette,
  pages,
  stageIsLight,
  onClose,
  onStartBook,
}: Props) {
  const [spreadIdx, setSpreadIdx] = useState(0)
  const [flip, setFlip] = useState<FlipState | null>(null)
  const [toolMode, setToolMode] = useState<ToolMode>('none')
  const [penInk, setPenInk] = useState<HighlighterInk>('yellow')
  const [strokesBySpread, setStrokesBySpread] = useState<Record<number, HighlightStroke[]>>({})
  const [liveStroke, setLiveStroke] = useState<HighlightStroke | null>(null)
  const [loupePos, setLoupePos] = useState<{
    x: number
    y: number
    w: number
    h: number
  } | null>(null)
  const [cursorLocalPos, setCursorLocalPos] = useState<{ x: number; y: number } | null>(null)

  const spreadBoxRef = useRef<HTMLDivElement | null>(null)
  const isDrawingRef = useRef(false)
  const flipDragRef = useRef<{
    dir: TurnDirection
    startX: number
    halfW: number
    fromIdx: number
    toIdx: number
    moved: boolean
    lastDeg: number
  } | null>(null)
  const flipRafRef = useRef<number | null>(null)
  const flipFallbackTimerRef = useRef<number | null>(null)

  const chapterSpreads = pages.length > 0 ? Math.ceil(pages.length / 2) : 0
  const totalSpreads = 1 + chapterSpreads
  const clampedSpread = Math.min(spreadIdx, totalSpreads - 1)

  const clearFlipTimers = useCallback(() => {
    if (flipRafRef.current !== null) {
      window.cancelAnimationFrame(flipRafRef.current)
      flipRafRef.current = null
    }
    if (flipFallbackTimerRef.current !== null) {
      window.clearTimeout(flipFallbackTimerRef.current)
      flipFallbackTimerRef.current = null
    }
  }, [])

  const finishFlipTransition = useCallback(() => {
    clearFlipTimers()
    setFlip((prev) => {
      if (!prev) return null
      if (prev.commitOnEnd) setSpreadIdx(prev.toIdx)
      return null
    })
  }, [clearFlipTimers])

  const animateFlip = useCallback(
    (fromIdx: number, toIdx: number, startDeg: number, commitOnEnd: boolean) => {
      clearFlipTimers()
      const dir: TurnDirection = toIdx > fromIdx ? 'next' : 'prev'
      const targetDeg = commitOnEnd ? (dir === 'next' ? -180 : 180) : 0
      setFlip({ fromIdx, toIdx, dir, deg: startDeg, animating: false, commitOnEnd })
      flipRafRef.current = window.requestAnimationFrame(() => {
        flipRafRef.current = window.requestAnimationFrame(() => {
          setFlip((cur) => (cur ? { ...cur, animating: true, deg: targetDeg } : null))
          flipFallbackTimerRef.current = window.setTimeout(finishFlipTransition, 620)
        })
      })
    },
    [clearFlipTimers, finishFlipTransition],
  )

  const goToSpread = useCallback(
    (nextIdx: number) => {
      const baseIdx = flip ? (flip.commitOnEnd ? flip.toIdx : flip.fromIdx) : clampedSpread
      if (flip?.commitOnEnd) {
        setSpreadIdx(flip.toIdx)
      }
      const target = Math.max(0, Math.min(totalSpreads - 1, nextIdx))
      if (target === baseIdx) {
        if (flip) finishFlipTransition()
        return
      }
      setLiveStroke(null)
      isDrawingRef.current = false
      animateFlip(baseIdx, target, 0, true)
    },
    [clampedSpread, totalSpreads, flip, animateFlip, finishFlipTransition],
  )

  useEffect(() => () => clearFlipTimers(), [clearFlipTimers])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        if (toolMode !== 'none') {
          setToolMode('none')
        } else {
          onClose()
        }
      } else if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault()
        const cur = flip?.commitOnEnd ? flip.toIdx : clampedSpread
        goToSpread(cur + 1)
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault()
        const cur = flip?.commitOnEnd ? flip.toIdx : clampedSpread
        goToSpread(cur - 1)
      } else if (e.key === 'Home') {
        e.preventDefault()
        goToSpread(0)
      } else if (e.key === 'End') {
        e.preventDefault()
        goToSpread(totalSpreads - 1)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [clampedSpread, totalSpreads, flip, goToSpread, onClose, toolMode])

  const getLocalPoint = (e: ReactPointerEvent<HTMLDivElement>) => {
    const el = spreadBoxRef.current
    if (!el) return null
    const rect = el.getBoundingClientRect()
    const px = Math.max(0, Math.min(rect.width, e.clientX - rect.left))
    const py = Math.max(0, Math.min(rect.height, e.clientY - rect.top))
    return {
      nx: px / rect.width,
      ny: py / rect.height,
      px,
      py,
      rect,
    }
  }

  const handleSpreadPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    const pt = getLocalPoint(e)
    if (!pt) return

    if (toolMode === 'pen') {
      e.preventDefault()
      e.currentTarget.setPointerCapture(e.pointerId)
      isDrawingRef.current = true
      setCursorLocalPos({ x: pt.px, y: pt.py })
      setLiveStroke({ ink: penInk, points: [[pt.nx, pt.ny]] })
      return
    }

    if (toolMode === 'none') {
      // Allow interactive page grab-and-flip or single click to turn left/right
      if (flip?.animating) return
      const clickedRight = pt.nx >= 0.5
      const dir: TurnDirection = clickedRight ? 'next' : 'prev'
      const toIdx = dir === 'next' ? clampedSpread + 1 : clampedSpread - 1
      if (toIdx < 0 || toIdx >= totalSpreads) return

      e.currentTarget.setPointerCapture(e.pointerId)
      clearFlipTimers()
      flipDragRef.current = {
        dir,
        startX: e.clientX,
        halfW: pt.rect.width / 2,
        fromIdx: clampedSpread,
        toIdx,
        moved: false,
        lastDeg: 0,
      }
      setFlip({
        fromIdx: clampedSpread,
        toIdx,
        dir,
        deg: 0,
        animating: false,
        commitOnEnd: false,
      })
    }
  }

  const handleSpreadPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const pt = getLocalPoint(e)
    if (!pt) return

    if (toolMode === 'magnifier') {
      setLoupePos({ x: pt.px, y: pt.py, w: pt.rect.width, h: pt.rect.height })
      return
    }

    if (toolMode === 'pen') {
      setCursorLocalPos({ x: pt.px, y: pt.py })
      if (!isDrawingRef.current) return
      setLiveStroke((prev) => {
        if (!prev) return prev
        const last = prev.points[prev.points.length - 1]
        if (last && Math.hypot(pt.nx - last[0], pt.ny - last[1]) < 0.0035) return prev
        return { ...prev, points: [...prev.points, [pt.nx, pt.ny]] }
      })
      return
    }

    const drag = flipDragRef.current
    if (drag) {
      const dx = e.clientX - drag.startX
      if (Math.abs(dx) > 6) drag.moved = true
      const rawDeg = (dx / Math.max(120, drag.halfW)) * 180
      const deg =
        drag.dir === 'next'
          ? Math.max(-180, Math.min(0, rawDeg))
          : Math.min(180, Math.max(0, rawDeg))
      drag.lastDeg = deg
      setFlip((prev) => (prev ? { ...prev, deg, animating: false } : null))
    }
  }

  const handleSpreadPointerUpOrCancel = () => {
    if (isDrawingRef.current) {
      isDrawingRef.current = false
      setLiveStroke((prev) => {
        if (prev && prev.points.length > 0) {
          setStrokesBySpread((map) => ({
            ...map,
            [clampedSpread]: [...(map[clampedSpread] ?? []), prev],
          }))
        }
        return null
      })
      return
    }

    const drag = flipDragRef.current
    if (drag) {
      flipDragRef.current = null
      if (!drag.moved) {
        // Quick click on left or right page flips the page smoothly
        animateFlip(drag.fromIdx, drag.toIdx, 0, true)
      } else {
        const shouldCommit = Math.abs(drag.lastDeg) >= 52
        animateFlip(drag.fromIdx, drag.toIdx, drag.lastDeg, shouldCommit)
      }
    }
  }

  const handleInkClick = (ink: HighlighterInk) => {
    if (toolMode === 'pen' && penInk === ink) {
      setToolMode('none')
      setCursorLocalPos(null)
    } else {
      setPenInk(ink)
      setToolMode('pen')
      setLoupePos(null)
    }
  }

  const displaySpread = flip?.commitOnEnd ? flip.toIdx : clampedSpread
  const isDisplayTitle = displaySpread === 0
  const displayLeftNum = isDisplayTitle ? 'ii' : (displaySpread - 1) * 2 + 1
  const displayRightNum = isDisplayTitle ? 'iii' : (displaySpread - 1) * 2 + 2

  const currentStrokes = strokesBySpread[clampedSpread] ?? []
  const currentStrokeCount = currentStrokes.length
  const toolbarInk = stageIsLight ? '#181614' : '#ece7de'
  const toolbarMuted = stageIsLight ? 'rgba(24,22,20,0.45)' : 'rgba(236,231,222,0.48)'
  const loupeSize = Math.max(176, Math.min(248, (loupePos?.w ?? 680) * 0.34))
  const loupeRadius = loupeSize / 2

  return (
    <div
      role="dialog"
      aria-label={`${book.title} open book reader preview`}
      className="absolute inset-0 z-30 flex flex-col items-center justify-center px-3 py-1 sm:px-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      {/* Click-outside hit layer */}
      <div
        aria-hidden="true"
        onClick={onClose}
        className="absolute inset-0 transition-colors duration-500"
        style={{
          background: stageIsLight
            ? 'transparent'
            : 'radial-gradient(circle at 50% 48%, rgba(4,4,6,0.38) 0%, rgba(4,4,6,0.62) 100%)',
        }}
      />

      {/* Physical 3D Hardcover Flip Book Container */}
      <div
        className="cr-book-open relative z-10 flex flex-col items-center"
        style={{
          perspective: '1800px',
          width: 'min(90vw, 710px, calc((100dvh - 12rem) * 1.44))',
        }}
      >
        {/* Hardcover cloth board + patterned left/bottom endpaper border */}
        <div
          className="relative aspect-[1.44/1] w-full rounded-[4px] p-[2px_3px_7px_14px] shadow-[0_28px_60px_-14px_rgba(0,0,0,0.55),0_4px_12px_rgba(0,0,0,0.28)]"
          style={
            {
              background: palette.spineBg ?? palette.color,
              transform: 'rotateX(3.5deg)',
              transformStyle: 'preserve-3d',
            } as CSSProperties
          }
        >
          {/* Patterned dark endpaper rim */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-[4px] opacity-85"
            style={{
              backgroundColor: '#1f1d1a',
              backgroundImage: `radial-gradient(${palette.foil}44 1px, transparent 1px), repeating-linear-gradient(45deg, ${palette.foil}26 0 1px, transparent 1px 6px), repeating-linear-gradient(-45deg, ${palette.foil}26 0 1px, transparent 1px 6px)`,
              backgroundSize: '8px 8px, 12px 12px, 12px 12px',
            }}
          />

          {/* Center bottom cloth spine bridge */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-[3px] left-1/2 h-[7px] w-14 -translate-x-1/2 rounded-b-[4px] border-x border-b border-black/35 shadow-sm"
            style={{ background: palette.spineBg ?? palette.color }}
          />

          {/* Layered white/cream paper fore-edges */}
          <div className="relative flex h-full w-full items-stretch rounded-[2px] bg-[#ddd6c6] p-[0_6px_4px] shadow-[inset_0_0_0_1px_rgba(0,0,0,0.16)] [transform-style:preserve-3d]">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-[1px] left-0 w-[6px] rounded-l-[2px]"
              style={{
                background:
                  'repeating-linear-gradient(90deg, #eae4d7 0px, #d0c8b6 1.3px, #f2ede2 2.2px)',
                boxShadow: 'inset -2px 0 3px rgba(0,0,0,0.14)',
              }}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-[1px] right-0 w-[6px] rounded-r-[2px]"
              style={{
                background:
                  'repeating-linear-gradient(90deg, #f2ede2 0px, #d0c8b6 1.3px, #eae4d7 2.2px)',
                boxShadow: 'inset 2px 0 3px rgba(0,0,0,0.14)',
              }}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute bottom-0 left-[6px] right-[6px] h-[4px]"
              style={{
                background: 'linear-gradient(180deg, #d7cfbf 0%, #c4bba8 55%, #aea593 100%)',
              }}
            />

            {/* Interactive two-page flip-book surface */}
            <div
              ref={spreadBoxRef}
              onPointerDown={handleSpreadPointerDown}
              onPointerMove={handleSpreadPointerMove}
              onPointerUp={handleSpreadPointerUpOrCancel}
              onPointerCancel={handleSpreadPointerUpOrCancel}
              onPointerLeave={() => {
                setLoupePos(null)
                setCursorLocalPos(null)
              }}
              className={`relative h-full w-full [transform-style:preserve-3d] ${
                toolMode === 'pen'
                  ? 'cursor-none touch-none'
                  : toolMode === 'magnifier'
                    ? 'cursor-none'
                    : 'cursor-pointer touch-pan-y select-none'
              }`}
            >
              <SpreadComposite
                book={book}
                pages={pages}
                clampedSpread={clampedSpread}
                totalSpreads={totalSpreads}
                flip={flip}
                strokesBySpread={strokesBySpread}
                liveStroke={liveStroke}
                stageIsLight={stageIsLight}
                interactive={toolMode === 'none'}
                onStartBook={onStartBook}
                onFlipTransitionEnd={finishFlipTransition}
              />

              {/* Circular optical magnifier loupe */}
              {toolMode === 'magnifier' && loupePos && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute z-40 overflow-hidden rounded-full shadow-[0_18px_42px_rgba(0,0,0,0.48)]"
                  style={{
                    width: `${loupeSize}px`,
                    height: `${loupeSize}px`,
                    left: `${loupePos.x - loupeRadius}px`,
                    top: `${loupePos.y - loupeRadius}px`,
                    background: stageIsLight ? '#f4f1ea' : '#c8bc9e',
                    border: '3px solid #24211d',
                    boxShadow:
                      '0 18px 42px rgba(0,0,0,0.5), inset 0 0 0 3px #e9e4da, inset 0 0 0 5px #2e2a25',
                  }}
                >
                  <div
                    style={{
                      width: `${loupePos.w}px`,
                      height: `${loupePos.h}px`,
                      transformOrigin: '0 0',
                      transform: `translate(${loupeRadius - loupePos.x * LOUPE_ZOOM}px, ${
                        loupeRadius - loupePos.y * LOUPE_ZOOM
                      }px) scale(${LOUPE_ZOOM})`,
                    }}
                  >
                    <SpreadComposite
                      book={book}
                      pages={pages}
                      clampedSpread={clampedSpread}
                      totalSpreads={totalSpreads}
                      flip={null}
                      strokesBySpread={strokesBySpread}
                      liveStroke={liveStroke}
                      stageIsLight={stageIsLight}
                      interactive={false}
                      onStartBook={onStartBook}
                      onFlipTransitionEnd={() => {}}
                    />
                  </div>
                  <div
                    className="pointer-events-none absolute inset-0 rounded-full"
                    style={{
                      background:
                        'radial-gradient(circle at 28% 24%, rgba(255,255,255,0.22) 0%, transparent 52%)',
                      boxShadow: 'inset 0 0 18px rgba(0,0,0,0.16)',
                    }}
                  />
                </div>
              )}

              {/* Pixel-accurate chisel-nib highlighter marker inside spreadBox local coordinates */}
              {toolMode === 'pen' && cursorLocalPos && (
                <HighlighterCursor x={cursorLocalPos.x} y={cursorLocalPos.y} ink={penInk} />
              )}
            </div>
          </div>
        </div>

        {/* Minimalist Stripe Press floating bar beneath the open book */}
        <div
          className="font-press-mono relative z-20 mt-3.5 flex flex-wrap items-center justify-center gap-3 text-[11px] max-sm:gap-1.5 tracking-[0.12em]"
          style={{ color: toolbarInk }}
        >
          <button
            type="button"
            disabled={displaySpread === 0}
            onClick={() => goToSpread(displaySpread - 1)}
            aria-label="Previous spread"
            className="cr-tap cursor-pointer px-1 py-0.5 transition-opacity hover:opacity-70 disabled:cursor-default disabled:opacity-30"
          >
            [ ← ]
          </button>

          <span className="flex items-center gap-1.5 px-1 text-[11px] tabular-nums">
            <span>{displayLeftNum}</span>
            <svg viewBox="0 0 16 12" className="h-3 w-3.5 opacity-60" fill="none" aria-hidden="true">
              <circle cx="5.2" cy="6" r="3" stroke="currentColor" strokeWidth="1.2" />
              <circle cx="10.8" cy="6" r="3" stroke="currentColor" strokeWidth="1.2" />
            </svg>
            <span>{displayRightNum}</span>
          </span>

          <button
            type="button"
            disabled={displaySpread >= totalSpreads - 1}
            onClick={() => goToSpread(displaySpread + 1)}
            aria-label="Next spread"
            className="cr-tap cursor-pointer px-1 py-0.5 transition-opacity hover:opacity-70 disabled:cursor-default disabled:opacity-30"
          >
            [ → ]
          </button>

          {/* Magnifying glass loupe toggle */}
          <button
            type="button"
            onClick={() => {
              setLoupePos(null)
              setCursorLocalPos(null)
              setToolMode((m) => (m === 'magnifier' ? 'none' : 'magnifier'))
            }}
            aria-pressed={toolMode === 'magnifier'}
            title={
              toolMode === 'magnifier'
                ? 'Close magnifying glass'
                : 'Inspect text with magnifying glass'
            }
            className="cr-tap ml-1 flex h-6 w-6 cursor-pointer items-center justify-center transition-opacity hover:opacity-75"
          >
            {toolMode === 'magnifier' ? (
              <svg viewBox="0 0 18 18" className="h-4 w-4" fill="none" aria-hidden="true">
                <circle cx="9" cy="9" r="6.2" stroke="currentColor" strokeWidth="1.25" />
                <path
                  d="m6.8 6.8 4.4 4.4m0-4.4-4.4 4.4"
                  stroke="currentColor"
                  strokeWidth="1.25"
                  strokeLinecap="round"
                />
              </svg>
            ) : (
              <svg viewBox="0 0 18 18" className="h-4 w-4" fill="none" aria-hidden="true">
                <circle cx="7.8" cy="7.8" r="4.8" stroke="currentColor" strokeWidth="1.25" />
                <path
                  d="M7.8 5.9v3.8M5.9 7.8h3.8M11.4 11.4l3.8 3.8"
                  stroke="currentColor"
                  strokeWidth="1.25"
                  strokeLinecap="round"
                />
              </svg>
            )}
          </button>

          {/* Two-tone highlighter ink swatch (Yellow | Pink) */}
          <div
            role="group"
            aria-label="Highlighter pen color"
            className={`flex h-[13px] w-[22px] overflow-hidden rounded-[2px] pointer-coarse:h-7 pointer-coarse:w-14 pointer-coarse:rounded-md border transition-transform ${
              toolMode === 'pen' ? 'scale-110 ring-1 ring-current ring-offset-2 ring-offset-transparent' : ''
            }`}
            style={{ borderColor: toolbarInk }}
          >
            <button
              type="button"
              onClick={() => handleInkClick('yellow')}
              aria-pressed={toolMode === 'pen' && penInk === 'yellow'}
              title={
                toolMode === 'pen' && penInk === 'yellow'
                  ? 'Put down yellow highlighter'
                  : 'Draw with yellow highlighter'
              }
              className="h-full w-1/2 cursor-pointer bg-[#f6de43] transition-opacity hover:opacity-85"
            />
            <button
              type="button"
              onClick={() => handleInkClick('pink')}
              aria-pressed={toolMode === 'pen' && penInk === 'pink'}
              title={
                toolMode === 'pen' && penInk === 'pink'
                  ? 'Put down pink highlighter'
                  : 'Draw with pink highlighter'
              }
              className="h-full w-1/2 cursor-pointer bg-[#f47bb6] transition-opacity hover:opacity-85"
            />
          </div>

          {currentStrokeCount > 0 && (
            <button
              type="button"
              onClick={() =>
                setStrokesBySpread((prev) => {
                  const next = { ...prev }
                  delete next[clampedSpread]
                  return next
                })
              }
              style={{ color: toolbarMuted }}
              className="cursor-pointer px-1 text-[10px] uppercase tracking-[0.1em] transition-opacity hover:opacity-100"
              title="Erase page highlights"
            >
              [ Clear ]
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Close open book"
            className="cr-tap ml-1 cursor-pointer px-1 py-0.5 transition-opacity hover:opacity-70 max-sm:hidden"
          >
            [ × ]
          </button>
        </div>
      </div>
    </div>
  )
}
