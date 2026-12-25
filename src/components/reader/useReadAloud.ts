import { useCallback, useEffect, useRef, useState } from 'react'
import type { BookMeta, Chapter } from '../../types'
import type { Settings } from '../../lib/sync/storage'
import { appBaseUrl } from '../../lib/sync/routes'
import { isSceneBreak } from '../../lib/reader/literaryGuide'
import { ambientAudio } from '../../lib/reader/ambientAudio'
import {
  getEnglishVoices,
  getKokoroVoiceKey,
  isSpeechSupported,
  resolveSystemSpeechParams,
} from '../../lib/reader/speech'
import {
  fadeOutNeuralSpeech,
  isNeuralSpeechSupported,
  speakWithKokoro,
  stopNeuralSpeech,
} from '../../lib/reader/neuralTts'
import type { SleepTimerMode } from './ReadAloudBar'

interface Options {
  /** Identifies the open chapter, so speech never carries over to the next one */
  key: string
  book: BookMeta
  chapter: Chapter | null
  settings: Settings
  onUpdateSettings?: (updater: (prev: Settings) => Settings) => void
  onNotify?: (message: string) => void
}

/** Everything the reader hears: read-aloud, room sound, the sleep timer and the evening routine. */
export function useReadAloud({ key, book, chapter, settings, onUpdateSettings, onNotify }: Options) {
  const [ambientMuted, setAmbientMuted] = useState(false)
  const [sleepMode, setSleepMode] = useState<SleepTimerMode>('off')
  const [sleepEndAt, setSleepEndAt] = useState<number | null>(null)
  const [sleepSecondsLeft, setSleepSecondsLeft] = useState<number>(0)
  const [eveningOn, setEveningOn] = useState(false)
  const preEveningRef = useRef<{
    theme: Settings['theme']
    ambientSound: Settings['ambientSound']
    ambientVolume: number
    readAloudVoice: string
  } | null>(null)

  // Read-aloud state keyed by chapter
  const speechAvailable = isSpeechSupported()
  const listenAvailable = speechAvailable || isNeuralSpeechSupported()
  const voiceUri = settings.readAloudVoice
  const [speechState, setSpeechState] = useState<{
    key: string
    open: boolean
    playing: boolean
    paraIdx: number
  }>({ key, open: false, playing: false, paraIdx: 0 })
  const speechToken = useRef(0)

  const speechOpen = speechState.key === key && speechState.open
  const speechPlaying = speechState.key === key && speechState.playing
  const speechParaIdx = speechState.key === key ? speechState.paraIdx : 0

  useEffect(() => {
    ambientAudio.set(ambientMuted ? 'off' : settings.ambientSound, settings.ambientVolume)
  }, [settings.ambientSound, settings.ambientVolume, ambientMuted])

  useEffect(() => {
    ambientAudio.duck(speechPlaying)
  }, [speechPlaying])

  useEffect(() => {
    return () => ambientAudio.stop()
  }, [])

  const selectSleepMode = useCallback((next: SleepTimerMode) => {
    setSleepMode(next)
    if (next === '15' || next === '30' || next === '45') {
      const secs = Number(next) * 60
      setSleepEndAt(Date.now() + secs * 1000)
      setSleepSecondsLeft(secs)
    } else {
      setSleepEndAt(null)
      setSleepSecondsLeft(0)
    }
  }, [])

  const extendSleepTimer = useCallback(() => {
    const base = Math.max(Date.now(), sleepEndAt ?? Date.now())
    const nextEnd = base + 5 * 60_000
    setSleepEndAt(nextEnd)
    setSleepSecondsLeft(Math.ceil((nextEnd - Date.now()) / 1000))
    onNotify?.('+5 min added to sleep timer')
  }, [sleepEndAt, onNotify])

  const toggleEveningRoutine = useCallback(() => {
    if (!eveningOn) {
      preEveningRef.current = {
        theme: settings.theme,
        ambientSound: settings.ambientSound,
        ambientVolume: settings.ambientVolume,
        readAloudVoice: settings.readAloudVoice,
      }
      onUpdateSettings?.((s) => ({
        ...s,
        theme: s.theme === 'dark' ? 'dark' : 'midnight',
        ambientSound: 'rain',
        ambientVolume: Math.min(s.ambientVolume || 0.3, 0.3),
        readAloudVoice: s.readAloudVoice || 'preset:intimate',
      }))
      setAmbientMuted(false)
      selectSleepMode('30')
      setEveningOn(true)
      onNotify?.('Evening routine on · 30m sleep timer')
    } else {
      const prev = preEveningRef.current
      if (prev) {
        onUpdateSettings?.((s) => ({
          ...s,
          theme: prev.theme,
          ambientSound: prev.ambientSound,
          ambientVolume: prev.ambientVolume,
          readAloudVoice: prev.readAloudVoice,
        }))
        preEveningRef.current = null
      }
      selectSleepMode('off')
      setEveningOn(false)
      onNotify?.('Evening routine ended')
    }
  }, [
    eveningOn,
    settings.theme,
    settings.ambientSound,
    settings.ambientVolume,
    settings.readAloudVoice,
    onUpdateSettings,
    selectSleepMode,
    onNotify,
  ])

  useEffect(() => {
    if (sleepEndAt === null) return
    const id = window.setInterval(() => {
      const secs = Math.max(0, Math.ceil((sleepEndAt - Date.now()) / 1000))
      setSleepSecondsLeft(secs)
      if (secs <= 0) {
        window.clearInterval(id)
        setSleepEndAt(null)
        setSleepMode('off')
        ambientAudio.fadeOut(4500, () => setAmbientMuted(true))
        fadeOutNeuralSpeech(4500, () => {
          speechToken.current += 1
          if (speechAvailable) window.speechSynthesis.cancel()
          setSpeechState((s) => ({ ...s, playing: false }))
        })
        if (speechAvailable && !getKokoroVoiceKey(voiceUri)) {
          speechToken.current += 1
          window.speechSynthesis.cancel()
          setSpeechState((s) => ({ ...s, playing: false }))
        }
        onNotify?.('Sleep timer finished')
      }
    }, 1000)
    return () => window.clearInterval(id)
  }, [sleepEndAt, speechAvailable, voiceUri, onNotify])

  const stopSpeech = useCallback(() => {
    speechToken.current += 1
    if (speechAvailable) window.speechSynthesis.cancel()
    stopNeuralSpeech()
    setSpeechState((s) => ({ ...s, playing: false }))
  }, [speechAvailable])

  useEffect(() => {
    return () => {
      speechToken.current += 1
      if (speechAvailable) window.speechSynthesis.cancel()
      stopNeuralSpeech()
    }
  }, [key, speechAvailable])

  useEffect(() => {
    if (!listenAvailable || !speechOpen || !speechPlaying || !chapter) return
    const paras = chapter.paragraphs
    if (speechParaIdx < 0 || speechParaIdx >= paras.length) return

    const token = ++speechToken.current
    const p = paras[speechParaIdx]
    const el = document.getElementById(`para-${p.id}`)
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' })

    // A scene break is a short pause, not something to read out
    if (isSceneBreak(p.text) && speechParaIdx + 1 < paras.length) {
      const pause = setTimeout(
        () => setSpeechState((s) => ({ ...s, key, paraIdx: s.paraIdx + 1 })),
        900,
      )
      return () => clearTimeout(pause)
    }

    const prefix = p.speaker ? `${p.speaker}. ` : ''
    const spokenText = `${prefix}${p.text}`
    const nextPara = paras.slice(speechParaIdx + 1).find((q) => !isSceneBreak(q.text))
    const nextSpokenText = nextPara
      ? `${nextPara.speaker ? `${nextPara.speaker}. ` : ''}${nextPara.text}`
      : undefined
    const kokoroKey = getKokoroVoiceKey(voiceUri)

    if (kokoroKey) {
      if (speechAvailable) window.speechSynthesis.cancel()
      const cancelKokoro = speakWithKokoro({
        text: spokenText,
        voice: kokoroKey,
        speed: settings.readAloudRate,
        prefetchText: nextSpokenText,
        onEnd: () => {
          if (speechToken.current !== token) return
          if (speechParaIdx + 1 < paras.length) {
            setSpeechState((s) => ({ ...s, key, paraIdx: s.paraIdx + 1 }))
          } else {
            setSpeechState((s) => ({ ...s, key, playing: false }))
            if (sleepMode === 'chapter') {
              ambientAudio.fadeOut(4500, () => setAmbientMuted(true))
              selectSleepMode('off')
              onNotify?.('Chapter finished · sleep timer ended')
            }
          }
        },
        onError: () => {
          if (speechToken.current === token) {
            setSpeechState((s) => ({ ...s, key, playing: false }))
          }
        },
      })
      return () => {
        if (speechToken.current === token) {
          cancelKokoro()
        }
      }
    }

    stopNeuralSpeech()
    if (!speechAvailable) return

    const utterance = new SpeechSynthesisUtterance(spokenText)
    const params = resolveSystemSpeechParams(voiceUri, settings.readAloudRate, getEnglishVoices())
    if (params.voice) utterance.voice = params.voice
    utterance.lang = params.lang
    utterance.pitch = params.pitch
    utterance.rate = params.rate
    utterance.onend = () => {
      if (speechToken.current !== token) return
      if (speechParaIdx + 1 < paras.length) {
        setSpeechState((s) => ({ ...s, key, paraIdx: s.paraIdx + 1 }))
      } else {
        setSpeechState((s) => ({ ...s, key, playing: false }))
        if (sleepMode === 'chapter') {
          ambientAudio.fadeOut(4500, () => setAmbientMuted(true))
          selectSleepMode('off')
          onNotify?.('Chapter finished · sleep timer ended')
        }
      }
    }
    utterance.onerror = () => {
      if (speechToken.current === token) {
        setSpeechState((s) => ({ ...s, key, playing: false }))
      }
    }

    window.speechSynthesis.cancel()
    window.speechSynthesis.speak(utterance)

    return () => {
      if (speechToken.current === token) {
        window.speechSynthesis.cancel()
      }
    }
  }, [
    key,
    listenAvailable,
    speechAvailable,
    speechOpen,
    speechPlaying,
    speechParaIdx,
    chapter,
    settings.readAloudRate,
    voiceUri,
    sleepMode,
    selectSleepMode,
    onNotify,
  ])

  // Hardware & lock-screen Media Session controls for read-aloud
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || !speechOpen || !chapter) {
      return
    }
    const ms = navigator.mediaSession
    try {
      ms.metadata = new MediaMetadata({
        title: chapter.title,
        artist: book.author,
        album: book.title,
        artwork: !book.custom
          ? [
              {
                src: `${appBaseUrl()}covers/editions/${book.id}.jpg`,
                sizes: '400x600',
                type: 'image/jpeg',
              },
            ]
          : undefined,
      })
      ms.playbackState = speechPlaying ? 'playing' : 'paused'
      ms.setActionHandler('play', () =>
        setSpeechState((s) => ({ ...s, key, open: true, playing: true })),
      )
      ms.setActionHandler('pause', () => stopSpeech())
      ms.setActionHandler('stop', () => {
        stopSpeech()
        setSpeechState({ key, open: false, playing: false, paraIdx: 0 })
      })
      ms.setActionHandler('previoustrack', () =>
        setSpeechState((s) => ({ ...s, key, paraIdx: Math.max(0, s.paraIdx - 1) })),
      )
      ms.setActionHandler('nexttrack', () =>
        setSpeechState((s) => ({
          ...s,
          key,
          paraIdx: Math.min(chapter.paragraphs.length - 1, s.paraIdx + 1),
        })),
      )
    } catch {
      // MediaSession partially unsupported
    }
    return () => {
      try {
        ms.setActionHandler('play', null)
        ms.setActionHandler('pause', null)
        ms.setActionHandler('stop', null)
        ms.setActionHandler('previoustrack', null)
        ms.setActionHandler('nexttrack', null)
      } catch {
        // ignore
      }
    }
  }, [speechOpen, speechPlaying, chapter, book, key, stopSpeech])

  const openSpeech = (paraIdx = speechParaIdx) =>
    setSpeechState({ key, open: true, playing: true, paraIdx })

  const closeSpeech = useCallback(() => {
    stopSpeech()
    setSpeechState({ key, open: false, playing: false, paraIdx: 0 })
  }, [key, stopSpeech])

  const stepSpeech = (by: number) => {
    const last = (chapter?.paragraphs.length ?? 1) - 1
    setSpeechState((s) => ({ ...s, key, paraIdx: Math.min(last, Math.max(0, s.paraIdx + by)) }))
  }

  return {
    speechAvailable,
    listenAvailable,
    voiceUri,
    speechOpen,
    speechPlaying,
    speechParaIdx,
    openSpeech,
    stopSpeech,
    closeSpeech,
    stepSpeech,
    ambientMuted,
    setAmbientMuted,
    sleepMode,
    sleepSecondsLeft,
    selectSleepMode,
    extendSleepTimer,
    eveningOn,
    toggleEveningRoutine,
  }
}
