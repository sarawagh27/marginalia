import type { KokoroVoiceKey, WorkerRequest, WorkerResponse } from './kokoro.worker'

export type NeuralStatusState = 'idle' | 'loading' | 'ready' | 'generating' | 'error'

export interface NeuralStatus {
  state: NeuralStatusState
  pct: number
  message?: string
}

export interface SpeakKokoroOptions {
  text: string
  voice: KokoroVoiceKey
  speed: number
  onEnd: () => void
  onError: (message: string) => void
}

let worker: Worker | null = null
let currentStatus: NeuralStatus = { state: 'idle', pct: 0 }
const listeners = new Set<(status: NeuralStatus) => void>()

let requestSeq = 0
let activeRequest: {
  id: number
  audio: HTMLAudioElement | null
  queue: string[]
  streamDone: boolean
  playing: boolean
  cancelled: boolean
  onEnd: () => void
  onError: (message: string) => void
} | null = null

function emitStatus(next: NeuralStatus): void {
  currentStatus = next
  for (const fn of listeners) fn(next)
}

export function isNeuralSpeechSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof Worker !== 'undefined' &&
    typeof Audio !== 'undefined'
  )
}

export function getNeuralStatus(): NeuralStatus {
  return currentStatus
}

export function subscribeNeuralStatus(listener: (status: NeuralStatus) => void): () => void {
  listeners.add(listener)
  listener(currentStatus)
  return () => listeners.delete(listener)
}

function playNextQueued(req: NonNullable<typeof activeRequest>): void {
  if (req.cancelled || activeRequest !== req) return
  if (req.playing) return

  const url = req.queue.shift()
  if (!url) {
    if (req.streamDone) {
      activeRequest = null
      if (currentStatus.state === 'generating') {
        emitStatus({ state: 'ready', pct: 100 })
      }
      req.onEnd()
    }
    return
  }

  req.playing = true
  const audio = new Audio(url)
  req.audio = audio

  const cleanupUrl = () => {
    URL.revokeObjectURL(url)
    if (req.audio === audio) req.audio = null
    req.playing = false
  }

  audio.onended = () => {
    cleanupUrl()
    playNextQueued(req)
  }

  audio.onerror = () => {
    cleanupUrl()
    if (!req.cancelled && activeRequest === req) {
      activeRequest = null
      const msg = 'Could not play generated studio audio.'
      emitStatus({ state: 'error', pct: 0, message: msg })
      req.onError(msg)
    }
  }

  void audio.play().catch(() => {
    cleanupUrl()
    if (!req.cancelled && activeRequest === req) {
      activeRequest = null
      const msg = 'Audio playback was blocked by the browser. Press Play again.'
      emitStatus({ state: 'error', pct: 0, message: msg })
      req.onError(msg)
    }
  })
}

function ensureWorker(): Worker {
  if (worker) return worker
  worker = new Worker(new URL('./kokoro.worker.ts', import.meta.url), { type: 'module' })
  worker.addEventListener('message', (event: MessageEvent<WorkerResponse>) => {
    const msg = event.data
    if (msg.type === 'progress') {
      emitStatus({ state: 'loading', pct: msg.pct, message: msg.detail })
      return
    }
    if (msg.type === 'ready') {
      emitStatus({
        state: activeRequest ? 'generating' : 'ready',
        pct: 100,
      })
      return
    }
    if (msg.type === 'chunk') {
      if (!activeRequest || activeRequest.id !== msg.id || activeRequest.cancelled) return
      const blobUrl = URL.createObjectURL(new Blob([msg.wav], { type: 'audio/wav' }))
      activeRequest.queue.push(blobUrl)
      if (currentStatus.state === 'generating') {
        emitStatus({ state: 'ready', pct: 100 })
      }
      playNextQueued(activeRequest)
      return
    }
    if (msg.type === 'done') {
      if (!activeRequest || activeRequest.id !== msg.id || activeRequest.cancelled) return
      activeRequest.streamDone = true
      if (!activeRequest.playing && activeRequest.queue.length === 0) {
        const doneReq = activeRequest
        activeRequest = null
        emitStatus({ state: 'ready', pct: 100 })
        doneReq.onEnd()
      }
      return
    }
    if (msg.type === 'error') {
      if (msg.id !== undefined && activeRequest && activeRequest.id !== msg.id) return
      const failedReq = activeRequest
      stopNeuralSpeech(false)
      emitStatus({ state: 'error', pct: 0, message: msg.message })
      failedReq?.onError(msg.message)
    }
  })

  worker.addEventListener('error', () => {
    const failedReq = activeRequest
    stopNeuralSpeech(false)
    const message = 'Could not load HD studio voice worker.'
    emitStatus({ state: 'error', pct: 0, message })
    failedReq?.onError(message)
  })

  return worker
}

export function stopNeuralSpeech(resetStatus = true): void {
  if (activeRequest) {
    const req = activeRequest
    req.cancelled = true
    activeRequest = null
    if (req.audio) {
      req.audio.onended = null
      req.audio.onerror = null
      req.audio.pause()
      req.audio.src = ''
      req.audio = null
    }
    for (const url of req.queue) URL.revokeObjectURL(url)
    req.queue = []
    if (worker) {
      const cancelMsg: WorkerRequest = { type: 'cancel', id: req.id }
      worker.postMessage(cancelMsg)
    }
  }
  if (resetStatus && currentStatus.state === 'generating') {
    emitStatus({ state: 'ready', pct: 100 })
  }
}

export function preloadNeuralVoice(): void {
  if (!isNeuralSpeechSupported()) return
  if (currentStatus.state === 'ready' || currentStatus.state === 'loading') return
  emitStatus({ state: 'loading', pct: 0, message: 'Preparing HD studio voice (~90 MB, saved offline)…' })
  const w = ensureWorker()
  const msg: WorkerRequest = { type: 'init' }
  w.postMessage(msg)
}

export function speakWithKokoro({
  text,
  voice,
  speed,
  onEnd,
  onError,
}: SpeakKokoroOptions): () => void {
  if (!isNeuralSpeechSupported()) {
    const msg = 'Studio voices are not supported in this browser.'
    onError(msg)
    return () => {}
  }

  stopNeuralSpeech(false)
  const id = ++requestSeq
  const req = {
    id,
    audio: null,
    queue: [],
    streamDone: false,
    playing: false,
    cancelled: false,
    onEnd,
    onError,
  }
  activeRequest = req

  if (currentStatus.state === 'ready') {
    emitStatus({ state: 'generating', pct: 100, message: 'Synthesizing paragraph…' })
  } else {
    emitStatus({
      state: 'loading',
      pct: currentStatus.pct,
      message: 'Preparing HD studio voice (~90 MB, saved offline)…',
    })
  }

  const w = ensureWorker()
  const msg: WorkerRequest = { type: 'speak', id, text, voice, speed }
  w.postMessage(msg)

  return () => {
    if (activeRequest?.id === id) stopNeuralSpeech()
  }
}
