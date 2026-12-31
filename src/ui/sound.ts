import type { GameEvent } from '../sim/game'
/** All sound is made here from oscillators and noise. No audio files. */
export class Sound {
  volume = 0.7
  private ctx: AudioContext | null = null
  private out!: GainNode
  private noise!: AudioBuffer
  private engine: { o: OscillatorNode; g: GainNode; f: BiquadFilterNode } | null = null

  start() {
    if (this.ctx) { void this.ctx.resume(); return }
    try {
      const c = (this.ctx = new AudioContext())
      const squash = c.createDynamicsCompressor()
      this.out = c.createGain(); this.out.gain.value = this.volume; this.out.connect(squash).connect(c.destination)
      this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate)
      const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
      const o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter()
      o.type = 'sawtooth'; f.type = 'lowpass'; g.gain.value = 0; o.connect(f).connect(g).connect(this.out); o.start()
      this.engine = { o, g, f }
    } catch { this.ctx = null }
  }
  setVolume(v: number) { this.volume = v; if (this.ctx) this.out.gain.value = v }

  private tone(type: OscillatorType, from: number, to: number, time: number, gain: number, delay = 0) {
    const c = this.ctx!, t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain()
    o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + time)
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + time)
    o.connect(g).connect(this.out); o.start(t); o.stop(t + time)
  }
  private hiss(freq: number, q: number, time: number, gain: number, delay = 0, type: BiquadFilterType = 'bandpass') {
    const c = this.ctx!, t = c.currentTime + delay, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain()
    s.buffer = this.noise; f.type = type; f.frequency.value = freq; f.Q.value = q
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + time)
    s.connect(f).connect(g).connect(this.out); s.start(t, Math.random() * 0.5, time + 0.02)
  }

  react(e: GameEvent, distance: number) {
    if (!this.ctx) return
    const far = 1 / (1 + distance * 0.045)
    switch (e.type) {
      case 'shot': this.hiss(1500, 0.5, 0.16, 0.8, 0, 'lowpass'); this.tone('triangle', 210, 48, 0.13, 0.9); this.hiss(5200, 1, 0.035, 0.4); break
      case 'hit':
        this.tone('square', e.crit ? 1500 : 880, e.crit ? 1900 : 700, 0.05, 0.16)
        if (e.crit) this.tone('sine', 2300, 2900, 0.1, 0.2, 0.02)
        this.hiss(700, 1, 0.07, 0.45)
        if (e.kill) { this.tone('triangle', 520, 90, 0.28, 0.5, 0.03); this.tone('sine', 660, 990, 0.12, 0.22, 0.08) }
        break
      case 'enemyShot': this.tone('sawtooth', 420, 130, 0.12, 0.4 * far); this.hiss(1100, 1, 0.08, 0.35 * far); break
      case 'windup': this.tone('sine', 380, 900, 0.38, 0.28 * far); break
      case 'hurt': if (e.shield) { this.tone('sine', 700, 220, 0.16, 0.4); this.hiss(3200, 3, 0.1, 0.25) } else { this.tone('triangle', 150, 55, 0.2, 0.8); this.hiss(420, 1, 0.12, 0.6) } break
      case 'died': this.tone('sawtooth', 260, 40, 0.9, 0.45); break
      case 'spark': this.hiss(2600, 2, 0.05, 0.25 * far); break
      case 'reload': this.hiss(1900, 5, 0.05, 0.4); this.hiss(1300, 5, 0.06, 0.4, 0.42); break
      case 'reloaded': this.hiss(2400, 4, 0.06, 0.5); this.tone('square', 300, 220, 0.04, 0.12); break
      case 'jump': this.hiss(600, 1, 0.09, 0.2); break
      case 'land': this.tone('sine', 110, 45, 0.12, Math.min(0.7, e.speed / 16)); break
      case 'step': this.hiss(320, 1.2, 0.05, 0.16); break
      case 'board': case 'exit': this.hiss(900, 0.8, 0.3, 0.3); this.tone('sine', e.type === 'board' ? 300 : 500, e.type === 'board' ? 500 : 300, 0.2, 0.2); break
      case 'takeoff': this.tone('sawtooth', 50, 160, 1, 0.3); break
      case 'touchdown': this.tone('sine', 90, 35, 0.35, 0.8); this.hiss(500, 0.6, 0.5, 0.35); break
      case 'bump': this.tone('triangle', 120, 40, 0.25, 0.9); break
      case 'noSpot': this.tone('square', 220, 200, 0.16, 0.15); break
      case 'goal': [523, 659, 784].forEach((f, i) => this.tone('triangle', f, f, 0.22, 0.26, i * 0.09)); break
      case 'respawn': this.tone('sine', 220, 440, 0.3, 0.3); break
    }
  }
  /** level 0..1, or 0 when nobody is flying. */
  hum(level: number) {
    if (!this.ctx || !this.engine) return
    const t = this.ctx.currentTime
    this.engine.g.gain.setTargetAtTime(level > 0 ? 0.05 + level * 0.12 : 0, t, 0.12)
    this.engine.o.frequency.setTargetAtTime(48 + level * 75, t, 0.12)
    this.engine.f.frequency.setTargetAtTime(220 + level * 900, t, 0.12)
  }
}
