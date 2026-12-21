import { RotateCcw, Sparkles, Volume2, X } from 'lucide-react'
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
import VoiceSelect from '../audio/VoiceSelect'

interface Props {
  open: boolean
  settings: Settings
  todayMinutes?: number
  inBook?: boolean
  onChange: (next: Settings) => void
  onClose: () => void
}

type SettingsTab = 'display' | 'aids'

const THEMES: { id: Theme; label: string; bg: string; ink: string; accent: string }[] = [
  { id: 'light', label: 'Paper', bg: '#f8f5ef', ink: '#1e1a15', accent: '#8a3b2a' },
  { id: 'sepia', label: 'Sepia', bg: '#f3ebd9', ink: '#2c2218', accent: '#944424' },
  { id: 'dark', label: 'Dark', bg: '#171614', ink: '#ebe5da', accent: '#d99b6c' },
  { id: 'midnight', label: 'Midnight', bg: '#0c0e14', ink: '#e7ebf3', accent: '#95b5d8' },
]

const FONTS: { id: FontFamily; label: string; faceName: string; sampleFont: string }[] = [
  { id: 'serif', label: 'Serif', faceName: 'Newsreader', sampleFont: "'Newsreader', Georgia, serif" },
  {
    id: 'sans',
    label: 'Sans',
    faceName: 'Instrument',
    sampleFont: "'Instrument Sans', system-ui, sans-serif",
  },
  {
    id: 'dyslexia',
    label: 'Dyslexia',
    faceName: 'Atkinson',
    sampleFont: "'Atkinson Hyperlegible', system-ui, sans-serif",
  },
]

const SPACING: { id: LineSpacing; label: string; ratio: number }[] = [
  { id: 'compact', label: 'Compact', ratio: 1.5 },
  { id: 'normal', label: 'Normal', ratio: 1.75 },
  { id: 'relaxed', label: 'Wide', ratio: 2.05 },
]

const WIDTHS: { id: PageWidth; label: string }[] = [
  { id: 'narrow', label: 'Narrow' },
  { id: 'standard', label: 'Standard' },
  { id: 'wide', label: 'Wide' },
]

const LAYOUTS: { id: ReadingLayout; label: string }[] = [
  { id: 'scroll', label: 'Scroll' },
  { id: 'paginated', label: 'Book pages' },
]

const AMBIENTS: { id: AmbientSound; label: string }[] = [
  { id: 'off', label: 'Off' },
  { id: 'rain', label: 'Rain' },
  { id: 'hearth', label: 'Hearth' },
  { id: 'library', label: 'Library' },
  { id: 'sea', label: 'Sea' },
]

const MODES: { id: ModernMode; label: string; hint: string }[] = [
  { id: 'off', label: 'Off', hint: 'Original classic text only.' },
  { id: 'tap', label: 'On tap', hint: 'Tap any paragraph toggle to compare plain English.' },
  { id: 'always', label: 'Always', hint: 'Side-by-side plain English column on wide screens.' },
]

const ALIGNS: { id: TextAlignMode; label: string }[] = [
  { id: 'left', label: 'Left' },
  { id: 'justify', label: 'Justified' },
]

const TRACKING: { id: LetterSpacingMode; label: string }[] = [
  { id: 'normal', label: 'Normal' },
  { id: 'wide', label: 'Open' },
]

const GOALS: { id: string; label: string }[] = [
  { id: '5', label: '5 min' },
  { id: '10', label: '10 min' },
  { id: '20', label: '20 min' },
  { id: '30', label: '30 min' },
]

const RATES = [
  { id: '0.8', label: '0.8×' },
  { id: '0.9', label: '0.9×' },
  { id: '1', label: '1×' },
  { id: '1.15', label: '1.15×' },
  { id: '1.3', label: '1.3×' },
  { id: '1.5', label: '1.5×' },
]

interface Preset {
  label: string
  subtitle: string
  patch: Partial<Settings>
}

const PRESETS: Preset[] = [
  {
    label: 'Clean Paper',
    subtitle: 'Paper · Serif · Balanced',
    patch: {
      theme: 'light',
      fontFamily: 'serif',
      fontSize: 19,
      lineSpacing: 'normal',
      letterSpacing: 'normal',
      pageWidth: 'standard',
      textAlign: 'left',
      dropCap: true,
      readingRuler: false,
      highlightGlossary: true,
    },
  },
  {
    label: 'Classic Folio',
    subtitle: 'Sepia · Justified · Drop cap',
    patch: {
      theme: 'sepia',
      fontFamily: 'serif',
      fontSize: 19,
      lineSpacing: 'normal',
      letterSpacing: 'normal',
      pageWidth: 'standard',
      textAlign: 'justify',
      dropCap: true,
      readingRuler: false,
      highlightGlossary: true,
    },
  },
  {
    label: 'Night Lamp',
    subtitle: 'Dark · Serif · Wide lines',
    patch: {
      theme: 'dark',
      fontFamily: 'serif',
      fontSize: 20,
      lineSpacing: 'relaxed',
      letterSpacing: 'normal',
      pageWidth: 'standard',
      textAlign: 'left',
      dropCap: true,
      readingRuler: false,
      highlightGlossary: true,
    },
  },
  {
    label: 'Easy Focus',
    subtitle: 'Atkinson · Open · Ruler',
    patch: {
      theme: 'light',
      fontFamily: 'dyslexia',
      fontSize: 20,
      lineSpacing: 'relaxed',
      letterSpacing: 'wide',
      pageWidth: 'narrow',
      textAlign: 'left',
      dropCap: false,
      readingRuler: true,
      highlightGlossary: true,
    },
  },
]

function matchesPatch(settings: Settings, patch: Partial<Settings>): boolean {
  return (Object.keys(patch) as (keyof Settings)[]).every((k) => settings[k] === patch[k])
}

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
    <div className="grid grid-flow-col auto-cols-fr overflow-hidden rounded-xl border border-line bg-bg">
      {options.map((o) => {
        const active = value === o.id
        return (
          <button
            key={o.id}
            type="button"
            onClick={() => onPick(o.id)}
            aria-pressed={active}
            className={`px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
              active ? 'bg-accent text-bg' : 'text-ink hover:bg-raised'
            }`}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

function SwitchRow({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string
  hint?: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  const id = useId()
  return (
    <label htmlFor={id} className="flex cursor-pointer items-center justify-between gap-3 py-0.5">
      <span className="min-w-0">
        <span className="block text-xs font-medium text-ink">{label}</span>
        {hint && <span className="block text-[11px] text-muted">{hint}</span>}
      </span>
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
  inBook = false,
  onChange,
  onClose,
}: Props) {
  const titleId = useId()
  const displayTabId = useId()
  const aidsTabId = useId()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([])
  const [tab, setTab] = useState<SettingsTab>('display')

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
      e.key === 'ArrowRight' || e.key === 'ArrowDown'
        ? (index + 1) % 2
        : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
          ? (index + 1) % 2
          : e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? 1
              : null
    if (nextIdx === null) return
    e.preventDefault()
    setTab(nextIdx === 0 ? 'display' : 'aids')
    tabRefs.current[nextIdx]?.focus()
  }

  const activeTheme = THEMES.find((t) => t.id === settings.theme) ?? THEMES[0]
  const activeFont = FONTS.find((f) => f.id === settings.fontFamily) ?? FONTS[0]
  const activeSpacing = SPACING.find((s) => s.id === settings.lineSpacing) ?? SPACING[1]
  const activePreset = PRESETS.find((p) => matchesPatch(settings, p.patch))
  const modernHint = MODES.find((m) => m.id === settings.modern)?.hint ?? ''
  const goalPct = Math.min(
    100,
    Math.round((todayMinutes / Math.max(1, settings.goalMinutes)) * 100),
  )
  const previewFontSize = Math.min(22, Math.max(13.5, Math.round(settings.fontSize * 0.78)))
  const sliderStyle = {
    '--attr-min': 14,
    '--attr-max': 36,
    '--control-value': settings.fontSize,
  } as CSSProperties

  return (
    <dialog
      ref={dialogRef}
      {...({ popover: 'auto' } as Record<string, string>)}
      aria-labelledby={titleId}
      className="cr-studio fixed inset-x-0 bottom-0 top-auto m-0 max-h-[84svh] w-full overflow-y-auto rounded-t-2xl shadow-2xl md:inset-auto md:right-5 md:top-16 md:max-h-[calc(100svh-4.75rem)] md:w-[26.5rem] md:rounded-2xl"
    >
      {open && (
        <div className="flex flex-col text-sm">
          <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
            <div className="flex min-w-0 items-center gap-2">
              <h1 id={titleId} className="font-editorial text-lg font-medium leading-none">
                Reading studio
              </h1>
              <span className="rounded-full border border-line bg-bg px-2 py-0.5 text-[11px] font-medium text-muted">
                {activePreset ? activePreset.label : 'Custom'}
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close settings"
              className="rounded-lg p-1.5 text-muted transition-colors hover:bg-raised hover:text-ink"
            >
              <X size={18} strokeWidth={1.5} aria-hidden="true" />
            </button>
          </div>

          <div
            role="tablist"
            aria-label="Reading preference sections"
            className="grid grid-cols-2 border-b border-line bg-bg"
          >
            <button
              ref={(el) => {
                tabRefs.current[0] = el
              }}
              id={displayTabId}
              type="button"
              role="tab"
              aria-selected={tab === 'display'}
              tabIndex={tab === 'display' ? 0 : -1}
              onClick={() => setTab('display')}
              onKeyDown={(e) => handleTabKeyDown(e, 0)}
              className={`border-b-2 py-2.5 text-xs font-medium transition-colors ${
                tab === 'display'
                  ? 'border-accent bg-card text-accent'
                  : 'border-transparent text-muted hover:text-ink'
              }`}
            >
              Typography &amp; theme
            </button>
            <button
              ref={(el) => {
                tabRefs.current[1] = el
              }}
              id={aidsTabId}
              type="button"
              role="tab"
              aria-selected={tab === 'aids'}
              tabIndex={tab === 'aids' ? 0 : -1}
              onClick={() => setTab('aids')}
              onKeyDown={(e) => handleTabKeyDown(e, 1)}
              className={`border-b-2 py-2.5 text-xs font-medium transition-colors ${
                tab === 'aids'
                  ? 'border-accent bg-card text-accent'
                  : 'border-transparent text-muted hover:text-ink'
              }`}
            >
              Aids, audio &amp; goal
            </button>
          </div>

          <div
            role="tabpanel"
            aria-labelledby={displayTabId}
            hidden={tab !== 'display'}
            className="space-y-4 p-4"
          >
            {/* Live specimen: shown on mobile or from Library home; desktop reader shows the live page unblurred beside the studio */}
            <div
              className={`rounded-xl border border-line px-3.5 py-2.5 ${inBook ? 'md:hidden' : ''}`}
              style={{ background: activeTheme.bg, color: activeTheme.ink }}
            >
              <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px] opacity-75">
                <span className="inline-flex items-center gap-1 font-medium">
                  <Sparkles size={11} strokeWidth={1.6} aria-hidden="true" />
                  {inBook ? 'Live preview (page unblurred)' : 'Live page specimen'}
                </span>
                <span className="tabular-nums">
                  {settings.fontSize}px · {activeSpacing.ratio}× · {settings.pageWidth}
                </span>
              </div>
              <p
                className="m-0 leading-relaxed"
                style={{
                  fontFamily: activeFont.sampleFont,
                  fontSize: `${previewFontSize}px`,
                  lineHeight: activeSpacing.ratio,
                  letterSpacing: settings.letterSpacing === 'wide' ? '0.025em' : undefined,
                  textAlign: settings.textAlign,
                }}
              >
                {settings.dropCap && (
                  <span
                    className="float-left mr-1.5 font-serif text-[2em] font-medium leading-[0.85]"
                    style={{ color: activeTheme.accent }}
                    aria-hidden="true"
                  >
                    I
                  </span>
                )}
                {settings.dropCap ? 't' : 'It'} is a truth universally acknowledged, that a single
                man in possession of a good{' '}
                <span
                  style={
                    settings.highlightGlossary
                      ? {
                          textDecoration: `underline dotted ${activeTheme.accent}`,
                          textUnderlineOffset: '3px',
                        }
                      : undefined
                  }
                >
                  fortune
                </span>{' '}
                must be in want of a wife.
              </p>
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-medium text-muted">Quick presets</span>
              <div className="grid grid-cols-2 gap-2">
                {PRESETS.map((p) => {
                  const active = activePreset?.label === p.label
                  return (
                    <button
                      key={p.label}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onChange({ ...settings, ...p.patch })}
                      className={`rounded-xl border px-3 py-2 text-left transition-colors ${
                        active
                          ? 'border-accent bg-raised text-ink'
                          : 'border-line bg-bg text-ink hover:border-accent/60 hover:bg-raised'
                      }`}
                    >
                      <span className="block text-xs font-medium">{p.label}</span>
                      <span className="mt-0.5 block text-[11px] text-muted">{p.subtitle}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-medium text-muted">Theme</span>
              <div className="grid grid-cols-4 gap-2">
                {THEMES.map((t) => {
                  const active = settings.theme === t.id
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onChange({ ...settings, theme: t.id })}
                      aria-pressed={active}
                      className={`flex flex-col items-center gap-1.5 rounded-xl border px-2 py-2 text-xs transition-colors ${
                        active
                          ? 'border-accent bg-raised font-medium text-ink'
                          : 'border-line bg-bg text-muted hover:text-ink'
                      }`}
                    >
                      <span
                        className="flex h-7 w-10 flex-col items-center justify-center rounded-md border border-line font-editorial text-xs font-medium leading-none"
                        style={{ background: t.bg, color: t.ink }}
                        aria-hidden="true"
                      >
                        Aa
                        <span
                          className="mt-0.5 h-[2px] w-4 rounded-full"
                          style={{ background: t.accent }}
                        />
                      </span>
                      {t.label}
                    </button>
                  )
                })}
              </div>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label htmlFor="font-size-range" className="text-xs font-medium text-muted">
                  Text size
                </label>
                <span className="text-xs font-medium tabular-nums text-ink">
                  {settings.fontSize}px
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  aria-label="Smaller text"
                  disabled={settings.fontSize <= 14}
                  onClick={() => onChange({ ...settings, fontSize: settings.fontSize - 1 })}
                  className="rounded-lg border border-line bg-bg px-2.5 py-1 text-xs font-medium transition-colors hover:bg-raised disabled:opacity-40"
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
                  className="rounded-lg border border-line bg-bg px-2.5 py-1 text-xs font-medium transition-colors hover:bg-raised disabled:opacity-40"
                >
                  A+
                </button>
              </div>
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-medium text-muted">Typeface</span>
              <div className="grid grid-cols-3 gap-2">
                {FONTS.map((f) => {
                  const active = settings.fontFamily === f.id
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => onChange({ ...settings, fontFamily: f.id })}
                      aria-pressed={active}
                      className={`flex flex-col items-center rounded-xl border px-2 py-2 transition-colors ${
                        active
                          ? 'border-accent bg-accent text-bg'
                          : 'border-line bg-bg text-ink hover:bg-raised'
                      }`}
                    >
                      <span
                        className="text-base font-medium leading-tight"
                        style={{ fontFamily: f.sampleFont }}
                      >
                        Aa
                      </span>
                      <span className="mt-0.5 text-[11px] font-medium">{f.label}</span>
                      <span className={`text-[10px] ${active ? 'opacity-85' : 'text-muted'}`}>
                        {f.faceName}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <span className="mb-1 block text-xs font-medium text-muted">Line spacing</span>
                <Segment
                  value={settings.lineSpacing}
                  options={SPACING}
                  onPick={(lineSpacing) => onChange({ ...settings, lineSpacing })}
                />
              </div>
              <div>
                <span className="mb-1 block text-xs font-medium text-muted">Page width</span>
                <Segment
                  value={settings.pageWidth}
                  options={WIDTHS}
                  onPick={(pageWidth) => onChange({ ...settings, pageWidth })}
                />
              </div>
              <div>
                <span className="mb-1 block text-xs font-medium text-muted">Reading layout</span>
                <Segment
                  value={settings.readingLayout}
                  options={LAYOUTS}
                  onPick={(readingLayout) => onChange({ ...settings, readingLayout })}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <span className="mb-1 block text-xs font-medium text-muted">Alignment</span>
                <Segment
                  value={settings.textAlign}
                  options={ALIGNS}
                  onPick={(textAlign) => onChange({ ...settings, textAlign })}
                />
              </div>
              <div>
                <span className="mb-1 block text-xs font-medium text-muted">Letter spacing</span>
                <Segment
                  value={settings.letterSpacing}
                  options={TRACKING}
                  onPick={(letterSpacing) => onChange({ ...settings, letterSpacing })}
                />
              </div>
            </div>

            <div className="border-t border-line pt-2.5">
              <SwitchRow
                label="Opening drop cap"
                hint="Decorative first letter at chapter openings"
                checked={settings.dropCap}
                onChange={(dropCap) => onChange({ ...settings, dropCap })}
              />
            </div>
          </div>

          <div
            role="tabpanel"
            aria-labelledby={aidsTabId}
            hidden={tab !== 'aids'}
            className="space-y-4 p-4"
          >
            <div>
              <span className="mb-1 block text-xs font-medium text-muted">Modern English</span>
              <Segment
                value={settings.modern}
                options={MODES}
                onPick={(modern) => onChange({ ...settings, modern })}
              />
              <p className="mt-1.5 text-[11px] text-muted">{modernHint}</p>
            </div>

            <div className="space-y-2.5 border-t border-line pt-3">
              <SwitchRow
                label="Underline hard glossary words"
                hint="Subtle dotted cue on archaic or cultural terms"
                checked={settings.highlightGlossary}
                onChange={(highlightGlossary) => onChange({ ...settings, highlightGlossary })}
              />
              <SwitchRow
                label="Reading ruler"
                hint="Dims surrounding paragraphs (shortcut: r)"
                checked={settings.readingRuler}
                onChange={(readingRuler) => onChange({ ...settings, readingRuler })}
              />
              <SwitchRow
                label="Focus mode"
                hint="Hides top bar and side rail (shortcut: Esc)"
                checked={settings.focusMode}
                onChange={(focusMode) => onChange({ ...settings, focusMode })}
              />
            </div>

            <div className="space-y-2.5 border-t border-line pt-3">
              <div className="flex items-center gap-1.5 text-xs font-medium text-muted">
                <Volume2 size={13} strokeWidth={1.6} aria-hidden="true" />
                <span>Read-aloud studio</span>
              </div>
              <div>
                <label htmlFor="pref-voice" className="mb-1 block text-[11px] text-muted">
                  Narrator voice
                </label>
                <VoiceSelect
                  id="pref-voice"
                  value={settings.readAloudVoice}
                  onChange={(readAloudVoice) => onChange({ ...settings, readAloudVoice })}
                  className="w-full rounded-xl border border-line bg-bg px-3 py-1.5 text-xs text-ink"
                />
              </div>
              <div>
                <span className="mb-1 block text-[11px] text-muted">Playback speed</span>
                <Segment
                  value={String(settings.readAloudRate)}
                  options={RATES}
                  onPick={(id) => onChange({ ...settings, readAloudRate: Number(id) })}
                />
              </div>
              <div>
                <div className="mb-1 flex items-center justify-between text-[11px] text-muted">
                  <span>Reading room ambience</span>
                  {settings.ambientSound !== 'off' && (
                    <span className="tabular-nums">{Math.round(settings.ambientVolume * 100)}%</span>
                  )}
                </div>
                <Segment
                  value={settings.ambientSound}
                  options={AMBIENTS}
                  onPick={(ambientSound) => onChange({ ...settings, ambientSound })}
                />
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
                    className="cr-range mt-2"
                  />
                )}
              </div>
            </div>

            <div className="border-t border-line pt-3">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-muted">Daily reading goal</span>
                <span className="text-xs tabular-nums text-ink">
                  {todayMinutes} of {settings.goalMinutes} min today
                </span>
              </div>
              <div className="mb-2.5 h-1.5 overflow-hidden rounded-full bg-raised">
                <div
                  className="h-full w-full origin-left rounded-full bg-accent transition-transform duration-200"
                  style={{ transform: `scaleX(${goalPct / 100})` }}
                />
              </div>
              <Segment
                value={String(settings.goalMinutes)}
                options={GOALS}
                onPick={(id) => onChange({ ...settings, goalMinutes: Number(id) })}
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-line bg-bg/60 px-4 py-2.5 text-[11px] text-muted">
            <div className="hidden items-center gap-2.5 sm:flex">
              <span>
                <kbd className="rounded border border-line bg-bg px-1">j/k</kbd> chapters
              </span>
              <span>
                <kbd className="rounded border border-line bg-bg px-1">t</kbd> guide
              </span>
              <span>
                <kbd className="rounded border border-line bg-bg px-1">r</kbd> ruler
              </span>
              <span>
                <kbd className="rounded border border-line bg-bg px-1">m</kbd> modern
              </span>
            </div>
            <button
              type="button"
              disabled={isAtDefault(settings)}
              onClick={() =>
                onChange({ ...DEFAULT_SETTINGS, preferredGenres: settings.preferredGenres })
              }
              className="ml-auto inline-flex items-center gap-1 rounded-lg border border-line bg-card px-2.5 py-1 text-xs font-medium text-ink transition-colors hover:bg-raised disabled:opacity-40"
            >
              <RotateCcw size={12} strokeWidth={1.5} aria-hidden="true" />
              Reset
            </button>
          </div>
        </div>
      )}
    </dialog>
  )
}
