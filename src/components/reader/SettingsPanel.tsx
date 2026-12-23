import {
  Check,
  Clock,
  CloudLightning,
  CloudRain,
  Flame,
  RotateCcw,
  VolumeX,
  Waves,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import {
  DEFAULT_SETTINGS,
  type AmbientSound,
  type FontFamily,
  type LetterSpacingMode,
  type LineSpacing,
  type ModernMode,
  type PageWidth,
  type ReadingLayout,
  type Settings,
  type TextAlignMode,
  type Theme,
} from '../../lib/sync/storage'
import { BOOK_SOUNDS, ROOM_SOUNDS } from '../../lib/reader/roomSounds'
import VoiceSelect from './VoiceSelect'

interface Props {
  open: boolean
  settings: Settings
  todayMinutes?: number
  inBook?: boolean
  book?: { id: string; title: string } | null
  onChange: (next: Settings) => void
  onClose: () => void
}

type StudioTab = 'page' | 'reading'

const TABS: { id: StudioTab; label: string }[] = [
  { id: 'page', label: 'Page' },
  { id: 'reading', label: 'Reading' },
]

const THEMES: { id: Theme; label: string; bg: string; ink: string; accent: string }[] = [
  { id: 'light', label: 'Paper', bg: '#f8f5ef', ink: '#1e1a15', accent: '#8a3b2a' },
  { id: 'sepia', label: 'Sepia', bg: '#f3ebd9', ink: '#2c2218', accent: '#944424' },
  { id: 'dark', label: 'Dark', bg: '#171614', ink: '#ebe5da', accent: '#d99b6c' },
  { id: 'midnight', label: 'Midnight', bg: '#0c0e14', ink: '#e7ebf3', accent: '#95b5d8' },
]

const FONTS: { id: FontFamily; label: string }[] = [
  { id: 'serif', label: 'Serif' },
  { id: 'sans', label: 'Sans' },
  { id: 'dyslexia', label: 'Dyslexia' },
]

const LAYOUTS: { id: ReadingLayout; label: string }[] = [
  { id: 'scroll', label: 'Scroll' },
  { id: 'paginated', label: 'Pages' },
]

const SPACING: { id: LineSpacing; label: string }[] = [
  { id: 'compact', label: 'Tight' },
  { id: 'normal', label: 'Normal' },
  { id: 'relaxed', label: 'Wide' },
]

const WIDTHS: { id: PageWidth; label: string }[] = [
  { id: 'narrow', label: 'Narrow' },
  { id: 'standard', label: 'Medium' },
  { id: 'wide', label: 'Wide' },
]

const ALIGNS: { id: TextAlignMode; label: string }[] = [
  { id: 'left', label: 'Left' },
  { id: 'justify', label: 'Justify' },
]

const TRACKING: { id: LetterSpacingMode; label: string }[] = [
  { id: 'normal', label: 'Normal' },
  { id: 'wide', label: 'Open' },
]

const MODES: { id: ModernMode; label: string }[] = [
  { id: 'off', label: 'Off' },
  { id: 'tap', label: 'On tap' },
  { id: 'always', label: 'Side by side' },
]

const GOALS = [
  { id: '5', label: '5 min' },
  { id: '10', label: '10 min' },
  { id: '20', label: '20 min' },
  { id: '30', label: '30 min' },
]

const RATES = [
  { id: '0.8', label: '0.8×' },
  { id: '1', label: '1×' },
  { id: '1.15', label: '1.15×' },
  { id: '1.3', label: '1.3×' },
  { id: '1.5', label: '1.5×' },
]

const AMBIENTS: { id: AmbientSound; label: string; Icon: LucideIcon }[] = [
  { id: 'off', label: 'Off', Icon: VolumeX },
  { id: 'rain', label: ROOM_SOUNDS.rain.label, Icon: CloudRain },
  { id: 'storm', label: ROOM_SOUNDS.storm.label, Icon: CloudLightning },
  { id: 'hearth', label: ROOM_SOUNDS.hearth.label, Icon: Flame },
  { id: 'library', label: ROOM_SOUNDS.library.label, Icon: Clock },
  { id: 'sea', label: ROOM_SOUNDS.sea.label, Icon: Waves },
]

function isAtDefault(settings: Settings): boolean {
  return (Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]).every(
    (k) => k === 'preferredGenres' || settings[k] === DEFAULT_SETTINGS[k],
  )
}

function Segment<T extends string>({
  value,
  options,
  onPick,
}: {
  value: T
  options: { id: T; label: string }[]
  onPick: (id: T) => void
}) {
  return (
    <div className="grid auto-cols-fr grid-flow-col rounded-lg border border-line bg-bg p-0.5">
      {options.map((o) => {
        const active = value === o.id
        return (
          <button
            key={o.id}
            type="button"
            onClick={() => onPick(o.id)}
            aria-pressed={active}
            className={`cursor-pointer whitespace-nowrap rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
              active
                ? 'bg-card text-ink shadow-xs ring-1 ring-line'
                : 'text-muted hover:text-ink'
            }`}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

function ToggleRow({
  label,
  checked,
  onChange,
}: {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  const id = useId()
  return (
    <label htmlFor={id} className="flex cursor-pointer items-center justify-between gap-3 py-1.5">
      <span className="text-xs font-medium text-ink">{label}</span>
      <input
        id={id}
        type="checkbox"
        role="switch"
        aria-checked={checked}
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="cr-switch"
      />
    </label>
  )
}

export default function SettingsPanel({
  open,
  settings,
  todayMinutes = 0,
  book = null,
  onChange,
  onClose,
}: Props) {
  const titleId = useId()
  const pageTabId = useId()
  const readingTabId = useId()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([])
  const [tab, setTab] = useState<StudioTab>('page')
  const suited = book ? BOOK_SOUNDS[book.id] : undefined

  useEffect(() => {
    const el = dialogRef.current
    if (!el) return
    const canPopover = typeof el.showPopover === 'function' && typeof el.hidePopover === 'function'

    if (open) {
      if (canPopover) {
        if (!el.matches(':popover-open')) {
          try {
            el.showPopover()
          } catch {
            if (!el.open) el.show()
          }
        }
      } else if (!el.open) {
        el.show()
      }
    } else if (canPopover) {
      if (el.matches(':popover-open')) {
        try {
          el.hidePopover()
        } catch {
          if (el.open) el.close()
        }
      }
    } else if (el.open) {
      el.close()
    }
  }, [open])

  useEffect(() => {
    const el = dialogRef.current
    if (!el) return
    const onToggle = (e: Event) => {
      const toggleEvt = e as Event & { newState?: string }
      if (toggleEvt.newState === 'closed') onClose()
    }
    const onNativeClose = () => onClose()
    el.addEventListener('toggle', onToggle)
    el.addEventListener('close', onNativeClose)
    return () => {
      el.removeEventListener('toggle', onToggle)
      el.removeEventListener('close', onNativeClose)
    }
  }, [onClose])

  const handleTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const nextIdx =
      e.key === 'ArrowRight' || e.key === 'ArrowLeft'
        ? (index + 1) % TABS.length
        : e.key === 'Home'
          ? 0
          : e.key === 'End'
            ? TABS.length - 1
            : null
    if (nextIdx === null) return
    e.preventDefault()
    setTab(TABS[nextIdx].id)
    tabRefs.current[nextIdx]?.focus()
  }

  const sliderStyle = {
    '--attr-min': 14,
    '--attr-max': 36,
    '--control-value': settings.fontSize,
  } as CSSProperties

  const custom = !isAtDefault(settings)
  const tabIdMap: Record<StudioTab, string> = { page: pageTabId, reading: readingTabId }

  return (
    <dialog
      ref={dialogRef}
      {...({ popover: 'auto' } as Record<string, string>)}
      aria-labelledby={titleId}
      className="cr-studio fixed inset-x-0 bottom-0 top-auto m-0 max-h-[85svh] w-full overflow-y-auto rounded-t-2xl shadow-xl md:inset-auto md:right-5 md:top-16 md:max-h-[calc(100svh-5rem)] md:w-[21.5rem] md:rounded-2xl"
    >
      {open && (
        <div className="p-4 text-sm">
          {/* Calm header */}
          <div className="flex items-center justify-between gap-2">
            <h1 id={titleId} className="font-editorial text-base font-medium leading-none">
              Reading studio
            </h1>
            <div className="flex items-center gap-1">
              {custom && (
                <button
                  type="button"
                  onClick={() =>
                    onChange({ ...DEFAULT_SETTINGS, preferredGenres: settings.preferredGenres })
                  }
                  aria-label="Reset defaults"
                  title="Reset defaults"
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-muted transition-colors hover:bg-raised hover:text-ink"
                >
                  <RotateCcw size={12} strokeWidth={1.6} aria-hidden="true" />
                  Reset
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close reading studio"
                className="cursor-pointer rounded-lg p-1.5 text-muted transition-colors hover:bg-raised hover:text-ink"
              >
                <X size={16} strokeWidth={1.6} aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* 2 minimal tabs */}
          <div
            role="tablist"
            aria-label="Reading studio sections"
            className="mt-3 grid grid-cols-2 gap-1 rounded-xl border border-line bg-bg p-0.5"
          >
            {TABS.map((item, idx) => {
              const active = tab === item.id
              return (
                <button
                  key={item.id}
                  ref={(el) => {
                    tabRefs.current[idx] = el
                  }}
                  id={tabIdMap[item.id]}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  tabIndex={active ? 0 : -1}
                  onClick={() => setTab(item.id)}
                  onKeyDown={(e) => handleTabKeyDown(e, idx)}
                  className={`cursor-pointer rounded-lg py-1.5 text-xs font-medium transition-colors ${
                    active ? 'bg-card text-ink shadow-xs ring-1 ring-line' : 'text-muted hover:text-ink'
                  }`}
                >
                  {item.label}
                </button>
              )
            })}
          </div>

          {/* TAB 1: Essential Page Controls */}
          <div
            role="tabpanel"
            aria-labelledby={pageTabId}
            hidden={tab !== 'page'}
            className="mt-4 space-y-4"
          >
            {/* Paper swatches */}
            <div className="grid grid-cols-4 gap-2">
              {THEMES.map((t) => {
                const active = settings.theme === t.id
                return (
                  <button
                    key={t.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onChange({ ...settings, theme: t.id })}
                    className={`flex cursor-pointer flex-col items-center gap-1.5 rounded-xl border py-2 text-[11px] font-medium transition-colors ${
                      active
                        ? 'border-accent bg-accent-soft text-ink'
                        : 'border-line bg-bg text-muted hover:text-ink'
                    }`}
                  >
                    <span
                      className="flex h-7 w-7 items-center justify-center rounded-full border border-black/15"
                      style={{ background: t.bg, color: t.ink }}
                      aria-hidden="true"
                    >
                      {active ? (
                        <Check size={12} strokeWidth={2.4} style={{ color: t.accent }} />
                      ) : (
                        <span className="font-editorial text-[11px]">Aa</span>
                      )}
                    </span>
                    {t.label}
                  </button>
                )
              })}
            </div>

            {/* Text size */}
            <div>
              <div className="mb-1 flex items-center justify-between text-xs">
                <label htmlFor="font-size-range" className="font-medium text-muted">
                  Size
                </label>
                <span className="tabular-nums font-medium text-ink">{settings.fontSize}px</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Smaller text"
                  disabled={settings.fontSize <= 14}
                  onClick={() => onChange({ ...settings, fontSize: settings.fontSize - 1 })}
                  className="cursor-pointer rounded-lg border border-line bg-bg px-2.5 py-1 text-xs font-medium hover:bg-raised disabled:opacity-40"
                >
                  A−
                </button>
                <input
                  id="font-size-range"
                  type="range"
                  min={14}
                  max={36}
                  step={1}
                  value={settings.fontSize}
                  aria-valuetext={`${settings.fontSize} pixels`}
                  style={sliderStyle}
                  onChange={(e) => onChange({ ...settings, fontSize: Number(e.target.value) })}
                  className="cr-range flex-1"
                />
                <button
                  type="button"
                  aria-label="Larger text"
                  disabled={settings.fontSize >= 36}
                  onClick={() => onChange({ ...settings, fontSize: settings.fontSize + 1 })}
                  className="cursor-pointer rounded-lg border border-line bg-bg px-2.5 py-1 text-xs font-medium hover:bg-raised disabled:opacity-40"
                >
                  A+
                </button>
              </div>
            </div>

            {/* Typeface & Layout */}
            <div>
              <span className="mb-1.5 block text-xs font-medium text-muted">Typeface</span>
              <Segment
                value={settings.fontFamily}
                options={FONTS}
                onPick={(fontFamily) => onChange({ ...settings, fontFamily })}
              />
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-medium text-muted">Layout</span>
              <Segment
                value={settings.readingLayout}
                options={LAYOUTS}
                onPick={(readingLayout) => onChange({ ...settings, readingLayout })}
              />
            </div>

            {/* Fine-tuning tucked cleanly out of sight */}
            <details className="border-t border-line pt-3">
              <summary className="cursor-pointer select-none text-xs font-medium text-muted hover:text-ink">
                Spacing &amp; alignment
              </summary>
              <div className="mt-3 space-y-3">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <span className="mb-1 block text-[11px] text-muted">Line spacing</span>
                    <Segment
                      value={settings.lineSpacing}
                      options={SPACING}
                      onPick={(lineSpacing) => onChange({ ...settings, lineSpacing })}
                    />
                  </div>
                  <div>
                    <span className="mb-1 block text-[11px] text-muted">Width</span>
                    <Segment
                      value={settings.pageWidth}
                      options={WIDTHS}
                      onPick={(pageWidth) => onChange({ ...settings, pageWidth })}
                    />
                  </div>
                  <div>
                    <span className="mb-1 block text-[11px] text-muted">Align</span>
                    <Segment
                      value={settings.textAlign}
                      options={ALIGNS}
                      onPick={(textAlign) => onChange({ ...settings, textAlign })}
                    />
                  </div>
                  <div>
                    <span className="mb-1 block text-[11px] text-muted">Tracking</span>
                    <Segment
                      value={settings.letterSpacing}
                      options={TRACKING}
                      onPick={(letterSpacing) => onChange({ ...settings, letterSpacing })}
                    />
                  </div>
                </div>
                <ToggleRow
                  label="Opening drop cap"
                  checked={settings.dropCap}
                  onChange={(dropCap) => onChange({ ...settings, dropCap })}
                />
              </div>
            </details>
          </div>

          {/* TAB 2: Helpers, Daily Goal & Audio */}
          <div
            role="tabpanel"
            aria-labelledby={readingTabId}
            hidden={tab !== 'reading'}
            className="mt-4 space-y-4"
          >
            <div>
              <span className="mb-1.5 block text-xs font-medium text-muted">Plain-English notes</span>
              <Segment
                value={settings.modern}
                options={MODES}
                onPick={(modern) => onChange({ ...settings, modern })}
              />
            </div>

            <div className="divide-y divide-line border-y border-line py-1">
              <ToggleRow
                label="Glossary underlines"
                checked={settings.highlightGlossary}
                onChange={(highlightGlossary) => onChange({ ...settings, highlightGlossary })}
              />
              <ToggleRow
                label="Reading ruler"
                checked={settings.readingRuler}
                onChange={(readingRuler) => onChange({ ...settings, readingRuler })}
              />
              <ToggleRow
                label="Focus mode"
                checked={settings.focusMode}
                onChange={(focusMode) => onChange({ ...settings, focusMode })}
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="font-medium text-muted">Daily goal</span>
                <span className="tabular-nums font-medium text-ink">
                  {todayMinutes} / {settings.goalMinutes} min
                </span>
              </div>
              <Segment
                value={String(settings.goalMinutes)}
                options={GOALS}
                onPick={(id) => onChange({ ...settings, goalMinutes: Number(id) })}
              />
            </div>

            <div className="space-y-3 border-t border-line pt-3">
              <div>
                <label htmlFor="pref-voice" className="mb-1 block text-xs font-medium text-muted">
                  Narrator &amp; speed
                </label>
                <div className="space-y-1.5">
                  <VoiceSelect
                    id="pref-voice"
                    value={settings.readAloudVoice}
                    onChange={(readAloudVoice) => onChange({ ...settings, readAloudVoice })}
                    className="w-full rounded-lg border border-line bg-bg px-2.5 py-1.5 text-xs text-ink"
                  />
                  <Segment
                    value={String(settings.readAloudRate)}
                    options={RATES}
                    onPick={(id) => onChange({ ...settings, readAloudRate: Number(id) })}
                  />
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="font-medium text-muted">Room sound</span>
                  {settings.ambientSound !== 'off' && (
                    <span className="tabular-nums text-[11px] text-muted">
                      {Math.round(settings.ambientVolume * 100)}%
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {AMBIENTS.map(({ id, label, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={settings.ambientSound === id}
                      onClick={() => onChange({ ...settings, ambientSound: id })}
                      className={`flex min-h-14 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border text-xs font-medium transition-colors ${
                        settings.ambientSound === id
                          ? 'border-accent bg-accent-soft text-accent'
                          : 'border-line bg-bg text-muted hover:text-ink'
                      }`}
                    >
                      <Icon size={16} strokeWidth={1.5} aria-hidden="true" />
                      {label}
                    </button>
                  ))}
                </div>
                {settings.ambientSound !== 'off' && (
                  <p className="mt-2 font-editorial text-sm italic text-muted">
                    {suited?.sound === settings.ambientSound
                      ? suited.why
                      : ROOM_SOUNDS[settings.ambientSound].scene}
                  </p>
                )}
                {book && suited && suited.sound !== settings.ambientSound && (
                  <button
                    type="button"
                    onClick={() => onChange({ ...settings, ambientSound: suited.sound })}
                    className="mt-2 w-full cursor-pointer rounded-xl border border-dashed border-line px-3 py-2 text-left text-xs text-muted transition-colors hover:border-accent hover:text-ink"
                  >
                    <span className="font-medium text-accent">
                      Suits {book.title}: {ROOM_SOUNDS[suited.sound].label}
                    </span>
                    <span className="mt-0.5 block font-editorial text-sm italic">{suited.why}</span>
                  </button>
                )}
                {settings.ambientSound !== 'off' && (
                  <input
                    type="range"
                    aria-label="Ambience volume"
                    min={0.1}
                    max={1}
                    step={0.05}
                    value={settings.ambientVolume}
                    style={
                      {
                        '--attr-min': 0.1,
                        '--attr-max': 1,
                        '--control-value': settings.ambientVolume,
                      } as CSSProperties
                    }
                    onChange={(e) =>
                      onChange({ ...settings, ambientVolume: Number(e.target.value) })
                    }
                    className="cr-range mt-1.5"
                  />
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </dialog>
  )
}
