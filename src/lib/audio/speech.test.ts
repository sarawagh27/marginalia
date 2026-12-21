import { describe, expect, it } from 'vitest'
import {
  formatSystemVoiceLabel,
  getKokoroVoiceKey,
  isKokoroVoice,
  resolveSystemSpeechParams,
  STUDIO_VOICES,
} from './speech'

function mockVoice(name: string, lang: string, voiceURI = name): SpeechSynthesisVoice {
  return {
    default: false,
    lang,
    localService: !/online|natural/i.test(name),
    name,
    voiceURI,
  }
}

describe('speech voice helpers', () => {
  it('formats verbose system voice names cleanly', () => {
    expect(
      formatSystemVoiceLabel({
        name: 'Microsoft David - English (United States)',
        lang: 'en-US',
      }),
    ).toBe('David (US)')

    expect(
      formatSystemVoiceLabel({
        name: 'Microsoft Ravi - English (India)',
        lang: 'en-IN',
      }),
    ).toBe('Ravi (IN)')

    expect(
      formatSystemVoiceLabel({
        name: 'Microsoft Sonia Online (Natural) - English (United Kingdom)',
        lang: 'en-GB',
      }),
    ).toBe('Sonia (GB) · HD')
  })

  it('resolves narrator presets with tuned pitch, rate, and preferred voice', () => {
    const voices = [
      mockVoice('Microsoft Zira - English (United States)', 'en-US'),
      mockVoice('Microsoft David - English (United States)', 'en-US'),
      mockVoice('Microsoft Ravi - English (India)', 'en-IN'),
    ]

    const fireside = resolveSystemSpeechParams('preset:fireside', 1, voices)
    expect(fireside.voice?.name).toContain('David')
    expect(fireside.pitch).toBeLessThan(1)
    expect(fireside.rate).toBeLessThan(1)

    const storyteller = resolveSystemSpeechParams('preset:storyteller', 1, voices)
    expect(storyteller.voice?.name).toContain('Zira')
    expect(storyteller.pitch).toBeGreaterThan(1)
  })

  it('preserves exact language tag for explicit system voices', () => {
    const voices = [
      mockVoice('Microsoft David - English (United States)', 'en-US', 'david-uri'),
      mockVoice('Microsoft Heera - English (India)', 'en-IN', 'heera-uri'),
    ]

    const chosen = resolveSystemSpeechParams('sys:heera-uri', 1.15, voices)
    expect(chosen.voice?.voiceURI).toBe('heera-uri')
    expect(chosen.lang).toBe('en-IN')
    expect(chosen.rate).toBe(1.15)
  })

  it('identifies curated Kokoro studio voices safely', () => {
    expect(STUDIO_VOICES.length).toBeGreaterThanOrEqual(10)
    expect(isKokoroVoice('kokoro:bm_george')).toBe(true)
    expect(getKokoroVoiceKey('kokoro:bm_george')).toBe('bm_george')
    expect(getKokoroVoiceKey('kokoro:does_not_exist')).toBeNull()
    expect(isKokoroVoice('preset:fireside')).toBe(false)
  })
})
