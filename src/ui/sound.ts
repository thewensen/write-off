import type { GameEvent } from '../sim/game'
import file from '../assets/sounds.mp3?inline'
import where from '../assets/sounds.json'

type Name = keyof typeof where
interface Play { gain?: number; /** Speed, and so pitch. */ rate?: number; /** Slide to this speed over `time`. */ to?: number; time?: number; /** Seconds from now. */ at?: number; /** Go round for this long instead of playing once. */ loop?: number; /** Let nothing above this through, in Hz. */ low?: number }
/** How each person's radio clicks: pitch and how many times. */
const RADIO: Partial<Record<string, [number, number]>> = { fp: [1.5, 2], od: [0.8, 1], dez: [1.2, 1], pell: [0.65, 1], gang: [0.7, 2], tape: [0.5, 1] }
/** Notes as speeds of the one bell recording. */
const note = (half: number) => 2 ** (half / 12)
/** The sample rate the recordings are unpacked at. Lower than the device's own, which saves a third of the memory. */
const RATE = 32000, VOICES = 26

/** Plays real recordings, all kept in one small file. tools/sounds/build.py makes it and tools/sounds/SOURCES.md says where they come from. */
export class Sound {
  volume = 0.7
  /** What the player holds, so shots sound right. */
  gun = 'pistol'
  private ctx: AudioContext | null = null
  private out!: GainNode
  private room!: GainNode
  private speech!: GainNode
  private all: AudioBuffer | null = null
  /** Where the first sound's clock starts in the unpacked file. */
  private zero = 0
  private engine: { s: AudioBufferSourceNode; g: GainNode; f: BiquadFilterNode } | null = null
  private last: Record<string, number> = {}
  private busy = 0
  // Set for each event, for every sound it makes.
  private far = 1
  private dull = 0
  private pan = 0

  start() {
    if (this.ctx) { void this.ctx.resume(); return }
    try {
      const c = (this.ctx = new AudioContext()), squash = c.createDynamicsCompressor()
      squash.threshold.value = -16; squash.ratio.value = 5; squash.attack.value = 0.002; squash.release.value = 0.14
      this.out = c.createGain(); this.out.gain.value = this.volume; this.room = c.createGain(); this.out.connect(this.room).connect(squash).connect(c.destination)
      this.speech = c.createGain(); this.speech.gain.value = this.volume; this.speech.connect(c.destination)
      void this.unpack(c)
    } catch { this.ctx = null }
  }
  private async unpack(c: AudioContext) {
    const bytes = () => Uint8Array.from(atob(file.slice(file.indexOf(',') + 1)), (x) => x.charCodeAt(0)).buffer
    try {
      const b = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(bytes()).catch(() => c.decodeAudioData(bytes()))
      this.zero = Math.max(0, b.getChannelData(0).findIndex((v) => Math.abs(v) > 0.3)) / b.sampleRate; this.all = b
      const s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter(), [from, long] = where.engine
      s.buffer = b; s.loop = true; s.loopStart = this.zero + from; s.loopEnd = s.loopStart + long; f.type = 'lowpass'; g.gain.value = 0
      s.connect(f).connect(g).connect(this.out); s.start(0, s.loopStart); this.engine = { s, g, f }
    } catch (e) { console.warn('No sound:', e) }
  }
  /** For voices: the machine itself and the way out, past everything else. */
  get desk() { return this.ctx ? { c: this.ctx, out: this.speech } : null }
  /** Everything else steps back a little while somebody talks. */
  duck(on: boolean) { if (this.ctx) this.room.gain.setTargetAtTime(on ? 0.6 : 1, this.ctx.currentTime, 0.12) }
  setVolume(v: number) { this.volume = v; if (this.ctx) this.out.gain.value = this.speech.gain.value = v }

  private play(name: Name, { gain = 1, rate = 1, to, time = 0.5, at = 0, loop = 0, low = 0 }: Play = {}) {
    const c = this.ctx!, b = this.all, level = gain * this.far
    if (!b || level < 0.012 || this.busy >= VOICES) return
    const t = c.currentTime + at, s = c.createBufferSource(), g = c.createGain(), [from, long] = where[name], start = this.zero + from
    s.buffer = b; s.playbackRate.setValueAtTime(rate, t); if (to) s.playbackRate.exponentialRampToValueAtTime(to, t + time)
    g.gain.setValueAtTime(level, t)
    let end: AudioNode = s
    const cut = Math.min(low || 20000, this.dull || 20000)
    if (cut < 14000) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cut; end = end.connect(f) }
    end = end.connect(g)
    if (this.pan) { const p = c.createStereoPanner(); p.pan.value = this.pan; end = end.connect(p) }
    end.connect(this.out); this.busy++; s.onended = () => { this.busy--; g.disconnect() }
    if (loop) { s.loop = true; s.loopStart = start; s.loopEnd = start + long; g.gain.setTargetAtTime(0, t + loop * 0.7, loop * 0.1); s.start(t, start); s.stop(t + loop) } else s.start(t, start, long)
  }
  /** One of several takes, never the same twice running, each a little different in pitch. */
  private any(takes: Name[], o: Play = {}) {
    const key = takes[0]; let i = Math.floor(Math.random() * takes.length)
    if (i === this.last[key]) i = (i + 1) % takes.length
    this.last[key] = i; this.play(takes[i], { ...o, rate: (o.rate ?? 1) * (0.96 + Math.random() * 0.08) })
  }
  private bells(halves: number[], gap: number, gain: number, at = 0) { halves.forEach((h, i) => this.play('bell', { rate: note(h), gain, at: at + i * gap })) }
  private boom(size: number, gain = 1) { this.any(size > 2.5 ? ['boom0'] : ['boom1'], { gain, rate: Math.max(0.65, 1.2 - size * 0.07) }) }

  /** distance in metres; side from -1, left, to 1, right. */
  react(e: GameEvent, distance: number, side = 0) {
    if (!this.ctx || !this.all) return
    this.far = 1 / (1 + distance * 0.04); this.dull = distance > 12 ? Math.max(900, 16000 / (1 + (distance - 12) * 0.06)) : 0; this.pan = distance > 2 ? side * 0.7 : 0
    switch (e.type) {
      case 'shot':
        if (!e.first) break
        this.far = 1; this.dull = this.pan = 0
        if (this.gun === 'shotgun') { this.any(['shotgun0', 'shotgun1'], { gain: 1.5 }); this.play('pump', { gain: 0.9, at: 0.3 }) }
        else if (this.gun === 'rail') this.any(['rail'])
        else if (this.gun === 'rifle') this.any(['rifle0', 'rifle1', 'rifle2'], { gain: 1.25 })
        else if (this.gun === 'launcher') this.any(['launcher'])
        else this.any(['pistol0', 'pistol1'], { gain: 1.6 })
        break
      case 'hit':
        this.far = Math.max(this.far, 0.6); this.dull = 0
        if (e.crit) this.any(['crit'], { gain: 0.75 }); else this.any(['flesh0', 'flesh1'], { gain: 0.7 })
        if (e.kill) this.any(['kill'], { gain: 0.9, at: 0.03 })
        break
      case 'blocked': this.any(['metal0'], { gain: 0.7 }); this.any(['ric'], { gain: 0.5 }); break
      case 'enemyShot':
        if (!e.first) break
        if (!e.armed) this.any(['zap'], { gain: 0.5 })
        else if (e.kind === 'longshot') { this.far = this.far * 0.9 + 0.1; this.any(['rail'], { gain: 0.9, rate: 1.1 }) }
        else if (e.kind === 'rusher') this.any(['shotgun0', 'shotgun1'], { gain: 0.8 })
        else this.any(['rifle0', 'rifle1', 'pistol0'], { gain: 0.6, rate: 1.05 })
        break
      // Each kind of enemy gives away what it is about to do.
      case 'windup':
        if (e.kind === 'longshot' && e.armed) { this.far = this.far * 0.8 + 0.2; this.play('charge', { gain: 0.9, rate: 0.9, to: 3, time: 1.05, loop: 1.1 }); for (const at of [1.05, 1.15, 1.25]) this.play('click', { gain: 0.9, at, rate: 1.4 }) }
        else if (e.kind === 'rusher') this.play('pump', { gain: 1.2, rate: 1.25 })
        else if (e.kind === 'doorman') { this.play('metal1', { gain: 0.8, rate: 0.75 }); this.play('servo', { gain: 0.7, rate: 0.8 }) }
        else if (e.kind === 'clerk') this.any(['keys'], { gain: 1 })
        else if (e.kind === 'notary') this.bells([12, 17, 21], 0.1, 0.35)
        else if (e.kind === 'bailiff') { this.play('growl', { rate: 0.75 }); this.play('metal1', { gain: 0.6, rate: 0.55, at: 0.1 }) }
        else if (e.kind === 'skitter') this.any(['chitter'], { gain: 1.1, rate: 1.4 })
        else if (e.kind === 'burrower') this.play('engine', { gain: 1.3, rate: 0.45, to: 0.9, time: 0.95, loop: 1.1, low: 500 })
        else this.any(['cock'], { gain: 1, rate: 1.15 })
        break
      case 'maul': if (e.size > 3) { this.any(['thud'], { gain: 1.2, rate: 0.85 }); this.boom(1, 0.5); if (e.kind === 'burrower') this.play('growl', { rate: 0.8 }) } else this.any(['flesh0', 'flesh1'], { gain: 0.8, rate: 1.2 }); break
      case 'omen':
        if (e.what === 'storm') this.play('engine', { gain: 1.2, rate: 0.5, to: 1.5, time: 3, loop: 4 })
        else if (e.what === 'phone') for (let i = 0; i < 16; i++) this.play('bell', { gain: 0.14, rate: i % 2 ? 3.6 : 3, at: (i % 8) * 0.06 + (i > 7 ? 1 : 0) }) // two bells and a hammer, as in an old telephone
        else if (e.what === 'edge') { this.play('engine', { gain: 1.4, rate: 1.3, to: 0.3, time: 2.4, loop: 2.8 }); this.play('growl', { gain: 0.6, rate: 0.5 }) }
        else if (e.what === 'alarm') for (let i = 0; i < 6; i++) this.play('bell', { gain: 0.4, rate: 1.7, at: i * 0.2 })
        else this.bells([-7, -8, -9, -10], 0.4, 0.5)
        break
      case 'zap': this.any(['zap'], { gain: 0.8 }); break
      case 'bolt': if (e.mine) { this.far = 1; this.dull = 0; this.any(['cannon'], { gain: 0.7 }) } else { this.far = 1 / (1 + distance * 0.006); this.any(['cannon'], { gain: 0.45, rate: 0.75 }) } break
      case 'skyHit': this.far = 1; this.any(['metal1'], { gain: 0.6 }); if (e.kill) this.any(['boom0'], { gain: 1 }); break
      case 'aimed': this.far = 1; this.play('click', { gain: 0.9 }); this.play('click', { gain: 0.9, at: 0.12, rate: 1.2 }); break
      case 'hull': this.any(['metal1'], { rate: 0.8 }); this.play('thud', { gain: 0.7 }); break
      case 'charged': this.play('slide', { gain: 0.6, rate: 1.2 }); this.play('bell', { gain: 0.25, rate: note(19) }); break
      case 'boom': this.boom(e.size, 1.1); break
      case 'meteor': this.far = this.far * 0.9 + 0.1; this.play('engine', { gain: 1, rate: 2.6, to: 0.8, time: 0.7, loop: 0.8 }); break
      case 'marked': this.play('click', { gain: 1.6 }); break
      case 'cash': this.any(['coins'], { gain: 1.1 }); break
      case 'drop': this.far = this.far * 0.8 + 0.2; this.play('metal0', { gain: 0.5, rate: 0.8 }); this.bells([0, 4, 7, 11, 16].slice(0, 1 + e.rarity), 0.09, 0.4); if (e.rarity === 4) this.play('bell', { gain: 0.6, rate: note(-12) }); break
      case 'took': this.play('pickup', { gain: 0.8 }); this.play('cock', { gain: 0.5, at: 0.12, rate: 1.2 }); break
      case 'mended': this.play('ratchet', { gain: 0.9 }); this.play('slide', { gain: 0.8, at: 0.55 }); break
      case 'grab': this.play('whoosh', { gain: 0.8, rate: 1.2 }); this.play('metal0', { gain: 0.8, at: 0.08 }); this.play('hook', { gain: 0.6, at: 0.1 }); break
      case 'grabMiss': this.any(['swish'], { gain: 0.6 }); break
      case 'throw': this.any(['whoosh'], { gain: 1 }); this.play('cloth', { gain: 0.5 }); break
      case 'slam': this.far = this.far * 0.85 + 0.15; this.play('thud', { gain: 1.2 }); this.any(['metal1'], { gain: 0.6 }); break
      case 'dry': this.any(['dry'], { gain: 0.8 }); break
      case 'spent': this.play('dry', { gain: 0.8 }); this.play('metal0', { gain: 0.5, rate: 1.3, at: 0.12 }); break
      case 'swap': this.any(['draw'], { gain: 0.9 }); break
      case 'down': this.play('thud', { rate: 0.8 }); for (let i = 0; i < 6; i++) { this.play('heart', { gain: 1.1, at: i }); this.play('heart', { gain: 0.8, at: i + 0.26, rate: 0.9 }) } break
      case 'up': this.play('cloth', { gain: 0.9 }); this.play('cock', { gain: 0.7, at: 0.1 }); this.bells([0, 7], 0.1, 0.35); break
      case 'arrive': this.play('engine', { gain: 1.1, rate: 1.8, to: 0.7, time: 0.6, loop: 0.8 }); this.play('thud', { gain: 1, at: 0.45 }); break
      case 'wave': this.bells([-12, -12, -5], 0.16, 0.6); break
      case 'settled': this.bells([0, 5, 9], 0.1, 0.45); break
      case 'over': this.bells([-3, -7, -12], 0.28, 0.55); break
      case 'style': if (e.styles.length) this.play('bell', { gain: 0.22, rate: note(10 + e.styles.length * 2), at: 0.1 }); break
      case 'hurt': if (e.shield) this.any(['shield'], { gain: 0.5 }); else { this.any(['flesh0', 'flesh1'], { gain: 1.1, rate: 0.8 }); this.play('thud', { gain: 0.5 }) } break
      case 'died': this.play('thud', { rate: 0.7 }); this.play('bell', { gain: 0.6, rate: note(-19), at: 0.2 }); break
      case 'respawn': this.play('rebuild', { gain: 0.9 }); break
      case 'spark': if (Math.random() < 0.5) this.any(['ric'], { gain: 0.35 }); else this.any(['metal0'], { gain: 0.25, rate: 1.4 }); break
      case 'reload': this.play('magOut', { gain: 0.9 }); this.play('magIn', { gain: 1, at: 0.42 }); break
      case 'reloaded': this.play('slide', { gain: 1.3 }); break
      case 'moved':
        if (e.how === 'jump') this.any(['cloth'], { gain: 0.6 })
        if (e.how === 'jump2') { this.any(['whoosh'], { gain: 0.8 }); this.play('engine', { gain: 0.5, rate: 1.4, to: 2.2, time: 0.2, loop: 0.3 }) }
        if (e.how === 'slide') this.play('engine', { gain: 0.45, rate: 2.4, to: 1.4, time: 0.5, loop: 0.55, low: 2500 })
        if (e.how === 'dash') this.any(['whoosh'], { gain: 1.2, rate: 0.85 })
        if (e.how === 'hook') this.play('hook', { gain: 1 })
        if (e.how === 'hookMiss') this.play('dry', { gain: 1.2, rate: 0.8 })
        break
      case 'land': this.any(['step0', 'step1'], { gain: Math.min(1.6, 0.5 + e.speed / 12), rate: 0.75 }); if (e.speed > 9) this.play('thud', { gain: Math.min(0.8, e.speed / 28) }); break
      case 'step': this.any(['step0', 'step1', 'step2', 'step3'], { gain: 1.1 }); break
      case 'line': { const r = RADIO[e.who]; if (r) for (let i = 0; i < r[1]; i++) this.play('radio', { gain: 0.6, rate: r[0], at: i * 0.09 }); break }
      case 'memory': this.bells([0, 2, 4, 7, 4, 2], 0.34, 0.4); break // four up, two down
      case 'used': this.any(['drawer'], { gain: 0.8 }); break
      case 'board': this.play('hatch', { gain: 0.9 }); break
      case 'exit': this.play('hatch', { gain: 0.9, rate: 1.15 }); break
      case 'takeoff': this.play('engine', { gain: 1, rate: 0.6, to: 1.6, time: 1.2, loop: 1.8 }); break
      case 'touchdown': this.play('thud', { gain: 1.1, rate: 0.8 }); this.play('hatch', { gain: 0.6, at: 0.15 }); break
      case 'bump': this.any(['metal1'], { rate: 0.7 }); break
      case 'noSpot': this.play('dry', { gain: 1.4, rate: 0.7 }); break
      case 'goal': this.bells([5, 9, 12], 0.1, 0.45); break
    }
  }
  /** level 0..1, or 0 when nobody is flying. */
  hum(level: number) {
    if (!this.ctx || !this.engine) return
    const t = this.ctx.currentTime
    this.engine.g.gain.setTargetAtTime(level > 0 ? 0.22 + level * 0.4 : 0, t, 0.15)
    this.engine.s.playbackRate.setTargetAtTime(0.7 + level * 0.7, t, 0.15)
    this.engine.f.frequency.setTargetAtTime(500 + level * 4500, t, 0.15)
  }
}
