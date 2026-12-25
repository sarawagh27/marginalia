import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  ImageDown,
  List,
  Moon,
  SlidersHorizontal,
  Trash2,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { startTransition, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { BookMeta, Chapter } from '../../types'
import type { PageWidth, Progress, Settings } from '../../lib/sync/storage'
import { saveProgress } from '../../lib/sync/storage'
import { fetchBookChapter } from '../../lib/books/bookLoader'
import { appBaseUrl } from '../../lib/sync/routes'
import { FONT_STACKS, LINE_HEIGHTS } from '../../lib/reader/typography'
import { cleanWord, loadOfflineDictionary, lookupWord, type Lookup } from '../../lib/reader/dictionary'
import {
  analyzeChapter,
  extractChapterKeyWords,
  findCharacterMatch,
  isSceneBreak,
} from '../../lib/reader/literaryGuide'
import { ambientAudio } from '../../lib/reader/ambientAudio'
import { ROOM_SOUNDS } from '../../lib/reader/roomSounds'
import { findPageForParagraph, paginateParagraphs } from '../../lib/books/pagination'
import {
  getEnglishVoices,
  getKokoroVoiceKey,
  isKokoroVoice,
  isSpeechSupported,
  resolveSystemSpeechParams,
  speakSingleWord,
} from '../../lib/reader/speech'
import {
  fadeOutNeuralSpeech,
  isNeuralSpeechSupported,
  preloadNeuralVoice,
  speakWithKokoro,
  stopNeuralSpeech,
} from '../../lib/reader/neuralTts'
import { isDue, sentenceAround, type VocabEntry } from '../../lib/reader/vocab'
import type { CompletedChapter } from '../../lib/sync/stats'
import { bookmarkId, makeSnippet, type Bookmark } from '../../lib/sync/bookmarks'
import { HIGHLIGHT_COLORS, type Highlight, type HighlightColor } from '../../lib/sync/highlights'
import AudioBars from './AudioBars'
import ChapterDrawer from './ChapterDrawer'
import MarginNotesRail from './MarginNotesRail'
import ModalDialog from '../shared/ModalDialog'
import ParagraphBlock from './ParagraphBlock'
import type { ShareLink } from '../../lib/sync/shares'
import QuoteCardModal from '../shared/QuoteCardModal'
import ReadAloudBar, { type SleepTimerMode } from './ReadAloudBar'
import WordDefinitionContent from './WordDefinitionContent'
import WordSheet from './WordSheet'

interface Props {
  book: BookMeta
  chapterIndex: number
  settings: Settings
  initialScroll: number
  initialParagraph?: string
  vocab: VocabEntry[]
  bookmarks: Bookmark[]
  highlights: Highlight[]
  completed: CompletedChapter[]
  drawerOpen: boolean
  onSetDrawerOpen: (open: boolean) => void
  onSaveWord: (entry: VocabEntry) => void
  onRemoveWord: (word: string) => void
  onToggleBookmark: (bookmark: Bookmark) => void
  onAddHighlight: (highlight: Highlight) => void
  onUpdateHighlight: (id: string, patch: { color?: HighlightColor; note?: string }) => void
  onRemoveHighlight: (id: string) => void
  onFinishChapter: (chapterIndex: number) => void
  onOpenSaved: () => void
  onChapterChange: (index: number) => void
  onRateChange: (rate: number) => void
  onVoiceChange: (voice: string) => void
  onSaveProgress?: (bookId: string, progress: Progress) => void
  onShared: (share: ShareLink) => void
  onOpenSettings: () => void
  onSettingsTriggerPointerDown: () => void
  onExitFocus: () => void
  onUpdateSettings?: (updater: (prev: Settings) => Settings) => void
  onNotify?: (message: string) => void
}

interface Loaded {
  key: string
  chapter: Chapter | null
  error: boolean
}

const WORDS_PER_MINUTE = 200

const WIDTH_CLASSES: Record<PageWidth, string> = {
  narrow: 'max-w-xl',
  standard: 'max-w-2xl',
  wide: 'max-w-4xl',
}

interface PendingSelection {
  paragraphId: string
  start: number
  end: number
  quote: string
}

function useIsXlDesktop(): boolean {
  const [isXl, setIsXl] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(min-width: 1280px)').matches
      : false,
  )
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const mq = window.matchMedia('(min-width: 1280px)')
    const update = () => setIsXl(mq.matches)
    update()
    mq.addEventListener?.('change', update)
    return () => mq.removeEventListener?.('change', update)
  }, [])
  return isXl
}

function readSelectionInParagraph(): PendingSelection | null {
  const sel = window.getSelection()
  if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null
  const range = sel.getRangeAt(0)
  const findPara = (node: Node | null): HTMLElement | null => {
    let cur: Node | null = node
    while (cur) {
      if (cur instanceof HTMLElement && cur.dataset.paraText) return cur
      cur = cur.parentNode
    }
    return null
  }
  const startPara = findPara(range.startContainer)
  const endPara = findPara(range.endContainer)
  if (!startPara || startPara !== endPara) return null

  const quote = sel.toString().trim()
  if (!quote) return null

  const preStart = document.createRange()
  preStart.setStart(startPara, 0)
  preStart.setEnd(range.startContainer, range.startOffset)
  const start = preStart.toString().length

  const preEnd = document.createRange()
  preEnd.setStart(startPara, 0)
  preEnd.setEnd(range.endContainer, range.endOffset)
  const end = preEnd.toString().length

  if (end <= start) return null
  return { paragraphId: startPara.dataset.paraText!, start, end, quote }
}

function readScrollPct(): number {
  const max = document.documentElement.scrollHeight - window.innerHeight
  return max > 0 ? Math.min(100, Math.max(0, (window.scrollY / max) * 100)) : 0
}

function subscribeScroll(callback: () => void): () => void {
  window.addEventListener('scroll', callback, { passive: true })
  return () => window.removeEventListener('scroll', callback)
}

// These redraw themselves on scroll, so the chapter's thousands of words don't have to
function MinutesLeft({ minutes }: { minutes: number }) {
  const text = useSyncExternalStore(subscribeScroll, () => {
    const pct = readScrollPct()
    return pct > 5 && pct < 95 ? ` · ~${Math.round(minutes * (1 - pct / 100))} min left` : ''
  })
  return <>{text}</>
}

function ScrollPercent() {
  return <>{useSyncExternalStore(subscribeScroll, () => Math.round(readScrollPct()))}%</>
}

function ScrollBar() {
  const pct = useSyncExternalStore(subscribeScroll, readScrollPct)
  return <div className="h-full bg-accent" style={{ width: `${pct}%` }} />
}

/** Thin bar along the top: the page number in page mode, otherwise how far down the chapter is */
function ChapterProgress({ pagePct }: { pagePct?: number }) {
  const scrollPct = useSyncExternalStore(subscribeScroll, readScrollPct)
  const displayPct = pagePct ?? scrollPct
  return (
    <div
      className="fixed inset-x-0 top-0 z-40 h-[2px] bg-transparent"
      role="progressbar"
      aria-label="Chapter progress"
      aria-valuenow={Math.round(displayPct)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className="h-full w-full origin-left bg-accent transition-transform duration-150"
        style={{ transform: `scaleX(${displayPct / 100})` }}
      />
    </div>
  )
}

export default function Reader({
  book,
  chapterIndex,
  settings,
  initialScroll,
  initialParagraph,
  vocab,
  bookmarks,
  highlights,
  completed,
  drawerOpen,
  onSetDrawerOpen,
  onSaveWord,
  onRemoveWord,
  onToggleBookmark,
  onAddHighlight,
  onUpdateHighlight,
  onRemoveHighlight,
  onFinishChapter,
  onOpenSaved,
  onChapterChange,
  onRateChange,
  onVoiceChange,
  onSaveProgress,
  onShared,
  onOpenSettings,
  onSettingsTriggerPointerDown,
  onExitFocus,
  onUpdateSettings,
  onNotify,
}: Props) {
  const key = `${book.id}:${chapterIndex}`
  const [loaded, setLoaded] = useState<Loaded>({ key: '', chapter: null, error: false })
  const [offlineDict, setOfflineDict] = useState<Record<string, string> | null>(null)
  const restoreScroll = useRef(initialScroll)
  const restoreParagraph = useRef(initialParagraph)

  const [active, setActive] = useState<{ key: string; word: string; sentence: string } | null>(null)
  const [lookup, setLookup] = useState<{ key: string; result: Lookup | null } | null>(null)
  const [selection, setSelection] = useState<PendingSelection | null>(null)
  const [copiedQuote, setCopiedQuote] = useState(false)
  const [noteOpen, setNoteOpen] = useState(false)
  const [noteText, setNoteText] = useState('')
  const [noteColor, setNoteColor] = useState<HighlightColor>('yellow')
  const [editingHighlight, setEditingHighlight] = useState<Highlight | null>(null)
  const [editNoteText, setEditNoteText] = useState('')
  const [editColor, setEditColor] = useState<HighlightColor>('yellow')
  const [rulerIdx, setRulerIdx] = useState(0)
  const [prevChapterInfo, setPrevChapterInfo] = useState<{
    key: string
    title: string
    recap: string
  } | null>(null)
  const [quoteCardInput, setQuoteCardInput] = useState<{ quote: string } | null>(null)
  const [pageState, setPageState] = useState<{ key: string; page: number }>({ key, page: 0 })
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
  const touchStartRef = useRef<{ x: number; y: number } | null>(null)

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
    // 1.4 MB: let the chapter appear first. Tapping a word loads it at once.
    const timer = window.setTimeout(() => {
      void loadOfflineDictionary().then((d) => {
        if (d) startTransition(() => setOfflineDict(d))
      })
    }, 2500)
    return () => window.clearTimeout(timer)
  }, [])

  // Load chapter JSON (built-in or custom imported)
  useEffect(() => {
    let cancelled = false
    void fetchBookChapter(book, chapterIndex)
      .then((chapter) => {
        if (!cancelled) setLoaded({ key, chapter, error: false })
      })
      .catch(() => {
        if (!cancelled) setLoaded({ key, chapter: null, error: true })
      })
    return () => {
      cancelled = true
    }
  }, [book, chapterIndex, key])

  const chapter = loaded.key === key ? loaded.chapter : null
  const error = loaded.key === key && loaded.error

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

  useEffect(() => {
    if (chapterIndex <= 0) return
    let cancelled = false
    void fetchBookChapter(book, chapterIndex - 1)
      .then((prev) => {
        if (!cancelled && prev.recap) {
          setPrevChapterInfo({ key, title: prev.title, recap: prev.recap })
        }
      })
      .catch(() => {
        // Optional previous chapter recap
      })
    return () => {
      cancelled = true
    }
  }, [book, chapterIndex, key])

  const prevRecap = prevChapterInfo?.key === key ? prevChapterInfo : null
  const isPaginated = settings.readingLayout === 'paginated'
  const pages = useMemo(
    () => (chapter ? paginateParagraphs(chapter.paragraphs, 260) : []),
    [chapter],
  )
  const currentPage =
    pageState.key === key ? Math.min(pageState.page, Math.max(0, pages.length - 1)) : 0

  const setPage = useCallback(
    (nextPage: number) => {
      const clamped = Math.max(0, Math.min(pages.length - 1, nextPage))
      setPageState({ key, page: clamped })
      window.scrollTo(0, 0)
    },
    [key, pages.length],
  )

  const visibleParagraphs = useMemo(() => {
    if (!chapter) return []
    if (!isPaginated) return chapter.paragraphs.map((p, idx) => ({ p, idx }))
    const slice = pages[currentPage]
    if (!slice) return []
    return slice.paragraphs.map((p, offset) => ({ p, idx: slice.startIndex + offset }))
  }, [chapter, isPaginated, pages, currentPage])

  const analysis = useMemo(() => (chapter ? analyzeChapter(chapter) : null), [chapter])
  const keyWords = useMemo(
    () => (chapter ? extractChapterKeyWords(chapter, offlineDict, 8) : []),
    [chapter, offlineDict],
  )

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

  // Keyboard arrow navigation for Reading Ruler and paginated book pages
  useEffect(() => {
    if (!chapter || (!settings.readingRuler && !isPaginated)) return
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const t = e.target as HTMLElement | null
      if (
        t &&
        (t.tagName === 'INPUT' ||
          t.tagName === 'TEXTAREA' ||
          t.tagName === 'SELECT' ||
          t.isContentEditable)
      ) {
        return
      }
      if (isPaginated && e.key === 'ArrowRight') {
        e.preventDefault()
        if (currentPage < pages.length - 1) setPage(currentPage + 1)
        else if (chapterIndex < book.chapters.length - 1) {
          stopSpeech()
          setSpeechState({ key, open: false, playing: false, paraIdx: 0 })
          setActive(null)
          setSelection(null)
          setNoteOpen(false)
          setRulerIdx(0)
          onChapterChange(chapterIndex + 1)
          window.scrollTo(0, 0)
        }
        return
      }
      if (isPaginated && e.key === 'ArrowLeft') {
        e.preventDefault()
        if (currentPage > 0) setPage(currentPage - 1)
        else if (chapterIndex > 0) {
          stopSpeech()
          setSpeechState({ key, open: false, playing: false, paraIdx: 0 })
          setActive(null)
          setSelection(null)
          setNoteOpen(false)
          setRulerIdx(0)
          onChapterChange(chapterIndex - 1)
          window.scrollTo(0, 0)
        }
        return
      }
      if (!settings.readingRuler) return
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        setRulerIdx((i) => {
          const next = Math.min(chapter.paragraphs.length - 1, i + 1)
          const p = chapter.paragraphs[next]
          if (p) document.getElementById(`para-${p.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
          return next
        })
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        setRulerIdx((i) => {
          const next = Math.max(0, i - 1)
          const p = chapter.paragraphs[next]
          if (p) document.getElementById(`para-${p.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
          return next
        })
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [
    settings.readingRuler,
    isPaginated,
    chapter,
    currentPage,
    pages.length,
    setPage,
    chapterIndex,
    book.chapters.length,
    key,
    onChapterChange,
    stopSpeech,
  ])

  // Jump to paragraph or restore saved scroll position
  useEffect(() => {
    if (!chapter) return
    const target = restoreScroll.current
    const paragraphId = restoreParagraph.current
    restoreScroll.current = 0
    restoreParagraph.current = undefined
    requestAnimationFrame(() => {
      if (isPaginated && paragraphId) {
        const targetPage = findPageForParagraph(pages, paragraphId)
        setPageState({ key, page: targetPage })
      }
      const el = paragraphId ? document.getElementById(`para-${paragraphId}`) : null
      if (el) el.scrollIntoView({ block: 'center' })
      else window.scrollTo(0, target)
    })
  }, [chapter, isPaginated, pages, key])

  useEffect(() => {
    if (!isPaginated || pages.length === 0) return
    if (currentPage >= pages.length - 1) {
      onFinishChapter(chapterIndex)
    }
  }, [isPaginated, pages.length, currentPage, onFinishChapter, chapterIndex])

  // Save reading progress (debounced) and mark the chapter finished near the end
  useEffect(() => {
    let timer: number | undefined
    let raf = 0
    const checkFinished = () => {
      raf = 0
      if (readScrollPct() >= 95) onFinishChapter(chapterIndex)
    }
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(checkFinished)
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        const nextProgress: Progress = {
          chapter: chapterIndex,
          scroll: Math.round(window.scrollY),
          at: Date.now(),
        }
        saveProgress(book.id, nextProgress)
        onSaveProgress?.(book.id, nextProgress)
      }, 400)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    const initialProgress: Progress = {
      chapter: chapterIndex,
      scroll: restoreScroll.current,
      at: Date.now(),
    }
    saveProgress(book.id, initialProgress)
    onSaveProgress?.(book.id, initialProgress)
    return () => {
      window.clearTimeout(timer)
      if (raf) cancelAnimationFrame(raf)
      window.removeEventListener('scroll', onScroll)
    }
  }, [book.id, chapterIndex, onFinishChapter, onSaveProgress])

  // Track text selection inside chapter paragraphs
  useEffect(() => {
    let timer: number | undefined
    const check = () => {
      const next = readSelectionInParagraph()
      if (next) {
        setSelection(next)
        setCopiedQuote(false)
        setActive(null)
      } else if (!noteOpen) {
        setSelection(null)
      }
    }
    const onSelectionChange = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(check, 150)
    }
    document.addEventListener('selectionchange', onSelectionChange)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('selectionchange', onSelectionChange)
    }
  }, [noteOpen])

  const glossary = chapter?.glossary
  const onWord = useCallback(
    (wordKey: string, word: string, paragraphText: string) => {
      const sentence = paragraphText ? sentenceAround(paragraphText, word) : ''
      setActive({ key: wordKey, word, sentence })
      void lookupWord(word, glossary).then((result) => {
        setLookup({ key: wordKey, result })
      })
    },
    [glossary],
  )

  const lookupLoading = active !== null && lookup?.key !== active.key
  const activeResult = active && lookup?.key === active.key ? lookup.result : null
  const activeClean = active ? cleanWord(active.word) : ''
  const savedWordsSet = useMemo(() => new Set(vocab.map((v) => v.word)), [vocab])
  const activeSaved = savedWordsSet.has(activeClean)
  const characterMatch = useMemo(
    () => (active ? findCharacterMatch(active.word, active.sentence, analysis?.characters) : null),
    [active, analysis?.characters],
  )

  const toggleSave = () => {
    if (!active || !activeResult || !chapter) return
    if (activeSaved) {
      onRemoveWord(activeClean)
      onNotify?.(`Removed "${activeClean}"`)
    } else {
      onSaveWord({
        word: activeClean,
        meaning: activeResult.meaning,
        context: active.sentence || active.word,
        bookTitle: book.title,
        chapter: chapter.title,
        savedAt: Date.now(),
      })
      onNotify?.(`Saved "${activeClean}"`)
    }
  }

  const minutes = useMemo(() => {
    if (!analysis) return 0
    return Math.max(1, Math.round(analysis.wordCount / WORDS_PER_MINUTE))
  }, [analysis])

  const goTo = (i: number) => {
    stopSpeech()
    setSpeechState({ key, open: false, playing: false, paraIdx: 0 })
    setActive(null)
    setSelection(null)
    setNoteOpen(false)
    setRulerIdx(0)
    onChapterChange(i)
    window.scrollTo(0, 0)
  }

  const saveHighlight = (color: HighlightColor, note?: string) => {
    if (!selection || !chapter) return
    onAddHighlight({
      id: `${book.id}:${chapterIndex}:${selection.paragraphId}:${selection.start}-${selection.end}:${Date.now()}`,
      bookId: book.id,
      bookTitle: book.title,
      chapter: chapterIndex,
      chapterTitle: chapter.title,
      paragraphId: selection.paragraphId,
      start: selection.start,
      end: selection.end,
      quote: makeSnippet(selection.quote, 180),
      color,
      note: note?.trim() ? note.trim() : undefined,
      savedAt: Date.now(),
    })
    window.getSelection()?.removeAllRanges()
    setSelection(null)
    setNoteOpen(false)
    setNoteText('')
    onNotify?.('Highlight saved')
  }

  const bookmarkedIds = useMemo(() => new Set(bookmarks.map((b) => b.id)), [bookmarks])
  const highlightsByPara = useMemo(() => {
    const map = new Map<string, Highlight[]>()
    for (const h of highlights) {
      if (h.bookId !== book.id || h.chapter !== chapterIndex) continue
      const list = map.get(h.paragraphId) ?? []
      list.push(h)
      map.set(h.paragraphId, list)
    }
    return map
  }, [highlights, book.id, chapterIndex])

  const closeWordSheet = useCallback(() => setActive(null), [])

  const isFinished = completed.some((c) => c.bookId === book.id && c.chapter === chapterIndex)
  const dueChapterWords = useMemo(() => {
    if (!chapter) return []
    return vocab.filter(
      (v) => v.bookTitle === book.title && v.chapter === chapter.title && isDue(v),
    )
  }, [vocab, book.title, chapter])

  const showSideRail =
    !settings.focusMode && settings.modern !== 'always' && chapter !== null
  const isXlDesktop = useIsXlDesktop()
  const useInlineMargin = isXlDesktop && showSideRail

  useEffect(() => {
    if (!useInlineMargin || !active) return
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActive(null)
    }
    window.addEventListener('keydown', onEsc)
    return () => window.removeEventListener('keydown', onEsc)
  }, [useInlineMargin, active])

  const activeInTopRail = Boolean(
    useInlineMargin &&
      active &&
      (active.key.startsWith('rail:') ||
        active.key.startsWith('drawer:') ||
        active.key.startsWith('preview:')),
  )

  const widthClass =
    settings.modern === 'always' ? 'max-w-5xl' : WIDTH_CLASSES[settings.pageWidth]

  return (
    <main id="main-content" className="mx-auto max-w-6xl px-4 pb-44 pt-6 sm:px-6">
      {!settings.focusMode && (
        <ChapterProgress
          pagePct={
            isPaginated
              ? Math.round(((currentPage + 1) / Math.max(1, pages.length)) * 100)
              : undefined
          }
        />
      )}

      {!chapter && !error && (
        <p className="mx-auto max-w-2xl py-10 text-sm text-muted">Loading chapter…</p>
      )}
      {error && (
        <p className="mx-auto max-w-2xl py-10 text-sm text-muted">
          Couldn&apos;t load this chapter. If you&apos;re offline, open it once while online or
          download the book from your library.
        </p>
      )}

      {chapter && (
        <div className="space-y-6">
          <div
            className={
              showSideRail
                ? 'xl:grid xl:grid-cols-[minmax(0,1fr)_19.5rem] xl:items-start xl:gap-10'
                : ''
            }
          >
            <article
              className="reading mx-auto w-full"
              style={{
                fontSize: settings.fontSize,
                fontFamily: FONT_STACKS[settings.fontFamily],
                lineHeight: LINE_HEIGHTS[settings.lineSpacing],
                letterSpacing: settings.letterSpacing === 'wide' ? '0.025em' : undefined,
                textAlign: settings.textAlign,
              }}
            >
              <header className={`mx-auto mb-6 font-sans ${widthClass}`}>
                {!settings.focusMode && (
                  <div className="mb-4 flex scroll-mt-20 items-center justify-between gap-2 border-b border-line pb-3">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onSetDrawerOpen(true)}
                        aria-label="Contents and guide"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-card px-2.5 py-1.5 text-xs font-medium pointer-coarse:min-h-10 text-ink transition-colors hover:border-accent hover:bg-raised"
                      >
                        <List size={14} strokeWidth={1.5} aria-hidden="true" />
                        <span>Guide</span>
                      </button>

                      {listenAvailable && (
                        <button
                          type="button"
                          onClick={() => {
                            if (speechOpen) {
                              stopSpeech()
                              setSpeechState({ key, open: false, playing: false, paraIdx: 0 })
                            } else {
                              setSpeechState({ key, open: true, playing: true, paraIdx: speechParaIdx })
                            }
                          }}
                          aria-pressed={speechOpen}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium pointer-coarse:min-h-10 transition-colors ${
                            speechOpen
                              ? 'border-accent bg-accent text-bg'
                              : 'border-line bg-card text-ink hover:bg-raised'
                          }`}
                        >
                          {speechOpen ? (
                            <AudioBars active={speechPlaying} />
                          ) : (
                            <Volume2 size={14} strokeWidth={1.5} aria-hidden="true" />
                          )}
                          <span>{speechOpen ? 'Listening' : 'Listen'}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={toggleEveningRoutine}
                        aria-pressed={eveningOn}
                        aria-label="Evening routine"
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium pointer-coarse:min-h-10 transition-colors ${
                          eveningOn
                            ? 'border-accent bg-accent text-bg'
                            : 'border-line bg-card text-ink hover:border-accent hover:bg-raised'
                        }`}
                      >
                        <Moon size={13} strokeWidth={1.5} aria-hidden="true" />
                        <span className="hidden sm:inline">Evening</span>
                      </button>

                      {settings.ambientSound !== 'off' && (
                        <>
                          <button
                            type="button"
                            onClick={() => setAmbientMuted((v) => !v)}
                            aria-pressed={!ambientMuted}
                            aria-label={ambientMuted ? 'Unmute ambient sound' : 'Mute ambient sound'}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-card px-2.5 py-1.5 text-xs font-medium pointer-coarse:min-h-10 capitalize text-muted transition-colors hover:border-accent hover:text-ink"
                          >
                            {ambientMuted ? (
                              <VolumeX size={13} strokeWidth={1.5} aria-hidden="true" />
                            ) : (
                              <AudioBars active className="text-accent" />
                            )}
                            <span>{ambientMuted ? 'Muted' : ROOM_SOUNDS[settings.ambientSound].label}</span>
                          </button>

                          {!speechOpen && !ambientMuted && (
                            <div className="hidden items-center gap-1.5 rounded-lg border border-line bg-card px-2 py-1 text-xs text-muted sm:inline-flex">
                              <Moon size={12} strokeWidth={1.5} aria-hidden="true" />
                              <select
                                aria-label="Sleep timer"
                                value={sleepMode}
                                onChange={(e) => {
                                  const next = e.target.value as SleepTimerMode
                                  selectSleepMode(next)
                                  if (next !== 'off') onNotify?.(`Sleep timer: ${next} min`)
                                }}
                                className="bg-transparent text-xs text-ink focus:outline-none"
                              >
                                <option value="off">Timer</option>
                                <option value="15">15m</option>
                                <option value="30">30m</option>
                                <option value="45">45m</option>
                              </select>
                              {sleepSecondsLeft > 0 && (
                                <>
                                  <span className="tabular-nums text-[11px] font-medium text-accent">
                                    {Math.floor(sleepSecondsLeft / 60)}:
                                    {String(sleepSecondsLeft % 60).padStart(2, '0')}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={extendSleepTimer}
                                    className="rounded px-1 text-[10px] font-medium text-ink hover:bg-raised"
                                  >
                                    +5m
                                  </button>
                                </>
                              )}
                            </div>
                          )}
                        </>
                      )}
                    </div>

                    <select
                      aria-label="Jump to chapter"
                      value={chapterIndex}
                      onChange={(e) => goTo(Number(e.target.value))}
                      className="min-w-0 max-w-[9.5rem] rounded-lg border border-line bg-card px-2 py-1.5 text-xs text-ink pointer-coarse:min-h-10 sm:max-w-[13rem]"
                    >
                      {book.chapters.map((c, i) => (
                        <option key={c.file} value={i}>
                          {i + 1}. {c.title}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <p className="text-xs font-medium text-muted tabular-nums">
                  {book.format === 'play' ? 'Scene' : 'Chapter'} {chapterIndex + 1} of{' '}
                  {book.chapters.length}
                </p>
                <h2 className="font-editorial mt-1 text-3xl font-medium tracking-tight sm:text-4xl">
                  {chapter.title}
                </h2>

                {!settings.focusMode && analysis && (
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                    <span className="tabular-nums">
                      ~{minutes} min read
                      <MinutesLeft minutes={minutes} />
                    </span>
                    <span className="rounded-md border border-line bg-card px-2 py-0.5 capitalize text-ink">
                      {analysis.difficulty}
                    </span>
                    {analysis.characters.length > 0 && (
                      <button
                        type="button"
                        onClick={() => onSetDrawerOpen(true)}
                        className="inline-flex items-center gap-1 text-accent hover:underline xl:hidden"
                      >
                        <Users size={12} strokeWidth={1.5} aria-hidden="true" />
                        {analysis.characters.length} characters in guide
                      </button>
                    )}
                  </div>
                )}

                <div className="mt-5 flex items-center gap-3" aria-hidden="true">
                  <span className="h-px w-10 bg-line" />
                  <span className="h-1.5 w-1.5 rotate-45 border border-line" />
                  <span className="h-px w-10 bg-line" />
                </div>
              </header>

              {!settings.focusMode && (prevRecap || keyWords.length > 0) && (
                <div className={`mx-auto mb-2 space-y-2.5 font-sans text-sm ${widthClass}`}>
                  {prevRecap && (
                    <details className="rounded-2xl border border-line bg-card p-4">
                      <summary className="-m-4 cursor-pointer p-4 font-medium text-ink">
                        Previously in {prevRecap.title}
                      </summary>
                      <p className="mt-2 text-sm leading-relaxed text-ink/90">{prevRecap.recap}</p>
                    </details>
                  )}

                  {keyWords.length > 0 && (
                    <details className="rounded-2xl border border-line bg-card p-4 xl:hidden">
                      <summary className="-m-4 cursor-pointer p-4 font-medium text-ink">
                        Key words in this chapter ({keyWords.length})
                      </summary>
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {keyWords.map((kw) => (
                          <button
                            key={kw.word}
                            type="button"
                            onClick={() => onWord(`preview:${kw.word}`, kw.word, '')}
                            className="rounded-lg border border-line bg-bg px-2.5 py-1 text-xs font-medium text-ink hover:border-accent hover:bg-raised"
                          >
                            {kw.word}
                          </button>
                        ))}
                      </div>
                    </details>
                  )}
                </div>
              )}
            </article>

            {showSideRail && (
              <aside aria-label="Chapter companion" className="hidden space-y-3 font-sans xl:block">
                <div className="rounded-2xl border border-line bg-card p-4 text-xs">
                  <div className="flex items-center justify-between text-muted">
                    <span className="font-medium text-ink">Reading pace</span>
                    <span className="tabular-nums"><ScrollPercent /></span>
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-raised">
                    <ScrollBar />
                  </div>
                  {analysis && (
                    <p className="mt-2 text-muted tabular-nums">
                      {analysis.wordCount.toLocaleString()} words · avg {analysis.avgSentenceWords} w/sentence
                    </p>
                  )}
                </div>

                {keyWords.length > 0 && (
                  <div className="rounded-2xl border border-line bg-card p-4 text-xs">
                    <h3 className="mb-2 font-medium text-ink">Key words in chapter</h3>
                    <div className="flex flex-wrap gap-1.5">
                      {keyWords.map((kw) => (
                        <button
                          key={kw.word}
                          type="button"
                          onClick={() => onWord(`rail:${kw.word}`, kw.word, '')}
                          className="rounded-lg border border-line bg-bg px-2 py-1 text-[11px] font-medium text-ink transition-colors hover:border-accent hover:bg-raised"
                          title={kw.meaning}
                        >
                          {kw.word}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {activeInTopRail && active && (
                  <div
                    role="region"
                    aria-label={`Margin definition for ${active.word}`}
                    className="rounded-2xl border border-accent/35 bg-card p-3.5 shadow-sm"
                  >
                    <WordDefinitionContent
                      word={active.word}
                      sentence={active.sentence}
                      loading={lookupLoading}
                      result={activeResult}
                      saved={activeSaved}
                      characterMatch={characterMatch}
                      compact
                      onToggleSave={toggleSave}
                      onClose={closeWordSheet}
                    />
                  </div>
                )}

                {analysis && analysis.characters.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onSetDrawerOpen(true)}
                    className="flex w-full items-center justify-between whitespace-nowrap rounded-xl border border-line bg-card px-3.5 py-2.5 text-left text-xs transition-colors hover:border-accent hover:bg-raised"
                  >
                    <span className="inline-flex items-center gap-1.5 font-medium text-ink">
                      <Users size={13} strokeWidth={1.5} className="text-accent" aria-hidden="true" />
                      Characters in guide ({analysis.characters.length})
                    </span>
                    <span className="text-muted">Open</span>
                  </button>
                )}
              </aside>
            )}
          </div>

          <article
            key={isPaginated ? `${key}:${currentPage}` : key}
            className="reading w-full cr-page-enter"
            style={{
              fontSize: settings.fontSize,
              fontFamily: FONT_STACKS[settings.fontFamily],
              lineHeight: LINE_HEIGHTS[settings.lineSpacing],
              letterSpacing: settings.letterSpacing === 'wide' ? '0.025em' : undefined,
              textAlign: settings.textAlign,
            }}
            onTouchStart={(e) => {
              if (!isPaginated || e.touches.length !== 1) return
              touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }
            }}
            onTouchEnd={(e) => {
              if (!isPaginated || !touchStartRef.current || e.changedTouches.length !== 1) return
              const dx = e.changedTouches[0].clientX - touchStartRef.current.x
              const dy = e.changedTouches[0].clientY - touchStartRef.current.y
              touchStartRef.current = null
              if (Math.abs(dx) > 64 && Math.abs(dy) < 48) {
                if (dx < 0 && currentPage < pages.length - 1) setPage(currentPage + 1)
                else if (dx > 0 && currentPage > 0) setPage(currentPage - 1)
              }
            }}
          >
            {visibleParagraphs.map(({ p, idx }) => {
              const id = bookmarkId(book.id, chapterIndex, p.id)
              const isRulerActive = settings.readingRuler && rulerIdx === idx
              const isRulerDimmed = settings.readingRuler && rulerIdx !== idx
              const paraHighlights = highlightsByPara.get(p.id)
              return (
                <div
                  key={p.id}
                  className={
                    showSideRail
                      ? 'xl:grid xl:grid-cols-[minmax(0,1fr)_19.5rem] xl:items-start xl:gap-10'
                      : ''
                  }
                >
                  <div className={`mx-auto w-full ${widthClass}`}>
                    <ParagraphBlock
                      paragraph={p}
                      isFirst={idx === 0}
                      dropCap={settings.dropCap}
                      modernMode={settings.modern}
                      activeKey={active?.key ?? null}
                      bookmarked={bookmarkedIds.has(id)}
                      highlights={paraHighlights}
                      glossary={chapter.glossary}
                      characters={analysis?.characters}
                      highlightGlossary={settings.highlightGlossary}
                      savedWords={savedWordsSet}
                      isSpeaking={speechOpen && speechParaIdx === idx}
                      isRulerActive={isRulerActive}
                      isRulerDimmed={isRulerDimmed}
                      speechSupported={speechAvailable}
                      focusMode={settings.focusMode}
                      hideDesktopNotes={useInlineMargin}
                      reportRef={`${book.title} / ${chapter.title} / ${p.id}`}
                      onFocusParagraph={() => {
                        if (settings.readingRuler) setRulerIdx(idx)
                      }}
                      onWord={onWord}
                      onEditHighlight={(h) => {
                        setEditingHighlight(h)
                        setEditNoteText(h.note ?? '')
                        setEditColor(h.color)
                      }}
                      onSpeakFromHere={() => {
                        setSpeechState({ key, open: true, playing: true, paraIdx: idx })
                      }}
                      onToggleBookmark={() => {
                        const already = bookmarkedIds.has(id)
                        onToggleBookmark({
                          id,
                          bookId: book.id,
                          bookTitle: book.title,
                          chapter: chapterIndex,
                          chapterTitle: chapter.title,
                          paragraphId: p.id,
                          snippet: makeSnippet(p.text),
                          savedAt: Date.now(),
                        })
                        onNotify?.(already ? 'Bookmark removed' : 'Bookmark saved')
                      }}
                    />
                  </div>

                  {useInlineMargin && (
                    <MarginNotesRail
                      paragraphId={p.id}
                      paragraphText={p.text}
                      highlights={paraHighlights}
                      glossary={chapter.glossary}
                      active={active}
                      lookupLoading={lookupLoading}
                      activeResult={activeResult}
                      activeSaved={activeSaved}
                      characterMatch={characterMatch}
                      onSelectGloss={onWord}
                      onEditHighlight={(h) => {
                        setEditingHighlight(h)
                        setEditNoteText(h.note ?? '')
                        setEditColor(h.color)
                      }}
                      onDownloadCard={(quote) => setQuoteCardInput({ quote })}
                      onToggleSaveWord={toggleSave}
                      onCloseWord={closeWordSheet}
                    />
                  )}
                </div>
              )
            })}

            {isPaginated && pages.length > 1 && (
              <div
                className={
                  showSideRail
                    ? 'xl:grid xl:grid-cols-[minmax(0,1fr)_19.5rem] xl:items-start xl:gap-10'
                    : ''
                }
              >
                <div
                  className={`mx-auto mt-6 flex items-center justify-between gap-3 border-t border-line pt-4 font-sans text-xs ${widthClass}`}
                >
                  <button
                    type="button"
                    disabled={currentPage === 0}
                    onClick={() => setPage(currentPage - 1)}
                    className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-line bg-card px-3.5 py-2 font-medium text-ink transition-colors hover:border-accent hover:bg-raised disabled:pointer-events-none disabled:opacity-40"
                  >
                    <ChevronLeft size={14} strokeWidth={1.5} aria-hidden="true" />
                    Previous page
                  </button>
                  <span className="font-medium tabular-nums text-muted">
                    Page {currentPage + 1} of {pages.length}
                  </span>
                  <button
                    type="button"
                    disabled={currentPage >= pages.length - 1}
                    onClick={() => setPage(currentPage + 1)}
                    className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-line bg-card px-3.5 py-2 font-medium text-ink transition-colors hover:border-accent hover:bg-raised disabled:pointer-events-none disabled:opacity-40"
                  >
                    Next page
                    <ChevronRight size={14} strokeWidth={1.5} aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}

            <div
              className={
                showSideRail
                  ? 'xl:grid xl:grid-cols-[minmax(0,1fr)_19.5rem] xl:items-start xl:gap-10'
                  : ''
              }
            >
              <div className={`mx-auto w-full ${widthClass}`}>
                {/* The recap gives the chapter away, so it waits until the reader reaches the end */}
                {!settings.focusMode && chapter.recap && (!isPaginated || currentPage >= pages.length - 1) && (
                  <details className="mt-10 rounded-2xl border border-line bg-card p-4 font-sans text-sm">
                    <summary className="-m-4 cursor-pointer p-4 font-medium text-accent">
                      Recap: {chapter.title}
                    </summary>
                    <p className="mt-2 leading-relaxed text-ink/90">{chapter.recap}</p>
                  </details>
                )}

                {!settings.focusMode && analysis && analysis.characters.length > 0 && (
                  <section className="mt-10 rounded-2xl border border-line bg-card p-5 font-sans text-sm xl:hidden">
                    <h3 className="mb-3 flex items-center gap-2 font-medium text-accent">
                      <Users size={16} strokeWidth={1.5} aria-hidden="true" />
                      {chapter.recap ? "Who's who so far" : 'Characters in this section'}
                    </h3>
                    <ul className="grid gap-2.5 sm:grid-cols-2">
                      {analysis.characters.map((c) => (
                        <li key={c.name} className="rounded-xl bg-bg p-3 text-xs leading-relaxed">
                          <p className="font-medium text-ink">{c.name}</p>
                          <p className="mt-0.5 text-muted">{c.note}</p>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}

                {!settings.focusMode && (
                  <div className="mt-8 font-sans">
                    {!isFinished ? (
                      <button
                        type="button"
                        onClick={() => onFinishChapter(chapterIndex)}
                        className="inline-flex items-center gap-2 rounded-xl border border-line bg-card px-4 py-2.5 text-sm font-medium text-ink transition-colors hover:border-accent hover:bg-raised"
                      >
                        <CheckCircle2 size={16} strokeWidth={1.5} aria-hidden="true" />
                        Mark {book.format === 'play' ? 'scene' : 'chapter'} finished
                      </button>
                    ) : (
                      <section
                        aria-label="Finished chapter"
                        className="rounded-2xl border border-line bg-card p-5 text-sm"
                      >
                        <p className="inline-flex items-center gap-1.5 font-medium text-accent">
                          <CheckCircle2 size={16} strokeWidth={1.5} aria-hidden="true" />
                          Finished {chapter.title}
                        </p>
                        <p className="mt-1 text-muted">
                          Take a breather whenever you like, or continue to the next section below.
                        </p>
                        {dueChapterWords.length > 0 && (
                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                            <span className="text-xs text-muted">
                              {dueChapterWords.length}{' '}
                              {dueChapterWords.length === 1
                                ? 'word from this chapter is'
                                : 'words from this chapter are'}{' '}
                              ready to review.
                            </span>
                            <button
                              type="button"
                              onClick={onOpenSaved}
                              className="rounded-lg border border-line bg-bg px-3 py-1.5 text-xs font-medium text-ink hover:bg-raised"
                            >
                              Review chapter words
                            </button>
                          </div>
                        )}
                        {chapterIndex < book.chapters.length - 1 && (
                          <button
                            type="button"
                            onClick={() => goTo(chapterIndex + 1)}
                            className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-medium text-bg"
                          >
                            Up next: {book.chapters[chapterIndex + 1].title}
                            <ArrowRight size={14} strokeWidth={1.5} aria-hidden="true" />
                          </button>
                        )}
                      </section>
                    )}
                  </div>
                )}

                {!settings.focusMode && (
                  <nav
                    aria-label="Chapter navigation"
                    className="mt-6 flex justify-between font-sans text-sm"
                  >
                    <button
                      type="button"
                      disabled={chapterIndex === 0}
                      onClick={() => goTo(chapterIndex - 1)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-card px-4 py-2.5 font-medium transition-colors hover:bg-raised disabled:opacity-40"
                    >
                      <ArrowLeft size={15} strokeWidth={1.5} aria-hidden="true" />
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={chapterIndex >= book.chapters.length - 1}
                      onClick={() => goTo(chapterIndex + 1)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2.5 font-medium text-bg transition-opacity hover:opacity-90 disabled:opacity-40"
                    >
                      Next {book.format === 'play' ? 'scene' : 'chapter'}
                      <ArrowRight size={15} strokeWidth={1.5} aria-hidden="true" />
                    </button>
                  </nav>
                )}
              </div>
            </div>
          </article>
        </div>
      )}

      {settings.focusMode && (
        <div className="fixed bottom-4 right-4 z-30 inline-flex items-center gap-1 rounded-full border border-line bg-card/95 p-1 font-sans text-xs font-medium text-ink shadow-md backdrop-blur">
          <button
            type="button"
            onPointerDown={onSettingsTriggerPointerDown}
            onClick={onOpenSettings}
            aria-label="Open reading studio"
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 hover:bg-raised"
          >
            <SlidersHorizontal size={13} strokeWidth={1.5} aria-hidden="true" />
            Aa
          </button>
          <span className="h-3.5 w-px bg-line" aria-hidden="true" />
          <button
            type="button"
            onClick={onExitFocus}
            aria-label="Exit focus mode"
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 hover:bg-raised"
          >
            <BookOpen size={14} strokeWidth={1.5} aria-hidden="true" />
            Exit focus
          </button>
        </div>
      )}

      {speechOpen && chapter && !selection && (
        <ReadAloudBar
          playing={speechPlaying}
          currentIndex={speechParaIdx}
          total={chapter.paragraphs.length}
          rate={settings.readAloudRate}
          voiceUri={voiceUri}
          sleepMode={sleepMode}
          sleepSecondsLeft={sleepSecondsLeft}
          onSleepChange={(next) => {
            selectSleepMode(next)
            if (next === 'chapter') onNotify?.('Sleep timer set: end of chapter')
            else if (next !== 'off') onNotify?.(`Sleep timer set: ${next} min`)
          }}
          onExtendSleep={extendSleepTimer}
          onTogglePlay={() => {
            if (speechPlaying) {
              stopSpeech()
            } else {
              setSpeechState({ key, open: true, playing: true, paraIdx: speechParaIdx })
            }
          }}
          onPrev={() =>
            setSpeechState((s) => ({ ...s, key, paraIdx: Math.max(0, s.paraIdx - 1) }))
          }
          onNext={() =>
            setSpeechState((s) => ({
              ...s,
              key,
              paraIdx: Math.min(chapter.paragraphs.length - 1, s.paraIdx + 1),
            }))
          }
          onRateChange={onRateChange}
          onVoiceChange={(next) => {
            onVoiceChange(next)
            if (isKokoroVoice(next)) preloadNeuralVoice()
          }}
          onClose={() => {
            stopSpeech()
            setSpeechState({ key, open: false, playing: false, paraIdx: 0 })
          }}
        />
      )}

      {selection && (
        <div
          role="region"
          aria-label="Selection actions"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-card px-4 pb-5 pt-3 shadow-2xl md:inset-x-auto md:bottom-6 md:left-1/2 md:w-[30rem] md:-translate-x-1/2 md:rounded-2xl md:border"
        >
          <div className="flex items-start justify-between gap-3">
            <p className="line-clamp-2 text-xs italic text-muted">“{selection.quote}”</p>
            <button
              type="button"
              aria-label="Close selection menu"
              onClick={() => {
                window.getSelection()?.removeAllRanges()
                setSelection(null)
                setNoteOpen(false)
                setNoteText('')
              }}
              className="rounded-lg p-1 text-muted hover:bg-raised hover:text-ink"
            >
              <X size={16} strokeWidth={1.5} aria-hidden="true" />
            </button>
          </div>

          {!noteOpen ? (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 font-sans text-sm">
              <div className="flex items-center gap-2">
                {HIGHLIGHT_COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    aria-label={`Highlight ${c.label}`}
                    onClick={() => saveHighlight(c.id)}
                    className="h-7 w-7 rounded-full border border-line transition-transform hover:scale-105"
                    style={{ background: c.swatch }}
                  />
                ))}
              </div>
              <div className="flex items-center gap-1.5">
                {speechAvailable && (
                  <button
                    type="button"
                    onClick={() => speakSingleWord(selection.quote, settings.readAloudRate, voiceUri)}
                    aria-label="Read selection aloud"
                    className="rounded-lg border border-line bg-bg p-1.5 text-muted hover:bg-raised hover:text-ink"
                  >
                    <Volume2 size={14} strokeWidth={1.5} aria-hidden="true" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(selection.quote)
                    setCopiedQuote(true)
                    onNotify?.('Quote copied')
                  }}
                  aria-label="Copy quote"
                  className="inline-flex items-center gap-1 rounded-lg border border-line bg-bg px-2.5 py-1.5 text-xs font-medium hover:bg-raised"
                >
                  {copiedQuote ? (
                    <Check size={13} strokeWidth={1.5} className="text-accent" aria-hidden="true" />
                  ) : (
                    <Copy size={13} strokeWidth={1.5} aria-hidden="true" />
                  )}
                  {copiedQuote ? 'Copied' : 'Copy'}
                </button>
                <button
                  type="button"
                  onClick={() => setQuoteCardInput({ quote: selection.quote })}
                  aria-label="Open quote card studio"
                  className="inline-flex items-center gap-1 rounded-lg border border-line bg-bg px-2.5 py-1.5 text-xs font-medium hover:bg-raised"
                >
                  <ImageDown size={13} strokeWidth={1.5} aria-hidden="true" />
                  Card
                </button>
                <button
                  type="button"
                  onClick={() => setNoteOpen(true)}
                  className="rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-bg"
                >
                  Add note
                </button>
              </div>
            </div>
          ) : (
            <form
              className="mt-3 space-y-3 font-sans text-sm"
              onSubmit={(e) => {
                e.preventDefault()
                saveHighlight(noteColor, noteText)
              }}
            >
              <label className="block">
                <span className="sr-only">Note</span>
                <textarea
                  rows={2}
                  autoFocus
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  placeholder="Write a note about this passage"
                  className="w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink"
                />
              </label>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {HIGHLIGHT_COLORS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      aria-label={`Note color ${c.label}`}
                      aria-pressed={noteColor === c.id}
                      onClick={() => setNoteColor(c.id)}
                      className={`h-6 w-6 rounded-full border ${
                        noteColor === c.id ? 'ring-2 ring-accent ring-offset-1' : 'border-line'
                      }`}
                      style={{ background: c.swatch }}
                    />
                  ))}
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setNoteOpen(false)}
                    className="rounded-lg border border-line px-3 py-1.5 text-xs text-muted hover:text-ink"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-bg"
                  >
                    Save note
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      )}

      <ChapterDrawer
        open={drawerOpen}
        book={book}
        chapterIndex={chapterIndex}
        chapter={chapter}
        keyWords={keyWords}
        completed={completed}
        onSelectChapter={goTo}
        onSelectWord={(w) => onWord(`drawer:${w}`, w, '')}
        onClose={() => onSetDrawerOpen(false)}
      />

      <WordSheet
        open={active !== null && !useInlineMargin}
        word={active?.word ?? ''}
        sentence={active?.sentence}
        loading={lookupLoading}
        result={activeResult}
        saved={activeSaved}
        characterMatch={characterMatch}
        onToggleSave={toggleSave}
        onClose={closeWordSheet}
      />

      <QuoteCardModal
        onShared={onShared}
        open={quoteCardInput !== null}
        input={
          quoteCardInput
            ? {
                quote: quoteCardInput.quote,
                bookId: book.id,
                bookTitle: book.title,
                author: book.author,
                chapterIndex,
                chapterTitle: chapter?.title ?? book.chapters[chapterIndex]?.title ?? 'Passage',
                cover: book.cover,
              }
            : null
        }
        onClose={() => setQuoteCardInput(null)}
      />

      <ModalDialog
        open={editingHighlight !== null}
        onClose={() => setEditingHighlight(null)}
        ariaLabel="Edit highlight note"
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl shadow-xl"
      >
        {editingHighlight && (
          <form
            className="space-y-4 p-5 text-sm"
            onSubmit={(e) => {
              e.preventDefault()
              onUpdateHighlight(editingHighlight.id, { color: editColor, note: editNoteText })
              setEditingHighlight(null)
            }}
          >
            <div className="flex items-center justify-between border-b border-line pb-3">
              <h1 className="font-editorial text-lg font-medium">Edit highlight</h1>
              <button
                type="button"
                onClick={() => setEditingHighlight(null)}
                aria-label="Close"
                className="rounded-lg p-1 text-muted hover:bg-raised hover:text-ink"
              >
                <X size={16} strokeWidth={1.5} aria-hidden="true" />
              </button>
            </div>
            <p className="reading rounded-lg bg-bg px-3 py-2 text-xs italic text-muted">
              “{editingHighlight.quote}”
            </p>
            <textarea
              rows={3}
              value={editNoteText}
              onChange={(e) => setEditNoteText(e.target.value)}
              placeholder="Add or edit a note for this highlight"
              aria-label="Highlight note"
              className="w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink"
            />
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {HIGHLIGHT_COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    aria-label={`Color ${c.label}`}
                    aria-pressed={editColor === c.id}
                    onClick={() => setEditColor(c.id)}
                    className={`h-6 w-6 rounded-full border ${
                      editColor === c.id ? 'ring-2 ring-accent ring-offset-1' : 'border-line'
                    }`}
                    style={{ background: c.swatch }}
                  />
                ))}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onRemoveHighlight(editingHighlight.id)
                    setEditingHighlight(null)
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-line px-3 py-1.5 text-xs text-muted hover:text-ink"
                >
                  <Trash2 size={13} strokeWidth={1.5} aria-hidden="true" />
                  Delete
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-accent px-3.5 py-1.5 text-xs font-medium text-bg"
                >
                  Save
                </button>
              </div>
            </div>
          </form>
        )}
      </ModalDialog>
    </main>
  )
}
