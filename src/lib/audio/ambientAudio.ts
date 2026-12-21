export type AmbientSound = 'off' | 'rain' | 'hearth' | 'library' | 'sea'

class AmbientEngine {
  private ctx: AudioContext | null = null
  private gain: GainNode | null = null
  private source: AudioBufferSourceNode | null = null
  private filter: BiquadFilterNode | null = null
  private panner: StereoPannerNode | null = null
  private lfo: OscillatorNode | null = null
  private lfoGain: GainNode | null = null
  private mode: AmbientSound = 'off'
  private volume = 0.35
  private ducked = false

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return null
    if (!this.ctx) {
      this.ctx = new Ctor()
      this.gain = this.ctx.createGain()
      this.gain.gain.value = 0
      this.filter = this.ctx.createBiquadFilter()
      this.panner = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null

      if (this.panner) {
        this.filter.connect(this.panner)
        this.panner.connect(this.gain)
        this.lfo = this.ctx.createOscillator()
        this.lfo.frequency.value = 0.08
        this.lfoGain = this.ctx.createGain()
        this.lfoGain.gain.value = 0.25
        this.lfo.connect(this.lfoGain)
        this.lfoGain.connect(this.panner.pan)
        this.lfo.start()
      } else {
        this.filter.connect(this.gain)
      }
      this.gain.connect(this.ctx.destination)
    }
    return this.ctx
  }

  private buildNoiseBuffer(ctx: AudioContext, mode: Exclude<AmbientSound, 'off'>): AudioBuffer {
    const seconds = mode === 'sea' ? 8 : 4
    const length = ctx.sampleRate * seconds
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate)

    for (let ch = 0; ch < 2; ch += 1) {
      const data = buffer.getChannelData(ch)
      let last = 0
      for (let i = 0; i < length; i += 1) {
        const white = Math.random() * 2 - 1
        if (mode === 'rain') {
          last = (last + 0.06 * white) / 1.06
          const drop = Math.random() < 0.0012 ? (Math.random() - 0.5) * 0.45 : 0
          data[i] = last * 2.1 + drop
        } else if (mode === 'hearth') {
          last = (last + 0.025 * white) / 1.025
          const crackle = Math.random() < 0.0008 ? (Math.random() - 0.5) * 0.85 : 0
          data[i] = last * 2.8 + crackle
        } else if (mode === 'sea') {
          // Slow rolling tidal surf swell with soft phase offset across L/R channels
          last = (last + 0.032 * white) / 1.032
          const phase = (i / ctx.sampleRate) * ((Math.PI * 2) / seconds) + ch * 0.25
          const swell = 0.52 + 0.48 * Math.sin(phase)
          data[i] = last * 2.6 * swell
        } else {
          // Quiet library room tone
          last = (last + 0.015 * white) / 1.015
          data[i] = last * 1.4
        }
      }
    }
    return buffer
  }

  private computeGain(): number {
    const base =
      this.mode === 'library'
        ? this.volume * 0.18
        : this.mode === 'hearth'
          ? this.volume * 0.28
          : this.mode === 'sea'
            ? this.volume * 0.26
            : this.volume * 0.24
    return this.ducked ? base * 0.62 : base
  }

  private applyGain(rampSeconds = 0.25): void {
    if (!this.ctx || !this.gain || this.mode === 'off') return
    this.gain.gain.setTargetAtTime(this.computeGain(), this.ctx.currentTime, rampSeconds)
  }

  duck(ducked: boolean): void {
    if (this.ducked === ducked) return
    this.ducked = ducked
    this.applyGain(0.3)
  }

  set(mode: AmbientSound, volume = this.volume): void {
    this.volume = Math.max(0, Math.min(1, volume))
    if (mode === 'off') {
      this.stop()
      return
    }

    const ctx = this.ensureContext()
    if (!ctx || !this.gain || !this.filter) return

    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {})
    }

    if (this.mode !== mode || !this.source) {
      this.stopSourceOnly()
      const src = ctx.createBufferSource()
      src.buffer = this.buildNoiseBuffer(ctx, mode)
      src.loop = true

      if (mode === 'rain') {
        this.filter.type = 'bandpass'
        this.filter.frequency.value = 1100
        this.filter.Q.value = 0.55
        if (this.lfoGain) this.lfoGain.gain.value = 0.22
      } else if (mode === 'hearth') {
        this.filter.type = 'lowpass'
        this.filter.frequency.value = 620
        this.filter.Q.value = 0.7
        if (this.lfoGain) this.lfoGain.gain.value = 0.14
      } else if (mode === 'sea') {
        this.filter.type = 'lowpass'
        this.filter.frequency.value = 480
        this.filter.Q.value = 0.6
        if (this.lfoGain) this.lfoGain.gain.value = 0.3
      } else {
        this.filter.type = 'lowpass'
        this.filter.frequency.value = 340
        this.filter.Q.value = 0.5
        if (this.lfoGain) this.lfoGain.gain.value = 0.08
      }

      src.connect(this.filter)
      src.start()
      this.source = src
      this.mode = mode
    }

    this.applyGain(0.18)
  }

  private stopSourceOnly(): void {
    if (this.source) {
      try {
        this.source.stop()
        this.source.disconnect()
      } catch {
        // ignore
      }
      this.source = null
    }
  }

  stop(): void {
    this.mode = 'off'
    if (this.ctx && this.gain) {
      this.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.12)
    }
    window.setTimeout(() => {
      if (this.mode === 'off') this.stopSourceOnly()
    }, 250)
  }

  fadeOut(durationMs = 4500, onComplete?: () => void): void {
    if (!this.ctx || !this.gain || this.mode === 'off') {
      this.stop()
      onComplete?.()
      return
    }
    const seconds = Math.max(0.5, durationMs / 1000)
    this.mode = 'off'
    this.gain.gain.cancelScheduledValues(this.ctx.currentTime)
    this.gain.gain.setValueAtTime(this.gain.gain.value, this.ctx.currentTime)
    this.gain.gain.linearRampToValueAtTime(0, this.ctx.currentTime + seconds)
    window.setTimeout(() => {
      if (this.mode === 'off') {
        this.stopSourceOnly()
        onComplete?.()
      }
    }, durationMs + 100)
  }
}

export const ambientAudio = new AmbientEngine()
