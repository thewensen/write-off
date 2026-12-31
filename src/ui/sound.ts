import type { GameEvent } from '../sim/game'
/** How each person sounds: pitch, how much it wanders, how fast they talk. */
const VOICE: Partial<Record<string, { f: number; wide: number; gap: number; type: OscillatorType; bend: number; gain: number; air: number }>> = {
  fp: { f: 520, wide: 0.02, gap: 0.075, type: 'square', bend: 1, gain: 0.045, air: 0 }, od: { f: 190, wide: 0.035, gap: 0.1, type: 'sawtooth', bend: 0.9, gain: 0.07, air: 0.03 },
  dez: { f: 330, wide: 0.06, gap: 0.062, type: 'triangle', bend: 1.12, gain: 0.13, air: 0.02 }, pell: { f: 128, wide: 0.018, gap: 0.12, type: 'sine', bend: 0.97, gain: 0.26, air: 0.012 },
  gang: { f: 150, wide: 0.08, gap: 0.08, type: 'sawtooth', bend: 0.8, gain: 0.08, air: 0.05 }, tape: { f: 240, wide: 0.04, gap: 0.11, type: 'triangle', bend: 0.95, gain: 0.08, air: 0.08 },
}
/** All sound is made here from oscillators and noise. No audio files. */
export class Sound {
  volume = 0.7
  /** What the player holds, so shots sound right. */
  gun = 'pistol'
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
      case 'shot': {
        if (!e.first) break
        const k = this.gun
        if (k === 'shotgun') { this.hiss(1100, 0.4, 0.3, 1.1, 0, 'lowpass'); this.tone('triangle', 150, 34, 0.22, 1.1); this.hiss(4200, 1, 0.05, 0.5); this.hiss(1500, 4, 0.06, 0.35, 0.34); this.hiss(1900, 4, 0.06, 0.35, 0.46) }
        else if (k === 'rail') { this.tone('sawtooth', 1400, 60, 0.35, 0.7); this.hiss(2500, 0.6, 0.35, 0.8, 0, 'lowpass'); this.tone('sine', 90, 30, 0.4, 1) }
        else if (k === 'rifle') { this.hiss(2100, 0.5, 0.09, 0.62, 0, 'lowpass'); this.tone('triangle', 260, 70, 0.07, 0.6); this.hiss(6200, 1, 0.025, 0.3) }
        else if (k === 'launcher') { this.tone('sine', 190, 50, 0.25, 1); this.hiss(700, 0.6, 0.25, 0.7, 0, 'lowpass') }
        else { this.hiss(1500, 0.5, 0.16, 0.8, 0, 'lowpass'); this.tone('triangle', 210, 48, 0.13, 0.9); this.hiss(5200, 1, 0.035, 0.4) }
        break
      }
      case 'hit':
        this.tone('square', e.crit ? 1500 : 880, e.crit ? 1900 : 700, 0.05, 0.16)
        if (e.crit) this.tone('sine', 2300, 2900, 0.1, 0.2, 0.02)
        this.hiss(700, 1, 0.07, 0.45)
        if (e.kill) { this.tone('triangle', 520, 90, 0.28, 0.5, 0.03); this.tone('sine', 660, 990, 0.12, 0.22, 0.08) }
        break
      case 'enemyShot':
        if (!e.first) break
        if (!e.armed) { this.tone('square', 700, 300, 0.07, 0.2 * far); break }
        if (e.kind === 'longshot') { this.tone('sawtooth', 1100, 70, 0.4, 0.75 * far + 0.1); this.hiss(1800, 0.5, 0.45, 0.6 * far) }
        else if (e.kind === 'rusher') { this.hiss(900, 0.5, 0.2, 0.75 * far, 0, 'lowpass'); this.tone('triangle', 170, 50, 0.15, 0.7 * far) }
        else { this.tone('sawtooth', 420, 130, 0.12, 0.4 * far); this.hiss(1100, 1, 0.08, 0.35 * far) }
        break
      // Each kind of enemy says what it is about to do in its own voice.
      case 'windup':
        if (e.kind === 'longshot' && e.armed) { this.tone('sine', 520, 1900, 1.05, 0.22 * far + 0.06); for (const t of [1.05, 1.15, 1.25]) this.tone('square', 2100, 2100, 0.05, 0.14 * far + 0.05, t) }
        else if (e.kind === 'rusher') { this.tone('sawtooth', 240, 620, 0.3, 0.3 * far); this.tone('sawtooth', 250, 640, 0.3, 0.2 * far, 0.02) }
        else if (e.kind === 'doorman') { this.hiss(420, 6, 0.4, 0.6 * far); this.tone('square', 95, 150, 0.36, 0.24 * far) }
        else if (e.kind === 'clerk') [1, 1.2, 1].forEach((f, i) => this.tone('square', 1500 * f, 1500 * f, 0.05, 0.09 * far, i * 0.08))
        else if (e.kind === 'notary') [659, 880, 1109].forEach((f, i) => this.tone('sine', f, f, 0.5, 0.2 * far, i * 0.1))
        else if (e.kind === 'bailiff') { this.tone('sawtooth', 70, 48, 0.7, 0.6 * far); this.hiss(300, 4, 0.6, 0.6 * far) }
        else if (e.kind === 'skitter') [0, 0.05, 0.1, 0.15].forEach((t) => this.hiss(4200, 12, 0.03, 0.7 * far, t))
        else if (e.kind === 'burrower') { this.tone('sine', 34, 70, 0.95, 0.9 * far); this.hiss(180, 1, 0.95, 1.1 * far, 0, 'lowpass') }
        else this.tone('sine', 380, 900, 0.38, 0.28 * far)
        break
      case 'maul': if (e.size > 3) { this.tone('sine', 100, 25, 0.5, 1.2 * far); this.hiss(700, 0.4, 0.5, 1 * far, 0, 'lowpass'); if (e.kind === 'burrower') this.tone('sawtooth', 160, 60, 0.5, 0.5 * far) } else this.hiss(2400, 6, 0.08, 0.7 * far); break
      case 'omen': if (e.what === 'storm') { this.tone('sawtooth', 60, 240, 3, 0.35); this.tone('sine', 480, 960, 3, 0.12) } else if (e.what === 'phone') { for (let i = 0; i < 12; i++) this.tone('square', i % 2 ? 880 : 1100, i % 2 ? 880 : 1100, 0.05, 0.12, (i % 6) * 0.06 + (i > 5 ? 0.8 : 0)) } else if (e.what === 'edge') { this.tone('sawtooth', 220, 30, 2.4, 0.5); this.hiss(400, 0.4, 2.4, 0.7, 0, 'lowpass') } else if (e.what === 'alarm') [0, 0.3, 0.6, 0.9].forEach((t) => this.tone('square', 880, 660, 0.24, 0.25, t)); else [220, 208, 196, 185].forEach((f, i) => this.tone('triangle', f, f, 0.6, 0.3, i * 0.35)); break
      case 'zap': this.hiss(3800, 3, 0.18, 0.5 * far); this.tone('sawtooth', 110, 90, 0.2, 0.3 * far); break
      case 'bolt': if (e.mine) { this.tone('square', 1200, 320, 0.09, 0.2); this.hiss(2600, 1, 0.05, 0.2) } else this.tone('sawtooth', 700, 200, 0.14, 0.3 * (1 / (1 + distance * 0.006))); break
      case 'skyHit': this.tone('square', 900, 620, 0.06, 0.2); if (e.kill) { this.tone('sine', 120, 28, 0.6, 1); this.hiss(900, 0.4, 0.6, 0.8, 0, 'lowpass') } break
      case 'aimed': this.tone('square', 1500, 1500, 0.06, 0.12); this.tone('square', 1500, 1500, 0.06, 0.12, 0.12); break
      case 'hull': this.tone('triangle', 140, 50, 0.22, 0.9); this.hiss(500, 1, 0.16, 0.7); break
      case 'charged': this.tone('sine', 1320, 1330, 0.12, 0.3); this.tone('sine', 1980, 1990, 0.1, 0.16, 0.02); break
      case 'boom': this.tone('sine', 130, 26, 0.3 + e.size * 0.07, (0.5 + e.size * 0.2) * far); this.hiss(1000, 0.4, 0.2 + e.size * 0.08, 0.9 * far, 0, 'lowpass'); break
      case 'meteor': this.tone('sawtooth', 1500, 180, 0.7, 0.28 * far + 0.08); break
      case 'marked': this.tone('sine', 700, 690, 0.06, 0.14); break
      case 'cash': [1760, 2349].forEach((f, i) => this.tone('sine', f, f, 0.09, 0.09 * far + 0.03, i * 0.05)); break
      case 'drop': [523, 659, 784, 988, 1319].slice(0, 1 + e.rarity).forEach((f, i) => this.tone('triangle', f, f, 0.35, 0.22 * far + 0.06, i * 0.09)); if (e.rarity === 4) this.tone('sawtooth', 98, 196, 1.2, 0.3); break
      case 'took': this.hiss(1500, 4, 0.08, 0.5); this.tone('triangle', 330, 494, 0.14, 0.25, 0.06); break
      case 'mended': [0, 0.14, 0.28].forEach((t) => this.hiss(2600, 8, 0.05, 0.6, t)); this.tone('triangle', 294, 588, 0.3, 0.3, 0.4); break
      case 'blocked': this.tone('square', 1250, 900, 0.05, 0.12); this.hiss(3400, 7, 0.09, 0.35); break
      case 'grab': this.tone('sawtooth', 160, 900, 0.16, 0.35); this.hiss(1400, 3, 0.18, 0.6); this.tone('triangle', 130, 60, 0.2, 0.9, 0.05); this.tone('sine', 880, 1320, 0.12, 0.2, 0.18); break
      case 'grabMiss': this.tone('square', 180, 140, 0.09, 0.14); break
      case 'throw': this.hiss(700, 1.5, 0.2, 0.6); this.tone('sine', 300, 120, 0.18, 0.4); break
      case 'slam': this.tone('sine', 120, 28, 0.45, 1.2 * far + 0.2); this.hiss(900, 0.4, 0.4, 0.9 * far, 0, 'lowpass'); this.hiss(3000, 5, 0.2, 0.4 * far, 0.02); break
      case 'spent': this.tone('square', 500, 250, 0.12, 0.2); this.hiss(2000, 5, 0.06, 0.4, 0.08); break
      case 'swap': this.hiss(1700, 5, 0.05, 0.4); this.hiss(1200, 5, 0.05, 0.35, 0.1); break
      case 'down': this.tone('sawtooth', 300, 70, 0.6, 0.5); [0, 1, 2, 3, 4, 5].forEach((i) => this.tone('sine', 62, 40, 0.16, 0.8, i)); break
      case 'up': [330, 495, 660].forEach((f, i) => this.tone('triangle', f, f * 1.02, 0.25, 0.35, i * 0.06)); break
      case 'arrive': this.tone('sawtooth', 900, 90, 0.5, 0.25 * far); this.hiss(500, 0.6, 0.35, 0.5 * far, 0.4); break
      case 'wave': [196, 196, 294].forEach((f, i) => this.tone('sawtooth', f, f, 0.2, 0.22, i * 0.13)); break
      case 'settled': [392, 523, 659].forEach((f, i) => this.tone('triangle', f, f, 0.25, 0.28, i * 0.08)); break
      case 'over': [330, 262, 196].forEach((f, i) => this.tone('triangle', f, f * 0.98, 0.45, 0.3, i * 0.22)); break
      case 'style': if (e.styles.length) this.tone('sine', 990 + e.styles.length * 180, 1480 + e.styles.length * 180, 0.1, 0.14, 0.12); break
      case 'hurt': if (e.shield) { this.tone('sine', 700, 220, 0.16, 0.4); this.hiss(3200, 3, 0.1, 0.25) } else { this.tone('triangle', 150, 55, 0.2, 0.8); this.hiss(420, 1, 0.12, 0.6) } break
      case 'died': this.tone('sawtooth', 260, 40, 0.9, 0.45); break
      case 'spark': this.hiss(2600, 2, 0.05, 0.25 * far); break
      case 'reload': this.hiss(1900, 5, 0.05, 0.4); this.hiss(1300, 5, 0.06, 0.4, 0.42); break
      case 'reloaded': this.hiss(2400, 4, 0.06, 0.5); this.tone('square', 300, 220, 0.04, 0.12); break
      case 'moved':
        if (e.how === 'jump') this.hiss(600, 1, 0.09, 0.2)
        if (e.how === 'jump2') { this.hiss(1100, 1, 0.12, 0.35); this.tone('sine', 280, 520, 0.12, 0.2) }
        if (e.how === 'slide') this.hiss(520, 0.9, 0.5, 0.5)
        if (e.how === 'dash') { this.hiss(1500, 0.7, 0.2, 0.7); this.tone('sine', 420, 160, 0.15, 0.3) }
        if (e.how === 'hook') { this.tone('square', 700, 300, 0.05, 0.25); this.hiss(2600, 5, 0.1, 0.5, 0.05); this.tone('sawtooth', 120, 340, 0.4, 0.14, 0.06) }
        if (e.how === 'hookMiss') this.tone('square', 260, 180, 0.08, 0.14)
        break
      case 'land': this.tone('sine', 110, 45, 0.12, Math.min(0.7, e.speed / 16)); break
      case 'step': this.hiss(320, 1.2, 0.05, 0.16); break
      case 'line': { // everyone babbles in their own voice, a syllable at a time
        const v = VOICE[e.who]; if (!v) break
        const n = Math.min(14, Math.max(2, Math.round(e.text.length / 6)))
        for (let i = 0; i < n; i++) { const f = v.f * (1 + (((e.text.charCodeAt((i * 5) % e.text.length) * 7) % 11) - 5) * v.wide), t = i * v.gap; this.tone(v.type, f, f * v.bend, v.gap * 0.8, v.gain, t); if (v.air) this.hiss(f * 5, 3, v.gap * 0.5, v.air, t) }
        break
      }
      case 'memory': [392, 440, 494, 587, 494, 440].forEach((f, i) => this.tone('sine', f, f, 0.7, 0.16, i * 0.34)); break // four up, two down
      case 'used': this.hiss(1300, 5, 0.07, 0.5); this.tone('triangle', 260, 390, 0.12, 0.25, 0.05); break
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
