import { lineId } from '../data/voices'
import seconds from '../data/voices.json'
import { voice } from '../render/rig'
import type { Line, Talk } from '../sim/talk'
import type { Sound } from './sound'

const LENGTH = seconds as Record<string, number>
/** What each person is heard through: nothing below the first number or above the second, in Hz. */
const THROUGH: Record<string, [number, number]> = { fp: [180, 7000], pell: [300, 3800], tape: [350, 3000] }, RADIO: [number, number] = [260, 4600]
/** How many unpacked lines to keep, and how late a line may still start. */
const KEEP = 10, LATE = 2.5

/** Plays the recording of whatever line is on screen. Each is a small file of its own beside the page, fetched only when it is about to be said. */
export class Voices {
  private files = new Map<string, Promise<AudioBuffer | null>>()
  private now: Line | null = null
  private clip: AudioBuffer | null = null
  private live: { s: AudioBufferSourceNode; g: GainNode; began: number } | null = null
  /** Where in the line to go on after a pause. */
  private at = 0
  private failed = 0
  private gain = 1
  private ear: AnalyserNode | null = null
  private wave = new Float32Array(512)

  constructor(private sound: Sound, private talk: Talk) { talk.lasts = (l) => (this.on ? LENGTH[lineId(l.who, l.text)] ?? 0 : 0) }
  private get on() { return this.gain > 0 && this.failed < 4 }
  setVolume(v: number) { this.gain = v * 1.5; if (this.live) this.live.g.gain.value = this.gain; if (!v) this.stop() }

  private get(l: Line) {
    const id = lineId(l.who, l.text), c = this.sound.desk?.c
    if (!c || !this.on || !(id in LENGTH)) return null
    let f = this.files.get(id)
    if (!f) {
      f = fetch(`voices/${id}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status))))).then((b) => c.decodeAudioData(b)).then((b) => { this.failed = 0; return b }, () => { this.failed++; this.files.delete(id); return null })
      this.files.set(id, f); if (this.files.size > KEEP) this.files.delete(this.files.keys().next().value!)
    }
    return f
  }
  private stop() {
    const { live } = this; this.live = null; voice.level = -1; this.sound.duck(false)
    if (live) { const t = this.sound.desk!.c.currentTime; live.s.onended = null; live.g.gain.setTargetAtTime(0, t, 0.02); live.s.stop(t + 0.1) }
  }
  private start(l: Line, near: boolean) {
    const { c, out } = this.sound.desk!, s = c.createBufferSource(), g = c.createGain(), t = c.currentTime + (this.at ? 0 : 0.12), ear = (this.ear ??= new AnalyserNode(c, { fftSize: 512 }))
    s.buffer = this.clip; g.gain.value = this.gain; let end: AudioNode = s; s.connect(ear)
    const band = near ? null : THROUGH[l.who] ?? RADIO
    if (band) for (const [i, type] of (['highpass', 'lowpass'] as const).entries()) { const f = c.createBiquadFilter(); f.type = type; f.frequency.value = band[i]; end = end.connect(f) }
    end.connect(g).connect(out); s.start(t, this.at); this.live = { s, g, began: t - this.at }; this.sound.duck(true)
    s.onended = () => { g.disconnect(); s.disconnect(); if (this.live?.s === s) { this.live = null; this.clip = null; voice.level = -1; this.sound.duck(false) } }
    this.talk.long = Math.max(this.talk.long, this.talk.t + this.clip!.duration - this.at + 0.4)
  }

  /** Every frame. `near` says whether somebody is close enough to be heard without a radio. */
  update(playing: boolean, near: (who: string) => boolean) {
    const c = this.sound.desk?.c, l = this.talk.now
    if (!c) return
    if (l !== this.now) {
      this.stop(); this.now = l; this.clip = null; this.at = 0
      if (l) void this.get(l)?.then((b) => { if (b && this.now === l && this.talk.t < LATE) this.clip = b })
      for (const n of this.talk.coming) void this.get(n)
    }
    if (!playing) { if (this.live) { this.at = Math.max(0.001, c.currentTime - this.live.began); this.stop() } return }
    if (l && this.clip && !this.live && this.on) this.start(l, near(l.who))
    if (this.live) {
      this.ear!.getFloatTimeDomainData(this.wave); let sum = 0; for (const v of this.wave) sum += v * v
      voice.level = Math.min(1, Math.sqrt(sum / this.wave.length) * 3.5)
    }
  }
}
