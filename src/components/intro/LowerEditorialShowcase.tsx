import { memo, useEffect, useState, type CSSProperties, type RefObject } from 'react'
import type { BookMeta } from '../../types'
import HardcoverArtwork from './HardcoverArtwork'
import SpineColophon from './SpineColophon'
import { HARDCOVER_PALETTES, type HardcoverPalette } from './hardcoverPalettes'

export interface SpecimenExcerpt {
  id: string
  before: string
  word: string
  after: string
  meaning: string
  plain: string
}

interface Props {
  book?: BookMeta
  shelf: BookMeta[]
  activeSpec: HardcoverPalette
  stageTheme?: 'noon' | 'day' | 'night'
  specimen: SpecimenExcerpt | null
  recap?: string
  characters: { name: string; note: string }[]
  specimenRef: RefObject<HTMLElement | null>
  onSelectBookById: (bookId: string) => void
  onStartBook: (bookId: string) => void
  onOpenSpread: () => void
  onOpenLibrary: () => void
}

interface BandPreview {
  recap?: string
  characters: { name: string; note: string }[]
  openingLine?: string
}

/** Deep archival band tone & high-contrast accent ink so adjacent bands always harmonize cleanly. */
function bandPalette(spec: HardcoverPalette, variant: 'a' | 'b') {
  return {
    bg:
      variant === 'a'
        ? `radial-gradient(circle at 22% 50%, color-mix(in srgb, ${spec.accent} 16%, transparent) 0%, transparent 56%), linear-gradient(180deg, #181715 0%, #141312 100%)`
        : `radial-gradient(circle at 78% 50%, color-mix(in srgb, ${spec.accent} 18%, transparent) 0%, transparent 56%), linear-gradient(180deg, #11100f 0%, #151412 100%)`,
    inkAccent: spec.lightStage ? '#ebd7b0' : spec.foil,
  }
}

/** Interactive floating 3D hardcover volume with all 6 physical faces for 360° inspection. */
function FloatingBook3D({
  book,
  palette,
  tilt = { rx: 0, ry: 0 },
  baseRotateY = -24,
  baseRotateX = 12,
  baseRotateZ = -6,
  dragging = false,
}: {
  book: BookMeta
  palette: HardcoverPalette
  tilt?: { rx: number; ry: number }
  baseRotateY?: number
  baseRotateX?: number
  baseRotateZ?: number
  dragging?: boolean
}) {
  return (
    <div
      style={{ perspective: '1400px' }}
      className="relative flex flex-col items-center justify-center pb-10 pt-5"
    >
      <div
        style={
          {
            '--s': '0.88',
            transform: `rotateX(${baseRotateX + tilt.rx}deg) rotateY(${baseRotateY + tilt.ry}deg) rotateZ(${baseRotateZ}deg)`,
            transformStyle: 'preserve-3d',
          } as CSSProperties
        }
        className={`relative z-10 h-[326px] w-[218px] sm:h-[348px] sm:w-[232px] ${
          dragging ? 'transition-none' : 'transition-transform duration-300 ease-out'
        }`}
      >

        {/* Front cover face (+Z) */}
        <div
          style={{
            transform: 'translateZ(22px)',
            background: palette.color,
          }}
          className="absolute inset-0 overflow-hidden rounded-r-[4px] shadow-[0_12px_24px_rgba(0,0,0,0.22),inset_0_1px_0_rgba(255,255,255,0.18)] [backface-visibility:hidden]"
        >
          <HardcoverArtwork book={book} palette={palette} compact />
          <span
            aria-hidden="true"
            className="press-cloth-grain pointer-events-none absolute inset-0 opacity-[0.07] mix-blend-overlay"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'linear-gradient(90deg, rgba(0,0,0,0.28) 0, rgba(255,255,255,0.16) 4px, rgba(0,0,0,0.24) 9px, transparent 18px)',
            }}
          />
          <span
            aria-hidden="true"
            style={{ background: palette.tabBg, color: palette.tabInk }}
            className="pointer-events-none absolute right-0 top-0 flex h-7 w-7 items-center justify-center shadow-sm"
          >
            <SpineColophon className="h-4 w-4" />
          </span>
        </div>

        {/* Stamped cloth Back Cover (-Z) for 360° free rotation */}
        <div
          aria-hidden="true"
          style={{
            transform: 'rotateY(180deg) translateZ(22px)',
            background: palette.color,
            color: palette.coverInk,
          }}
          className="absolute inset-0 flex flex-col items-center justify-between overflow-hidden rounded-l-[4px] px-7 py-9 text-center shadow-[0_12px_24px_rgba(0,0,0,0.22)] [backface-visibility:hidden]"
        >
          <span
            className="press-cloth-grain pointer-events-none absolute inset-0 opacity-[0.08] mix-blend-overlay"
          />
          <span
            style={{ borderColor: `color-mix(in srgb, ${palette.coverInk} 28%, transparent)` }}
            className="pointer-events-none absolute inset-3 rounded-[2px] border"
          />
          <SpineColophon className="relative h-6 w-6 opacity-80" />
          {book.blurb && (
            <p className="relative line-clamp-5 font-editorial text-[11px] leading-relaxed opacity-80">
              {book.blurb}
            </p>
          )}
          <span className="font-press-mono relative text-[8px] uppercase tracking-[0.18em] opacity-70">
            Marginalia · {book.year}
          </span>
        </div>

        {/* 3D Left Cloth Spine (-X) */}
        <div
          style={{
            width: '44px',
            left: '-22px',
            transform: 'rotateY(-90deg)',
            color: palette.spineInk,
            background: `linear-gradient(90deg, rgba(255,255,255,0.14), rgba(0,0,0,0.22)), ${palette.spineBg ?? palette.color}`,
          }}
          className="absolute inset-y-0 flex flex-col items-center justify-between overflow-hidden rounded-l-[2px] px-1 py-4 [backface-visibility:hidden]"
        >
          <span className="whitespace-nowrap font-sans text-[7.5px] leading-none opacity-85 [writing-mode:vertical-rl]">
            {book.author}
          </span>
          <span className="font-press-serif my-auto truncate whitespace-nowrap text-[14px] leading-none [writing-mode:vertical-rl]">
            {book.title}
          </span>
          <SpineColophon className="h-4 w-4 shrink-0 opacity-75" />
        </div>

        {/* 3D Right Paper Fore-edge (+X) */}
        <div
          aria-hidden="true"
          style={{
            width: '40px',
            right: '-20px',
            transform: 'rotateY(90deg)',
            background:
              'repeating-linear-gradient(90deg, #ede6d6 0px, #d7cebd 1.5px, #f3eee2 2.6px)',
          }}
          className="absolute inset-y-[4px] [backface-visibility:hidden]"
        />

        {/* 3D Top Paper Head-edge (+Y) */}
        <div
          aria-hidden="true"
          style={{
            height: '40px',
            top: '-20px',
            transform: 'rotateX(90deg)',
            background:
              'repeating-linear-gradient(180deg, #ede6d6 0px, #d2c9b7 1.5px, #f3eee2 2.6px)',
          }}
          className="absolute inset-x-[4px] [backface-visibility:hidden]"
        />

        {/* 3D Bottom Paper Tail-edge (-Y) */}
        <div
          aria-hidden="true"
          style={{
            height: '40px',
            bottom: '-20px',
            transform: 'rotateX(-90deg)',
            background:
              'repeating-linear-gradient(180deg, #eae3d2 0px, #cfc5b3 1.5px, #f2ede0 2.6px)',
          }}
          className="absolute inset-x-[4px] [backface-visibility:hidden]"
        />
      </div>

      {/* Studio ground shadow positioned outside preserve-3d so rotating never overlaps any face */}
      <div
        aria-hidden="true"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(0, 0, 0, 0.28) 0%, rgba(0, 0, 0, 0.11) 48%, transparent 74%)',
        }}
        className="pointer-events-none absolute bottom-1 z-0 h-8 w-[210px] rounded-full blur-[6px] sm:w-[228px]"
      />
    </div>
  )
}

/**
 * Stripe Press-inspired lower editorial showcase: interactive 3D floating edition dossier,
 * atmospheric floating-book apparatus bands, live voice preview, and tactile cloth theme swatches.
 */
export default memo(function LowerEditorialShowcase({
  book,
  shelf,
  activeSpec,
  stageTheme = 'noon',
  specimen,
  recap,
  characters,
  specimenRef,
  onSelectBookById,
  onStartBook,
  onOpenSpread,
  onOpenLibrary,
}: Props) {
  const [spinState, setSpinState] = useState<{ bookId?: string; rx: number; ry: number }>({
    rx: 0,
    ry: 0,
  })
  const [draggingBook, setDraggingBook] = useState(false)
  const [dragOrigin, setDragOrigin] = useState<{
    x: number
    y: number
    rx: number
    ry: number
  } | null>(null)
  const [charState, setCharState] = useState<{ bookId?: string; idx: number }>({ idx: 0 })
  const [speechBookId, setSpeechBookId] = useState<string | null>(null)
  const [speechRate, setSpeechRate] = useState<1 | 1.25>(1)
  const [bandCache, setBandCache] = useState<Record<string, BandPreview>>({})

  const companionBooks = shelf.filter((b) => b.id !== book?.id)
  const featureBookA = companionBooks[0] ?? book
  const featureBookB = companionBooks[1] ?? companionBooks[0] ?? book
  const featureSpecA =
    (featureBookA && HARDCOVER_PALETTES[featureBookA.id]) || activeSpec
  const featureSpecB =
    (featureBookB && HARDCOVER_PALETTES[featureBookB.id]) || activeSpec

  useEffect(() => {
    const targetIds = [featureBookA?.id, featureBookB?.id].filter(
      (id): id is string => Boolean(id) && id !== book?.id && !bandCache[id],
    )
    if (targetIds.length === 0) return
    let stale = false
    for (const targetId of new Set(targetIds)) {
      fetch(`${import.meta.env.BASE_URL}books/${targetId}/chapter-1.json`)
        .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
        .then((data: { recap?: string; characters?: { name: string; note: string }[]; paragraphs?: { text?: string }[] }) => {
          if (stale) return
          const firstPara = (data.paragraphs ?? []).find((p) => p.text)?.text
          setBandCache((prev) => ({
            ...prev,
            [targetId]: {
              recap: data.recap,
              characters: (data.characters ?? []).slice(0, 3),
              openingLine: firstPara,
            },
          }))
        })
        .catch(() => {
          /* ignore offline fetch failures */
        })
    }
    return () => {
      stale = true
    }
  }, [featureBookA?.id, featureBookB?.id, book?.id, bandCache])

  const activeSpin =
    spinState.bookId === book?.id ? { rx: spinState.rx, ry: spinState.ry } : { rx: 0, ry: 0 }
  const activeCharIdx = charState.bookId === featureBookA?.id ? charState.idx : 0
  const speaking = Boolean(featureBookB?.id && speechBookId === featureBookB.id)

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel()
      }
    }
  }, [featureBookB?.id])

  const featureAData: BandPreview =
    featureBookA?.id === book?.id
      ? {
          recap,
          characters,
          openingLine: specimen ? `${specimen.before}${specimen.word}${specimen.after}` : undefined,
        }
      : (bandCache[featureBookA?.id ?? ''] ?? { characters: [] })

  const featureBData: BandPreview =
    featureBookB?.id === book?.id
      ? {
          recap,
          characters,
          openingLine: specimen ? `${specimen.before}${specimen.word}${specimen.after}` : undefined,
        }
      : (bandCache[featureBookB?.id ?? ''] ?? { characters: [] })

  const toggleSampleSpeech = () => {
    const activeId = featureBookB?.id ?? '__default__'
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setSpeechBookId((prev) => (prev === activeId ? null : activeId))
      return
    }
    if (speaking) {
      window.speechSynthesis.cancel()
      setSpeechBookId(null)
      return
    }
    const line =
      featureBData.openingLine ??
      featureBData.recap ??
      `${featureBookB?.title ?? 'Marginalia'} — ${featureBookB?.author ?? 'Classic Edition'}.`
    const utter = new SpeechSynthesisUtterance(line)
    utter.rate = speechRate
    utter.onend = () => setSpeechBookId((prev) => (prev === activeId ? null : prev))
    utter.onerror = () => setSpeechBookId((prev) => (prev === activeId ? null : prev))
    window.speechSynthesis.cancel()
    setSpeechBookId(activeId)
    window.speechSynthesis.speak(utter)
  }

  const isLightDossier =
    stageTheme === 'day'
      ? true
      : stageTheme === 'night'
        ? false
        : Boolean(activeSpec.lightStage)
  const dossierInk = isLightDossier ? '#191714' : '#f7f7f5'
  const dossierMuted = isLightDossier ? 'rgba(25,23,20,0.68)' : 'rgba(247,247,245,0.72)'
  const dossierLine = isLightDossier ? 'rgba(25,23,20,0.16)' : 'rgba(255,255,255,0.16)'
  const dossierAccent =
    stageTheme === 'day' && !activeSpec.lightStage
      ? '#191714'
      : stageTheme === 'night' && activeSpec.lightStage
        ? '#f5f2eb'
        : activeSpec.foil

  const bandA = bandPalette(featureSpecA, 'a')
  const bandB = bandPalette(featureSpecB, 'b')
  const safeChar = featureAData.characters[activeCharIdx] ?? featureAData.characters[0]

  const jumpToSpecimen = () => {
    const el = specimenRef.current
    if (!el) return
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    window.scrollTo({
      top: Math.max(0, el.getBoundingClientRect().top + window.scrollY),
      behavior: reduced ? 'auto' : 'smooth',
    })
  }

  return (
    <main id="main-content" tabIndex={-1}>
      {/* 1. Dark Stripe Press-style Editorial Intro & Apparatus Gallery right below the shelf */}
      <section
        id="apparatus"
        className="relative border-t border-white/15 bg-[#0d0c0b] text-[#f4efe4]"
      >
        <span
          aria-hidden="true"
          className="press-cloth-grain pointer-events-none absolute inset-0 opacity-[0.045] mix-blend-overlay"
        />

        <div className="relative mx-auto max-w-[1440px] px-4 pb-12 pt-14 sm:px-7 sm:pb-16 sm:pt-20">
          <p className="font-press-mono text-[11px] uppercase tracking-[0.14em] text-[#9b948a]">
            [ Recaps, Studio Audio, and Personal Library ]
          </p>
          <h2 className="font-press-serif mt-3 text-[clamp(3.2rem,5.4vw,5.25rem)] font-normal leading-[0.94] tracking-[-0.03em] text-[#f4efe4]">
            The Reading Apparatus:
          </h2>
          <p className="mt-5 max-w-lg text-[15px] leading-[1.6] text-[#d6cfc3] sm:text-[16px]">
            Classic literature shouldn’t trap you across open dictionary tabs. Every Marginalia
            volume pairs unabridged texts with spoiler-safe character ledgers, offline studio voice,
            and your own EPUB or PDF editions.
          </p>
        </div>

        {/* Full-bleed Painterly Floating Book Showcase Band 01: Recaps + Cast Ledger */}
        {featureBookA && (
          <div
            style={{ background: bandA.bg }}
            className="relative overflow-hidden border-y border-white/10 text-[#f4efe4]"
          >
            <img
              src={`${import.meta.env.BASE_URL}covers/shelf/${encodeURIComponent(featureBookA.id)}.webp`}
              alt=""
              aria-hidden="true"
              draggable={false}
              className="pointer-events-none absolute inset-0 h-full w-full scale-125 object-cover opacity-[0.06] blur-3xl select-none"
            />
            <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-5 py-14 sm:px-8 md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.25fr)] md:py-16">
              <button
                type="button"
                onClick={() => {
                  onSelectBookById(featureBookA.id)
                  jumpToSpecimen()
                }}
                aria-label={`Inspect ${featureBookA.title} edition`}
                className="group cursor-pointer text-left"
              >
                <div className="transition-transform duration-500 group-hover:-translate-y-2">
                  <FloatingBook3D
                    book={featureBookA}
                    palette={featureSpecA}
                    baseRotateY={-22}
                    baseRotateX={14}
                    baseRotateZ={-10}
                  />
                </div>
                <p
                  style={{ color: bandA.inkAccent }}
                  className="font-press-mono mt-1 text-center text-[10.5px] uppercase tracking-[0.14em]"
                >
                  [ ▸ Inspect {featureBookA.title} ]
                </p>
              </button>

              <div>
                <p
                  style={{ color: bandA.inkAccent }}
                  className="font-press-mono text-[11px] uppercase tracking-[0.14em]"
                >
                  [ 01 · Spoiler-Safe Recaps & Cast · {featureBookA.title} ]
                </p>
                <h3 className="font-press-serif mt-2.5 text-3xl leading-[1.04] tracking-[-0.02em] sm:text-5xl">
                  Keep track of who’s who
                </h3>
                <p className="mt-3 max-w-xl font-editorial text-lg leading-relaxed text-[#f4efe4]/85">
                  {featureAData.recap ??
                    featureBookA.blurb ??
                    'Concise summaries stop exactly at your bookmark so nothing ahead in the story gets spoiled.'}
                </p>

                {featureAData.characters.length > 0 && (
                  <div className="mt-6 border-t border-white/15 pt-5">
                    <div className="flex flex-wrap gap-2">
                      {featureAData.characters.map((c, idx) => {
                        const active = idx === activeCharIdx
                        return (
                          <button
                            key={c.name}
                            type="button"
                            onClick={() => setCharState({ bookId: featureBookA.id, idx })}
                            style={
                              active
                                ? {
                                    background: bandA.inkAccent,
                                    color: '#161412',
                                    borderColor: bandA.inkAccent,
                                  }
                                : undefined
                            }
                            className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                              active
                                ? ''
                                : 'border-white/25 bg-black/20 text-[#f4efe4]/85 hover:border-white/50'
                            }`}
                          >
                            {c.name}
                          </button>
                        )
                      })}
                    </div>
                    {safeChar && (
                      <p className="mt-3 font-editorial text-sm italic leading-relaxed text-[#f4efe4]/80">
                        {safeChar.note}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Full-bleed Painterly Floating Book Showcase Band 02: Studio Audio + Bring Your Own Books */}
        {featureBookB && (
          <div
            style={{ background: bandB.bg }}
            className="relative overflow-hidden border-b border-white/10 text-[#f4efe4]"
          >
            <img
              src={`${import.meta.env.BASE_URL}covers/shelf/${encodeURIComponent(featureBookB.id)}.webp`}
              alt=""
              aria-hidden="true"
              draggable={false}
              className="pointer-events-none absolute inset-0 h-full w-full scale-125 object-cover opacity-[0.06] blur-3xl select-none"
            />
            <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-5 py-14 sm:px-8 md:grid-cols-[minmax(0,1.25fr)_minmax(0,0.9fr)] md:py-16">
              <div>
                <p
                  style={{ color: bandB.inkAccent }}
                  className="font-press-mono text-[11px] uppercase tracking-[0.14em]"
                >
                  [ 02 · Audio Studio & Personal Library ]
                </p>
                <h3 className="font-press-serif mt-2.5 text-3xl leading-[1.04] tracking-[-0.02em] sm:text-5xl">
                  Listen or bring your own volumes
                </h3>
                <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-[#f4efe4]/80">
                  Play natural narration paragraph-by-paragraph—even offline—or drop in EPUB, PDF,
                  and plain text files to read with the same margin dictionary and review queue.
                </p>

                {/* Interactive narration sampler */}
                <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border border-white/15 bg-black/25 px-5 py-4 backdrop-blur-sm">
                  <div className="flex items-center gap-3.5">
                    <button
                      type="button"
                      onClick={toggleSampleSpeech}
                      style={{
                        background: bandB.inkAccent,
                        color: '#161412',
                      }}
                      className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full font-press-mono text-xs font-medium transition-transform hover:scale-105"
                      aria-label={speaking ? 'Stop narration sample' : 'Play narration sample'}
                    >
                      {speaking ? '■' : '▸'}
                    </button>
                    <div>
                      <p className="text-sm font-medium">
                        {`${featureBookB.title} — Chapter I`}
                      </p>
                      <p className="font-press-mono text-[10px] uppercase tracking-[0.1em] text-[#f4efe4]/65">
                        {speaking ? 'Reading opening line aloud…' : 'Listen to opening passage'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div aria-hidden="true" className="flex h-5 items-end gap-1">
                      {[40, 78, 52, 96, 68, 86, 48, 72, 90, 56].map((h, i) => (
                        <span
                          key={i}
                          style={{
                            height: speaking ? `${((h + i * 17) % 60) + 38}%` : `${h}%`,
                            background: bandB.inkAccent,
                          }}
                          className={`w-[2.5px] rounded-full opacity-80 transition-all duration-300 ${
                            speaking ? 'animate-pulse' : ''
                          }`}
                        />
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => setSpeechRate((r) => (r === 1 ? 1.25 : 1))}
                      className="font-press-mono cursor-pointer border border-white/25 px-2.5 py-1 text-[10.5px] transition-colors hover:border-white/60"
                    >
                      {speechRate}×
                    </button>
                  </div>
                </div>

                {/* Clickable format import badges */}
                <div className="mt-4 grid gap-3 sm:grid-cols-3">
                  {[
                    { ext: '.EPUB', note: 'Chapters & cover art' },
                    { ext: '.PDF', note: 'Reflowed reading view' },
                    { ext: '.TXT', note: 'Auto chapter split' },
                  ].map((item) => (
                    <button
                      key={item.ext}
                      type="button"
                      onClick={onOpenLibrary}
                      className="cursor-pointer border border-white/15 bg-black/20 p-3.5 text-left transition-colors hover:border-white/45 hover:bg-black/35"
                    >
                      <span
                        style={{ color: bandB.inkAccent }}
                        className="font-press-mono text-[10.5px] uppercase tracking-[0.14em]"
                      >
                        [ {item.ext} ]
                      </span>
                      <p className="mt-1 text-xs text-[#f4efe4]/80">{item.note}</p>
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  onSelectBookById(featureBookB.id)
                  jumpToSpecimen()
                }}
                aria-label={`Inspect ${featureBookB.title} edition`}
                className="group cursor-pointer text-left"
              >
                <div className="transition-transform duration-500 group-hover:-translate-y-2">
                  <FloatingBook3D
                    book={featureBookB}
                    palette={featureSpecB}
                    baseRotateY={22}
                    baseRotateX={12}
                    baseRotateZ={9}
                  />
                </div>
                <p
                  style={{ color: bandB.inkAccent }}
                  className="font-press-mono mt-1 text-center text-[10.5px] uppercase tracking-[0.14em]"
                >
                  [ ▸ Inspect {featureBookB.title} ]
                </p>
              </button>
            </div>
          </div>
        )}
      </section>

      {/* 2. Book-themed Edition Dossier with cursor-reactive 3D floating volume (reached via View Details / + Book details +) */}
      {book && (
        <section
          ref={specimenRef}
          id="specimen"
          aria-live="polite"
          style={
            {
              '--dossier-top':
                stageTheme === 'day'
                  ? '#f5f3ec'
                  : stageTheme === 'night'
                    ? '#090909'
                    : isLightDossier
                      ? activeSpec.stage
                      : `color-mix(in srgb, ${activeSpec.stage} 86%, #141210)`,
              '--dossier-bottom':
                stageTheme === 'day'
                  ? '#eae5da'
                  : stageTheme === 'night'
                    ? '#111111'
                    : isLightDossier
                      ? `color-mix(in srgb, ${activeSpec.stage} 88%, #dcd3c6)`
                      : `color-mix(in srgb, ${activeSpec.color} 34%, #141210)`,
              color: dossierInk,
              borderColor: dossierLine,
            } as CSSProperties
          }
          className="cr-dossier-surface flex min-h-dvh items-center border-t"
        >
          <div className="mx-auto w-full max-w-6xl px-5 py-10 sm:px-8 sm:py-12">
            <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.25fr)] lg:gap-16">
              {/* Left: Open-stage 360° draggable 3D hardcover volume (no framing box or tab buttons) */}
              <div className="flex flex-col items-center">
                <div
                  role="application"
                  aria-roledescription="3D book viewer"
                  aria-label={`Interactive 3D edition of ${book.title}. Drag or use arrow keys to rotate, double-click to reset.`}
                  tabIndex={0}
                  onPointerDown={(e) => {
                    if (e.button !== 0) return
                    e.currentTarget.setPointerCapture(e.pointerId)
                    setDraggingBook(true)
                    setDragOrigin({
                      x: e.clientX,
                      y: e.clientY,
                      rx: activeSpin.rx,
                      ry: activeSpin.ry,
                    })
                  }}
                  onPointerMove={(e) => {
                    if (!draggingBook || !dragOrigin) return
                    const dx = e.clientX - dragOrigin.x
                    const dy = e.clientY - dragOrigin.y
                    const nextRx = Math.max(-52, Math.min(52, dragOrigin.rx - dy * 0.45))
                    const nextRy = dragOrigin.ry + dx * 0.65
                    setSpinState({ bookId: book.id, rx: nextRx, ry: nextRy })
                  }}
                  onPointerUp={() => {
                    setDraggingBook(false)
                    setDragOrigin(null)
                  }}
                  onPointerCancel={() => {
                    setDraggingBook(false)
                    setDragOrigin(null)
                  }}
                  onDoubleClick={() => setSpinState({ bookId: book.id, rx: 0, ry: 0 })}
                  onKeyDown={(e) => {
                    const step = 18
                    if (e.key === 'ArrowLeft') {
                      e.preventDefault()
                      setSpinState({ bookId: book.id, rx: activeSpin.rx, ry: activeSpin.ry - step })
                    } else if (e.key === 'ArrowRight') {
                      e.preventDefault()
                      setSpinState({ bookId: book.id, rx: activeSpin.rx, ry: activeSpin.ry + step })
                    } else if (e.key === 'ArrowUp') {
                      e.preventDefault()
                      setSpinState({
                        bookId: book.id,
                        rx: Math.min(52, activeSpin.rx + step),
                        ry: activeSpin.ry,
                      })
                    } else if (e.key === 'ArrowDown') {
                      e.preventDefault()
                      setSpinState({
                        bookId: book.id,
                        rx: Math.max(-52, activeSpin.rx - step),
                        ry: activeSpin.ry,
                      })
                    } else if (e.key === 'Home' || e.key === '0') {
                      e.preventDefault()
                      setSpinState({ bookId: book.id, rx: 0, ry: 0 })
                    }
                  }}
                  className={`relative flex w-full max-w-[380px] touch-none select-none items-center justify-center py-4 focus-visible:outline-2 focus-visible:outline-offset-4 ${
                    draggingBook ? 'cursor-grabbing' : 'cursor-grab'
                  }`}
                >
                  {/* Soft ambient stage glow blended cleanly behind the hovering book */}
                  <span
                    aria-hidden="true"
                    style={{
                      background: `radial-gradient(circle, color-mix(in srgb, ${activeSpec.color} 32%, transparent) 0%, transparent 68%)`,
                    }}
                    className="pointer-events-none absolute inset-4 rounded-full blur-2xl"
                  />

                  <FloatingBook3D
                    book={book}
                    palette={activeSpec}
                    tilt={activeSpin}
                    baseRotateY={-20}
                    baseRotateX={10}
                    baseRotateZ={-4}
                    dragging={draggingBook}
                  />
                </div>

                <div
                  style={{ color: dossierMuted }}
                  className="font-press-mono mt-1 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[10px] uppercase tracking-[0.12em]"
                >
                  <span>Drag to turn volume</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {book.year} · {book.chapters.length} Chapters
                  </span>
                </div>
              </div>

              {/* Right: Expressive manuscript header + living excerpt + oversized quotation gloss */}
              <div className="flex flex-col justify-between">
                <div>
                  <p
                    style={{ color: dossierAccent }}
                    className="font-press-mono text-[11px] uppercase tracking-[0.14em]"
                  >
                    [ Manuscript · {book.author} ]
                  </p>
                  <h2 className="font-press-serif mt-2.5 text-4xl leading-[0.98] tracking-[-0.025em] sm:text-5xl lg:text-[3.5rem]">
                    {book.title}
                  </h2>
                  <p
                    style={{ color: dossierMuted }}
                    className="font-press-serif mt-2 text-xl italic"
                  >
                    + by {book.author} +
                  </p>

                  {book.blurb && (
                    <p
                      style={{ color: dossierMuted }}
                      className="mt-4 max-w-xl text-[15px] leading-relaxed"
                    >
                      {book.blurb}
                    </p>
                  )}

                  {specimen && (
                    <div
                      style={{ borderColor: dossierLine }}
                      className="mt-5 border-t pt-5"
                    >
                      <p
                        style={{ color: dossierMuted }}
                        className="font-press-mono mb-2.5 text-[10px] uppercase tracking-[0.14em]"
                      >
                        [ Chapter I · Living Margin Excerpt ]
                      </p>
                      <p className="cr-allow-select max-w-xl whitespace-pre-line font-editorial text-xl leading-[1.68]">
                        {specimen.before}
                        <mark
                          style={{
                            background: isLightDossier
                              ? 'rgba(186, 146, 78, 0.24)'
                              : `color-mix(in srgb, ${dossierAccent} 22%, transparent)`,
                            textDecorationColor: dossierAccent,
                          }}
                          className="rounded-[2px] px-1 text-inherit underline decoration-dotted underline-offset-4"
                        >
                          {specimen.word}
                        </mark>
                        {specimen.after}
                      </p>

                      {/* Stripe-Press oversized quotation-mark gloss callout */}
                      <div
                        style={{ borderColor: dossierLine }}
                        className="mt-5 grid gap-4 border-t pt-4 sm:grid-cols-[auto_minmax(0,1fr)]"
                      >
                        <span
                          aria-hidden="true"
                          style={{ color: dossierAccent }}
                          className="font-press-serif select-none text-5xl leading-[0.7]"
                        >
                          “
                        </span>
                        <div>
                          <p
                            style={{ color: dossierAccent }}
                            className="font-press-mono text-[10px] uppercase tracking-[0.14em]"
                          >
                            [ Margin Gloss · {specimen.word} ]
                          </p>
                          <p className="mt-1.5 font-editorial text-lg leading-relaxed">
                            {specimen.meaning}
                          </p>
                          {specimen.plain && (
                            <details
                              key={specimen.id}
                              style={{ borderColor: dossierLine }}
                              className="mt-3.5 border-t pt-3 text-sm"
                            >
                              <summary className="font-press-mono cursor-pointer text-[10.5px] uppercase tracking-[0.1em] underline underline-offset-4">
                                Plain English [+]
                              </summary>
                              <p
                                style={{ color: dossierMuted }}
                                className="mt-2 font-editorial text-[15px] leading-relaxed"
                              >
                                {specimen.plain}
                              </p>
                            </details>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onStartBook(book.id)}
                    style={{
                      background: dossierAccent,
                      color: isLightDossier ? '#f7f3eb' : '#161412',
                    }}
                    className="min-h-11 cursor-pointer rounded-full px-6 text-sm font-medium transition-transform hover:scale-[1.02]"
                  >
                    Read {book.title} →
                  </button>
                  <button
                    type="button"
                    onClick={onOpenSpread}
                    style={{ borderColor: dossierLine, color: dossierInk }}
                    className="min-h-11 cursor-pointer rounded-full border px-5 text-sm font-medium transition-opacity hover:opacity-75"
                  >
                    Preview 3D spread ↑
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}
    </main>
  )
})
