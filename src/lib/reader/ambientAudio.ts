import { appBaseUrl } from '../sync/routes'
import type { AmbientSound } from '../sync/storage'

/** Seconds of each recording to loop. Every file runs FADE seconds longer, to blend into its start. */
const LOOP_SECONDS: Record<Exclude<AmbientSound, 'off'>, number> = {
  rain: 72,
  storm: 80,
  hearth: 48,
  library: 14.9975, // exactly fifteen ticks of the clock
  sea: 33.5,
}
const FADE = 1.8

interface Voice {
  source: AudioBufferSourceNode
  gain: GainNode
}

/** Room sounds: real recordings, looped without a join and cross-faded when the reader switches. */
class AmbientEngine {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private voice: Voice | null = null
  private buffers = new Map<AmbientSound, Promise<AudioBuffer>>()
  private mode: AmbientSound = 'off'
  private volume = 0.35
  private ducked = false

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx
    if (typeof window === 'undefined' || !window.AudioContext) return null
    this.ctx = new AudioContext()
    this.master = this.ctx.createGain()
    this.master.gain.value = this.level()
    this.master.connect(this.ctx.destination)
    return this.ctx
  }

  private load(ctx: AudioContext, mode: Exclude<AmbientSound, 'off'>): Promise<AudioBuffer> {
    let pending = this.buffers.get(mode)
    if (!pending) {
      pending = fetch(`${appBaseUrl()}sounds/${mode}.mp3`)
        .then((res) => {
          if (!res.ok) throw new Error(`Room sound ${mode}: ${res.status}`)
          return res.arrayBuffer()
        })
        .then((data) => ctx.decodeAudioData(data))
        .then((buffer) => blendLoop(buffer, LOOP_SECONDS[mode]))
      // Let a failed download (offline, say) be tried again next time
      pending.catch(() => this.buffers.delete(mode))
      this.buffers.set(mode, pending)
    }
    return pending
  }

  private level(): number {
    return this.volume * (this.ducked ? 0.8 : 1.6)
  }

  private applyLevel(): void {
    if (this.ctx) this.master?.gain.setTargetAtTime(this.level(), this.ctx.currentTime, 0.25)
  }

  duck(ducked: boolean): void {
    this.ducked = ducked
    this.applyLevel()
  }

  set(mode: AmbientSound, volume = this.volume): void {
    this.volume = Math.max(0, Math.min(1, volume))
    if (mode === 'off') {
      this.stop()
      return
    }
    const ctx = this.ensureContext()
    if (!ctx) return

    if (ctx.state === 'suspended') {
      const resume = () => void ctx.resume().catch(() => {})
      resume()
      // After a refresh, browsers keep audio paused until the reader clicks or types
      window.addEventListener('pointerup', resume, { once: true })
      window.addEventListener('keydown', resume, { once: true })
    }
    this.applyLevel()
    if (this.mode === mode) return

    this.mode = mode
    this.load(ctx, mode)
      .then((buffer) => {
        // The reader may have switched again while this one was loading
        if (this.mode !== mode) return
        this.release(1.2)
        const source = ctx.createBufferSource()
        source.buffer = buffer
        source.loop = true
        const gain = ctx.createGain()
        gain.gain.setValueAtTime(0, ctx.currentTime)
        gain.gain.linearRampToValueAtTime(1, ctx.currentTime + 1.2)
        source.connect(gain).connect(this.master!)
        source.start()
        this.voice = { source, gain }
      })
      .catch(() => {
        if (this.mode === mode) this.mode = 'off'
      })
  }

  /** Fades out whatever is playing, then frees it. */
  private release(seconds: number): void {
    if (!this.ctx || !this.voice) return
    const { source, gain } = this.voice
    const now = this.ctx.currentTime
    this.voice = null
    gain.gain.cancelScheduledValues(now)
    gain.gain.setValueAtTime(gain.gain.value, now)
    gain.gain.linearRampToValueAtTime(0, now + seconds)
    source.stop(now + seconds)
  }

  stop(): void {
    this.mode = 'off'
    this.release(0.6)
  }

  fadeOut(durationMs = 4500, onComplete?: () => void): void {
    this.mode = 'off'
    this.release(durationMs / 1000)
    window.setTimeout(() => {
      if (this.mode === 'off') onComplete?.()
    }, durationMs)
  }
}

/** Blends the end of the recording over its start, so the loop has no audible join. */
function blendLoop(recording: AudioBuffer, seconds: number): AudioBuffer {
  const rate = recording.sampleRate
  const fade = Math.floor(FADE * rate)
  const length = Math.min(Math.floor(seconds * rate), recording.length - fade)
  const loop = new AudioBuffer({ length, numberOfChannels: recording.numberOfChannels, sampleRate: rate })
  for (let ch = 0; ch < recording.numberOfChannels; ch += 1) {
    const from = recording.getChannelData(ch)
    const to = loop.getChannelData(ch)
    to.set(from.subarray(0, length))
    for (let i = 0; i < fade; i += 1) {
      const t = ((i / fade) * Math.PI) / 2
      to[i] = from[i] * Math.sin(t) + from[length + i] * Math.cos(t)
    }
  }
  return loop
}

export const ambientAudio = new AmbientEngine()
