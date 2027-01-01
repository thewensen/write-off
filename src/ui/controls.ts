import { noInput, type Input } from '../sim/input'
import { Keys } from './keys'
import { Touch } from './touch'

/** Keyboard and mouse. If the page is not allowed to capture the mouse, looking still works: move it, and hold it near an edge to keep turning. */
export class Controls {
  playing = false
  touching = false
  readonly touch: Touch
  locked = false
  /** 'yes' captured, 'no' refused and using the fallback, '' not tried yet. */
  capture: '' | 'yes' | 'no' = ''
  sensitivity = 1
  yaw = 0; pitch = 0
  onPause: () => void = () => {}
  onBag: () => void = () => {}
  /** Which key does what. */
  map = new Keys()
  private keys = new Set<string>()
  private pressed = new Set<string>()
  private fire = false
  /** Held with the right button, or switched on with a key or a tap. */
  private aiming = false
  aimed = false
  private wheel = 0
  private at = { x: 0.5, y: 0.5 }

  constructor(private el: HTMLElement, layer: HTMLElement) {
    this.touch = new Touch(layer, () => this.pause())
    this.touch.onAim = () => { this.aimed = !this.aimed }
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.playing) this.pause() })
    addEventListener('keydown', (e) => {
      if (!this.playing || e.metaKey || (e.target as HTMLElement).tagName === 'INPUT') return
      if (e.code === 'Escape') { if (!this.locked) this.pause(); return }
      const code = this.map.action(e.code)
      if (code === 'Tab') { e.preventDefault(); this.onBag(); return }
      if (!e.repeat) this.pressed.add(code)
      this.keys.add(code)
      if (!/^F\d+$/.test(e.code)) e.preventDefault()
    })
    addEventListener('keyup', (e) => this.keys.delete(this.map.action(e.code)))
    addEventListener('blur', () => { if (!this.touching) this.clear() })
    addEventListener('mousemove', (e) => {
      if (!this.playing || this.touching) return
      this.at = { x: e.clientX / innerWidth, y: e.clientY / innerHeight }
      // Some browsers report one absurd jump just after capture.
      if (Math.abs(e.movementX) > 500 || Math.abs(e.movementY) > 500) return
      const k = 0.0021 * this.sensitivity
      this.yaw -= e.movementX * k; this.pitch -= e.movementY * k
    })
    addEventListener('wheel', (e) => { if (this.playing && !this.touching && Math.abs(e.deltaY) > 2) this.wheel = -1 }, { passive: true })
    addEventListener('mousedown', (e) => { if (this.playing && !this.touching && e.button === 2) { this.aiming = true; this.aimed = false }
      if (this.playing && !this.touching && e.button === 1) { e.preventDefault(); this.pressed.add('KeyF') }
      if (this.playing && !this.touching && e.button === 0) { this.fire = true; if (!this.locked && this.capture !== 'no') this.lock() } })
    addEventListener('mouseup', (e) => { if (e.button === 0) this.fire = false; if (e.button === 2) this.aiming = false })
    addEventListener('contextmenu', (e) => { if (this.playing) e.preventDefault() })
    document.addEventListener('pointerlockchange', () => {
      const was = this.locked
      this.locked = document.pointerLockElement === this.el
      if (this.locked) this.capture = 'yes'
      else if (was && this.playing) this.pause()
    })
    document.addEventListener('pointerlockerror', () => this.refused())
  }

  private refused() { if (this.capture !== 'yes') this.capture = 'no' }
  private lock() {
    try {
      if (!this.el.requestPointerLock) return this.refused()
      const r = this.el.requestPointerLock() as unknown as Promise<void> | undefined
      r?.catch?.((e: Error) => { if (e?.name !== 'SecurityError' && this.capture === 'yes') return; this.refused() })
    } catch { this.refused() }
  }
  /** Call from a click. */
  play() { this.clear(); this.playing = true; if (!this.touching) this.lock() }
  pause() { this.playing = false; this.clear(); if (document.pointerLockElement) document.exitPointerLock(); this.onPause() }
  private clear() { this.keys.clear(); this.pressed.clear(); this.fire = this.aiming = this.aimed = false; this.yaw = this.pitch = 0; this.touch.clear() }

  /** Mouse travel since the last call, in radians. */
  takeLook(dt: number) {
    if (this.playing && !this.locked && this.capture === 'no') {
      const push = (t: number) => (t < 0.12 ? (t - 0.12) / 0.12 : t > 0.88 ? (t - 0.88) / 0.12 : 0)
      this.yaw -= push(this.at.x) * 2.4 * dt; this.pitch -= push(this.at.y) * 1.5 * dt
    }
    const k = this.keys, t = 2 * dt
    if (k.has('ArrowLeft')) this.yaw += t; if (k.has('ArrowRight')) this.yaw -= t
    if (k.has('ArrowUp')) this.pitch += t * 0.7; if (k.has('ArrowDown')) this.pitch -= t * 0.7
    if (this.touching) { const s = this.sensitivity, h = this.touch; this.yaw += h.yaw * s; this.pitch += h.pitch * s; h.yaw = h.pitch = 0 }
    const out = { yaw: this.yaw, pitch: this.pitch }
    this.yaw = this.pitch = 0
    return out
  }
  /** Held keys. Presses are handed out once. */
  take(): Input {
    if (!this.playing) return noInput()
    const k = this.keys, p = this.pressed, d = (a: string, b: string) => (k.has(a) ? 1 : 0) - (k.has(b) ? 1 : 0)
    if (p.has('KeyV')) this.aimed = !this.aimed
    const i: Input = {
      x: d('KeyD', 'KeyA'), z: d('KeyW', 'KeyS'), sprint: k.has('ShiftLeft') || k.has('ShiftRight'), fire: this.fire, aim: false,
      up: k.has('Space'), down: k.has('KeyC'), brake: k.has('KeyS'),
      jump: p.has('Space'), reload: p.has('KeyR'), interact: p.has('KeyE'),
      dash: p.has('KeyC'), grab: p.has('KeyQ'), hook: p.has('KeyF'), swap: p.has('Digit1') ? 1 : p.has('Digit2') ? 2 : p.has('Digit3') ? 3 : this.wheel,
    }
    this.wheel = 0
    p.clear()
    if (this.touching) this.touch.fill(i)
    if (i.swap) this.aimed = false
    i.aim = this.aiming || this.aimed
    return i
  }
}
