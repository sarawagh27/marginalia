import { appBaseUrl } from '../sync/routes'
import type { AmbientSound } from '../sync/storage'

type Music = 'nocturne' | 'prelude' | 'aria'
type RoomNoise = Exclude<AmbientSound, 'off' | Music>

/** Seconds of each recording to loop. Every file runs FADE seconds longer, to blend into its start. */
const LOOP_SECONDS: Record<RoomNoise, number> = {
  rain: 72,
  storm: 80,
  hearth: 48,
  library: 14.9975, // exactly fifteen ticks of the clock
  sea: 33.5,
}
const FADE = 1.8
/** The Aria was recorded much more quietly than everything else. */
const ARIA_GAIN = 2.4

interface Voice {
  gain: GainNode
  /** Stops the sound after this many seconds, once its fade is done. */
  stop(seconds: number): void
  /** Music only: browsers may refuse to start it before the reader clicks. */
  play?(): void
}

const isMusic = (mode: AmbientSound): mode is Music =>
  mode === 'nocturne' || mode === 'prelude' || mode === 'aria'

/** Room sounds: real recordings, looped without a join and cross-faded when the reader switches. */
class AmbientEngine {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private voice: Voice | null = null
  private sources = new Map<AmbientSound, Promise<AudioBuffer | string>>()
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

  /**
   * Room noise is decoded whole so it can loop without a join. A piece of music would take about 100 MB
   * that way, so it stays compressed, as a blob URL. Fetching it whole also lets the offline cache keep it.
   */
  private load(ctx: AudioContext, mode: Exclude<AmbientSound, 'off'>): Promise<AudioBuffer | string> {
    let pending = this.sources.get(mode)
    if (!pending) {
      pending = fetch(`${appBaseUrl()}sounds/${mode}.mp3`)
        .then((res) => {
          if (!res.ok) throw new Error(`Room sound ${mode}: ${res.status}`)
          return res.blob()
        })
        .then(async (blob) =>
          isMusic(mode)
            ? URL.createObjectURL(blob)
            : blendLoop(await ctx.decodeAudioData(await blob.arrayBuffer()), LOOP_SECONDS[mode]),
        )
      // Let a failed download (offline, say) be tried again next time
      pending.catch(() => this.sources.delete(mode))
      this.sources.set(mode, pending)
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
      const resume = () => {
        void ctx.resume().catch(() => {})
        this.voice?.play?.()
      }
      resume()
      // After a refresh, browsers keep audio paused until the reader clicks or types
      window.addEventListener('pointerup', resume, { once: true })
      window.addEventListener('keydown', resume, { once: true })
    }
    this.applyLevel()
    if (this.mode === mode) return

    this.mode = mode
    this.load(ctx, mode)
      .then((loaded) => {
        // The reader may have switched again while this one was loading
        if (this.mode !== mode) return
        this.release(1.2)
        const gain = ctx.createGain()
        gain.gain.setValueAtTime(0, ctx.currentTime)
        gain.gain.linearRampToValueAtTime(mode === 'aria' ? ARIA_GAIN : 1, ctx.currentTime + 1.2)
        gain.connect(this.master!)
        this.voice = typeof loaded === 'string' ? playMusic(ctx, loaded, gain) : playLoop(ctx, loaded, gain)
      })
      .catch(() => {
        if (this.mode === mode) this.mode = 'off'
      })
  }

  /** Fades out whatever is playing, then frees it. */
  private release(seconds: number): void {
    if (!this.ctx || !this.voice) return
    const { gain, stop } = this.voice
    const now = this.ctx.currentTime
    this.voice = null
    gain.gain.cancelScheduledValues(now)
    gain.gain.setValueAtTime(gain.gain.value, now)
    gain.gain.linearRampToValueAtTime(0, now + seconds)
    stop(seconds)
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

function playLoop(ctx: AudioContext, buffer: AudioBuffer, gain: GainNode): Voice {
  const source = ctx.createBufferSource()
  source.buffer = buffer
  source.loop = true
  source.connect(gain)
  source.start()
  return { gain, stop: (seconds) => source.stop(ctx.currentTime + seconds) }
}

function playMusic(ctx: AudioContext, url: string, gain: GainNode): Voice {
  const audio = new Audio(url)
  audio.loop = true
  ctx.createMediaElementSource(audio).connect(gain)
  const play = () => void audio.play().catch(() => {})
  play()
  return { gain, play, stop: (seconds) => window.setTimeout(() => audio.pause(), seconds * 1000) }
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
