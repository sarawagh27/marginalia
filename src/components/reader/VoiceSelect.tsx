import { useEffect, useState } from 'react'
import { isNeuralSpeechSupported } from '../../lib/reader/neuralTts'
import {
  NARRATOR_PRESETS,
  STUDIO_VOICES,
  formatSystemVoiceLabel,
  getEnglishVoices,
  isSpeechSupported,
} from '../../lib/reader/speech'

interface Props {
  id?: string
  ariaLabel?: string
  value: string
  onChange: (voiceUri: string) => void
  className?: string
}

/**
 * Shared narrator voice selector covering built-in narrator presets,
 * downloadable HD Kokoro studio voices, and available device voices.
 */
export default function VoiceSelect({
  id,
  ariaLabel = 'Voice',
  value,
  onChange,
  className = '',
}: Props) {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() => getEnglishVoices())
  const systemSupported = isSpeechSupported()
  const studioSupported = isNeuralSpeechSupported()

  useEffect(() => {
    if (!systemSupported) return
    const refresh = () => setVoices(getEnglishVoices())
    refresh()
    window.speechSynthesis.addEventListener?.('voiceschanged', refresh)
    return () => window.speechSynthesis.removeEventListener?.('voiceschanged', refresh)
  }, [systemSupported])

  if (!systemSupported && !studioSupported) {
    return (
      <span className="text-xs text-muted">Speech synthesis unavailable in this browser</span>
    )
  }

  return (
    <select
      id={id}
      aria-label={id ? undefined : ariaLabel}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={className}
    >
      {systemSupported && <option value="">Default voice</option>}

      {systemSupported && (
        <optgroup label="Narrator styles (instant)">
          {NARRATOR_PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </optgroup>
      )}

      {studioSupported && (
        <optgroup label="HD Studio Voices (~90 MB once)">
          {STUDIO_VOICES.map((v) => (
            <option key={v.id} value={v.id}>
              {v.label}
            </option>
          ))}
        </optgroup>
      )}

      {systemSupported && voices.length > 0 && (
        <optgroup label="Device voices">
          {voices.map((v) => (
            <option key={v.voiceURI} value={`sys:${v.voiceURI}`}>
              {formatSystemVoiceLabel(v)}
            </option>
          ))}
        </optgroup>
      )}
    </select>
  )
}
