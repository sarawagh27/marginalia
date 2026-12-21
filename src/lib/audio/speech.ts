import type { KokoroVoiceKey } from './kokoro.worker'

export interface NarratorPreset {
  id: string
  label: string
  detail: string
  pitch: number
  rateFactor: number
  preferNames: string[]
}

export interface StudioVoiceOption {
  id: string
  voiceKey: KokoroVoiceKey
  label: string
  accent: string
}

export const NARRATOR_PRESETS: readonly NarratorPreset[] = [
  {
    id: 'preset:fireside',
    label: 'Fireside Narrator (Deep)',
    detail: 'Warm, measured classic tone',
    pitch: 0.87,
    rateFactor: 0.94,
    preferNames: ['daniel', 'george', 'mark', 'david', 'ravi', 'arthur', 'ryan'],
  },
  {
    id: 'preset:storyteller',
    label: 'Warm Storyteller',
    detail: 'Clear, expressive reading cadence',
    pitch: 1.04,
    rateFactor: 0.98,
    preferNames: ['aria', 'sonia', 'libby', 'samantha', 'heera', 'zira', 'hazel'],
  },
  {
    id: 'preset:intimate',
    label: 'Late-Night Whisper (Soft)',
    detail: 'Gentle pace for reflective nights',
    pitch: 0.93,
    rateFactor: 0.91,
    preferNames: ['zira', 'heera', 'mark', 'daniel', 'david'],
  },
  {
    id: 'preset:drama',
    label: 'Stage & Dialogue (Crisp)',
    detail: 'Brisk, articulate for plays & wit',
    pitch: 1.08,
    rateFactor: 1.04,
    preferNames: ['libby', 'zira', 'george', 'david', 'mark'],
  },
]

export const STUDIO_VOICES: readonly StudioVoiceOption[] = [
  { id: 'kokoro:bm_george', voiceKey: 'bm_george', label: 'George · UK Classic (M)', accent: 'en-GB' },
  { id: 'kokoro:bf_emma', voiceKey: 'bf_emma', label: 'Emma · UK Classic (F)', accent: 'en-GB' },
  { id: 'kokoro:af_heart', voiceKey: 'af_heart', label: 'Heart · Studio Warm (F)', accent: 'en-US' },
  { id: 'kokoro:af_bella', voiceKey: 'af_bella', label: 'Bella · Literary Warm (F)', accent: 'en-US' },
  { id: 'kokoro:am_michael', voiceKey: 'am_michael', label: 'Michael · Steady Narrator (M)', accent: 'en-US' },
  { id: 'kokoro:am_fenrir', voiceKey: 'am_fenrir', label: 'Fenrir · Deep Dramatic (M)', accent: 'en-US' },
  { id: 'kokoro:af_nicole', voiceKey: 'af_nicole', label: 'Nicole · Soft Late-Night (F)', accent: 'en-US' },
  { id: 'kokoro:bf_isabella', voiceKey: 'bf_isabella', label: 'Isabella · UK Expressive (F)', accent: 'en-GB' },
  { id: 'kokoro:bm_fable', voiceKey: 'bm_fable', label: 'Fable · UK Storyteller', accent: 'en-GB' },
  { id: 'kokoro:af_aoede', voiceKey: 'af_aoede', label: 'Aoede · Clear Narrator (F)', accent: 'en-US' },
  { id: 'kokoro:am_puck', voiceKey: 'am_puck', label: 'Puck · Lively Classic (M)', accent: 'en-US' },
  { id: 'kokoro:bm_lewis', voiceKey: 'bm_lewis', label: 'Lewis · UK Deep (M)', accent: 'en-GB' },
]

export function isSpeechSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    'SpeechSynthesisUtterance' in window
  )
}

function isNaturalVoice(v: Pick<SpeechSynthesisVoice, 'name' | 'localService'>): boolean {
  return /natural|neural|online/i.test(v.name) || !v.localService
}

export function getEnglishVoices(): SpeechSynthesisVoice[] {
  if (!isSpeechSupported()) return []
  return window.speechSynthesis
    .getVoices()
    .filter((v) => v.lang.toLowerCase().startsWith('en'))
    .sort((a, b) => {
      const natDiff = Number(isNaturalVoice(b)) - Number(isNaturalVoice(a))
      if (natDiff !== 0) return natDiff
      return a.name.localeCompare(b.name)
    })
}

export function formatSystemVoiceLabel(v: Pick<SpeechSynthesisVoice, 'name' | 'lang'>): string {
  const cleaned = v.name
    .replace(/^Microsoft\s+/i, '')
    .replace(/^Google\s+/i, '')
    .replace(/\s*Online\s*\(Natural\)\s*/i, ' ')
    .replace(/\s*-\s*English\s*\([^)]+\)/i, '')
    .replace(/\s*English\s*\([^)]+\)/i, '')
    .trim()
  const parts = v.lang.split(/[-_]/)
  const region = parts[1]?.toUpperCase()
  const natural = /natural|neural/i.test(v.name) ? ' · HD' : ''
  return region && !cleaned.toUpperCase().includes(region)
    ? `${cleaned} (${region})${natural}`
    : `${cleaned}${natural}`
}

export function isKokoroVoice(voiceId: string): boolean {
  return voiceId.startsWith('kokoro:')
}

export function getKokoroVoiceKey(voiceId: string): KokoroVoiceKey | null {
  if (!isKokoroVoice(voiceId)) return null
  const found = STUDIO_VOICES.find((v) => v.id === voiceId)
  return found ? found.voiceKey : null
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n))
}

function pickVoiceForPreset(
  preset: NarratorPreset,
  voices: SpeechSynthesisVoice[],
): SpeechSynthesisVoice | undefined {
  for (const hint of preset.preferNames) {
    const match = voices.find((v) => v.name.toLowerCase().includes(hint))
    if (match) return match
  }
  return voices[0]
}

export function resolveSystemSpeechParams(
  voiceId: string,
  baseRate: number,
  voices: SpeechSynthesisVoice[],
): {
  voice?: SpeechSynthesisVoice
  lang: string
  pitch: number
  rate: number
} {
  const preset = NARRATOR_PRESETS.find((p) => p.id === voiceId)
  if (preset) {
    const voice = pickVoiceForPreset(preset, voices)
    return {
      voice,
      lang: voice?.lang || 'en-US',
      pitch: preset.pitch,
      rate: clamp(Number((baseRate * preset.rateFactor).toFixed(2)), 0.5, 2),
    }
  }

  const rawUri = voiceId.startsWith('sys:') ? voiceId.slice(4) : voiceId
  if (rawUri) {
    const voice = voices.find((v) => v.voiceURI === rawUri)
    if (voice) {
      return {
        voice,
        lang: voice.lang || 'en-US',
        pitch: 1,
        rate: clamp(baseRate, 0.5, 2),
      }
    }
  }

  return {
    voice: undefined,
    lang: voices[0]?.lang || 'en-US',
    pitch: 1,
    rate: clamp(baseRate, 0.5, 2),
  }
}

export function speakSingleWord(word: string, rate = 0.95, voiceId = ''): void {
  if (!isSpeechSupported()) return
  window.speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(word)
  if (voiceId && !isKokoroVoice(voiceId)) {
    const params = resolveSystemSpeechParams(voiceId, rate, getEnglishVoices())
    if (params.voice) u.voice = params.voice
    u.lang = params.lang
    u.pitch = params.pitch
    u.rate = params.rate
  } else {
    u.lang = 'en-US'
    u.rate = rate
  }
  window.speechSynthesis.speak(u)
}
