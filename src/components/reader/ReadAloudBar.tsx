import { Loader2, Moon, Pause, Play, SkipBack, SkipForward, Volume2, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { subscribeNeuralStatus, type NeuralStatus } from '../../lib/reader/neuralTts'
import { isKokoroVoice } from '../../lib/reader/speech'
import AudioBars from './AudioBars'
import VoiceSelect from './VoiceSelect'

export type SleepTimerMode = 'off' | '15' | '30' | '45' | 'chapter'

interface Props {
  playing: boolean
  currentIndex: number
  total: number
  rate: number
  voiceUri: string
  sleepMode?: SleepTimerMode
  sleepSecondsLeft?: number
  onSleepChange?: (mode: SleepTimerMode) => void
  onExtendSleep?: () => void
  onTogglePlay: () => void
  onPrev: () => void
  onNext: () => void
  onRateChange: (rate: number) => void
  onVoiceChange: (uri: string) => void
  onClose: () => void
}

const RATES = [0.8, 0.9, 1, 1.15, 1.3, 1.5]

export default function ReadAloudBar({
  playing,
  currentIndex,
  total,
  rate,
  voiceUri,
  sleepMode = 'off',
  sleepSecondsLeft = 0,
  onSleepChange,
  onExtendSleep,
  onTogglePlay,
  onPrev,
  onNext,
  onRateChange,
  onVoiceChange,
  onClose,
}: Props) {
  const [neuralStatus, setNeuralStatus] = useState<NeuralStatus>({ state: 'idle', pct: 0 })

  useEffect(() => subscribeNeuralStatus(setNeuralStatus), [])

  const usingStudio = isKokoroVoice(voiceUri)
  const showStatus =
    usingStudio &&
    (neuralStatus.state === 'loading' ||
      neuralStatus.state === 'generating' ||
      neuralStatus.state === 'error')

  return (
    <div
      role="region"
      aria-label="Read aloud controls"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-card px-4 py-3 shadow-2xl md:inset-x-auto md:bottom-5 md:left-1/2 md:w-[38rem] md:-translate-x-1/2 md:rounded-2xl md:border"
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onPrev}
              disabled={currentIndex <= 0}
              aria-label="Previous paragraph"
              className="rounded-lg p-1.5 text-muted transition-colors hover:bg-raised hover:text-ink disabled:opacity-40"
            >
              <SkipBack size={16} strokeWidth={1.5} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={playing ? 'Pause reading aloud' : 'Play reading aloud'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-accent text-bg transition-opacity hover:opacity-90"
            >
              {usingStudio && playing && (neuralStatus.state === 'loading' || neuralStatus.state === 'generating') ? (
                <Loader2 size={16} className="animate-spin" aria-hidden="true" />
              ) : playing ? (
                <Pause size={16} strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Play size={16} strokeWidth={1.75} aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              onClick={onNext}
              disabled={currentIndex >= total - 1}
              aria-label="Next paragraph"
              className="rounded-lg p-1.5 text-muted transition-colors hover:bg-raised hover:text-ink disabled:opacity-40"
            >
              <SkipForward size={16} strokeWidth={1.5} aria-hidden="true" />
            </button>
            <span className="ml-1 inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-xs text-muted tabular-nums">
              <AudioBars active={playing} className="text-accent" />
              {currentIndex + 1}/{total}
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close read aloud"
            className="rounded-lg p-1.5 text-muted transition-colors hover:bg-raised hover:text-ink sm:hidden"
          >
            <X size={16} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>

        <div className="flex min-w-0 flex-1 items-center justify-between gap-2 sm:justify-end">
          {onSleepChange && (
            <div className="inline-flex shrink-0 items-center gap-1 text-xs text-muted">
              <Moon size={12} strokeWidth={1.5} aria-hidden="true" />
              <select
                aria-label="Sleep timer"
                value={sleepMode}
                onChange={(e) => onSleepChange(e.target.value as SleepTimerMode)}
                className="rounded-lg border border-line bg-bg px-1.5 py-1 text-xs text-ink"
              >
                <option value="off">Timer</option>
                <option value="15">15m</option>
                <option value="30">30m</option>
                <option value="45">45m</option>
                <option value="chapter">Ch. end</option>
              </select>
              {sleepSecondsLeft > 0 && sleepMode !== 'chapter' && (
                <>
                  <span className="tabular-nums text-[11px] font-medium text-accent">
                    {Math.floor(sleepSecondsLeft / 60)}:
                    {String(sleepSecondsLeft % 60).padStart(2, '0')}
                  </span>
                  {onExtendSleep && (
                    <button
                      type="button"
                      onClick={onExtendSleep}
                      aria-label="Extend sleep timer by 5 minutes"
                      className="rounded-md border border-line bg-bg px-1.5 py-0.5 text-[10px] font-medium text-ink hover:border-accent"
                    >
                      +5m
                    </button>
                  )}
                </>
              )}
            </div>
          )}

          <select
            aria-label="Reading speed"
            value={rate}
            onChange={(e) => onRateChange(Number(e.target.value))}
            className="shrink-0 rounded-lg border border-line bg-bg px-2 py-1 text-xs tabular-nums text-ink"
          >
            {RATES.map((r) => (
              <option key={r} value={r}>
                {r}×
              </option>
            ))}
          </select>

          <VoiceSelect
            ariaLabel="Voice"
            value={voiceUri}
            onChange={onVoiceChange}
            className="min-w-0 flex-1 rounded-lg border border-line bg-bg px-2 py-1 text-xs text-ink sm:max-w-[12.5rem] sm:flex-initial"
          />

          <button
            type="button"
            onClick={onClose}
            aria-label="Close read aloud"
            className="hidden rounded-lg p-1.5 text-muted transition-colors hover:bg-raised hover:text-ink sm:inline-flex"
          >
            <X size={16} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>
      </div>

      {showStatus && (
        <div className="mt-2 border-t border-line pt-2 text-[11px]">
          <div className="flex items-center justify-between gap-2">
            <span
              className={`inline-flex items-center gap-1.5 ${
                neuralStatus.state === 'error' ? 'text-accent' : 'text-muted'
              }`}
            >
              <Volume2 size={12} strokeWidth={1.5} aria-hidden="true" />
              {neuralStatus.message ?? 'Preparing HD studio voice…'}
            </span>
            {neuralStatus.state === 'loading' && neuralStatus.pct > 0 && (
              <span className="tabular-nums text-muted">{neuralStatus.pct}%</span>
            )}
          </div>
          {neuralStatus.state === 'loading' && (
            <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-raised">
              <div
                className="h-full w-full origin-left bg-accent transition-transform duration-200"
                style={{ transform: `scaleX(${Math.max(4, neuralStatus.pct) / 100})` }}
              />
            </div>
          )}
        </div>
      )}
    </div>
  )
}
