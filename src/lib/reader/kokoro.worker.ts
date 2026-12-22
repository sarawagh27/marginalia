import type { GenerateOptions, KokoroTTS } from 'kokoro-js'

export type KokoroVoiceKey = NonNullable<GenerateOptions['voice']>

export type WorkerRequest =
  | { type: 'init' }
  | { type: 'speak'; id: number; text: string; voice: KokoroVoiceKey; speed: number }
  | { type: 'prefetch'; id: number; text: string; voice: KokoroVoiceKey; speed: number }
  | { type: 'cancel'; id: number }

export type WorkerResponse =
  | { type: 'progress'; pct: number; detail: string }
  | { type: 'ready' }
  | { type: 'chunk'; id: number; wav: ArrayBuffer }
  | { type: 'done'; id: number }
  | { type: 'prefetch-chunk'; id: number; wav: ArrayBuffer }
  | { type: 'prefetch-done'; id: number }
  | { type: 'error'; id?: number; message: string }

interface WorkerPort {
  postMessage: (message: WorkerResponse, transfer?: Transferable[]) => void
  addEventListener: (type: 'message', listener: (event: MessageEvent<WorkerRequest>) => void) => void
}

const port = globalThis as unknown as WorkerPort
const MODEL_ID = 'onnx-community/Kokoro-82M-v1.0-ONNX'

let ttsPromise: Promise<KokoroTTS> | null = null
let activeId = 0
let prefetchId = 0

function loadModel(): Promise<KokoroTTS> {
  if (ttsPromise) return ttsPromise

  const fileTotals = new Map<string, { loaded: number; total: number }>()
  let lastPct = -1

  ttsPromise = (async () => {
    const { KokoroTTS } = await import('kokoro-js')
    const instance = await KokoroTTS.from_pretrained(MODEL_ID, {
      dtype: 'q8',
      device: 'wasm',
      progress_callback: (info) => {
        if (info.status !== 'progress') return
        const file = 'file' in info && typeof info.file === 'string' ? info.file : 'model'
        const loaded = 'loaded' in info && typeof info.loaded === 'number' ? info.loaded : 0
        const total = 'total' in info && typeof info.total === 'number' ? info.total : 0
        if (total <= 0) return

        fileTotals.set(file, { loaded, total })
        let sumLoaded = 0
        let sumTotal = 0
        for (const entry of fileTotals.values()) {
          sumLoaded += entry.loaded
          sumTotal += entry.total
        }
        const pct = Math.min(99, Math.max(0, Math.round((sumLoaded / sumTotal) * 100)))
        if (pct !== lastPct) {
          lastPct = pct
          port.postMessage({
            type: 'progress',
            pct,
            detail: 'Downloading HD studio voice (~90 MB, saved offline)',
          })
        }
      },
    })
    port.postMessage({ type: 'ready' })
    return instance
  })().catch((err) => {
    ttsPromise = null
    throw err
  })

  return ttsPromise
}

function errorText(err: unknown): string {
  if (err instanceof Error && err.message) {
    if (/failed to fetch|network|offline/i.test(err.message)) {
      return 'Could not download studio voice (offline or blocked). Switch to a Preset or Device voice.'
    }
    return err.message
  }
  return 'Could not start HD studio voice.'
}

port.addEventListener('message', async (event) => {
  const msg = event.data
  if (msg.type === 'cancel') {
    if (msg.id === activeId) activeId = 0
    if (msg.id === prefetchId) prefetchId = 0
    return
  }

  if (msg.type === 'init') {
    try {
      await loadModel()
    } catch (err) {
      port.postMessage({ type: 'error', message: errorText(err) })
    }
    return
  }

  if (msg.type === 'prefetch') {
    const id = msg.id
    prefetchId = id
    try {
      const tts = await loadModel()
      if (activeId !== 0 || prefetchId !== id) return

      const { TextSplitterStream } = await import('kokoro-js')
      if (activeId !== 0 || prefetchId !== id) return

      const splitter = new TextSplitterStream()
      splitter.push(msg.text)
      splitter.close()

      for await (const { audio } of tts.stream(splitter, {
        voice: msg.voice,
        speed: msg.speed,
      })) {
        if (activeId !== 0 || prefetchId !== id) break
        const wav = audio.toWav()
        port.postMessage({ type: 'prefetch-chunk', id, wav }, [wav])
      }

      if (activeId === 0 && prefetchId === id) {
        prefetchId = 0
        port.postMessage({ type: 'prefetch-done', id })
      }
    } catch {
      if (prefetchId === id) prefetchId = 0
    }
    return
  }

  if (msg.type === 'speak') {
    const id = msg.id
    activeId = id
    prefetchId = 0
    try {
      const tts = await loadModel()
      if (activeId !== id) return

      const { TextSplitterStream } = await import('kokoro-js')
      if (activeId !== id) return

      const splitter = new TextSplitterStream()
      splitter.push(msg.text)
      splitter.close()

      for await (const { audio } of tts.stream(splitter, {
        voice: msg.voice,
        speed: msg.speed,
      })) {
        if (activeId !== id) break
        const wav = audio.toWav()
        port.postMessage({ type: 'chunk', id, wav }, [wav])
      }

      if (activeId === id) {
        activeId = 0
        port.postMessage({ type: 'done', id })
      }
    } catch (err) {
      if (activeId === id) {
        activeId = 0
        port.postMessage({ type: 'error', id, message: errorText(err) })
      }
    }
  }
})
