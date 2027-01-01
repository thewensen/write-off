import type { Input } from '../sim/input'
import { icon } from './icons'

type Button = 'fire' | 'aim' | 'jump' | 'reload' | 'use' | 'dash' | 'grab' | 'hook' | 'swap'
/** What each button does right now. An empty word hides it. */
export type TouchMode = { aboard: boolean; /** Somebody to shoot at up here. */ war?: boolean; /** The gun fires by itself, so it needs no button. */ auto?: boolean; use: string; /** Steal, Throw or Drop, when there is something to do it to. */ grab: string; /** Something worth hooking is in front of you. */ hook: string; aim: boolean; /** More than one gun in hand. */ guns: boolean }
/** Where a button sits. Several share a place, one at a time, so the thumb always goes to the same spot. */
type Slot = 'jump' | 'aim' | 'act' | 'use' | 'fire'
/** How far the player moved a place from where it usually is, and how large they made it. */
type Spot = { x: number; y: number; s: number }
type Spots = Partial<Record<'side' | 'up', Partial<Record<Slot, Spot>>>>
/** The picture for each word a button can show. */
const PICTURE: Record<string, string> = { Fire: 'fire', Aim: 'aim', Boost: 'boost', Down: 'down', Jump: 'jump', Up: 'jump', Steal: 'steal', Throw: 'throw', Drop: 'drop', Hook: 'hook', 'Let go': 'hook' }
const STICK = 52
/** A finger that moved less than this tapped. One that stays put this long (ms) meant it too. */
const TAP = 12, REST = 110
/** A flick of the stick: this far (px), this fast (ms), straight on. Or a touch that is over this soon. */
const FLICK = { far: 44, in: 90, tap: 220, rest: 350 }
/** How long (ms) a button stays after its reason is gone, so it never vanishes under a thumb. */
const LINGER = 350

type Finger = { role: 'stick' | 'look'; button?: Button; x: number; y: number; /** Where and when it came down. */ x0: number; y0: number; at: number; /** A tap not yet counted: a drag cancels it. */ wait?: boolean }

/**
 * Thumbs. Left side: a stick that appears where you touch; flick it to slide or dash. Right side: drag to look.
 * A drag across a button only looks. The shot count reloads and the gun picture changes guns.
 */
export class Touch {
  yaw = 0; pitch = 0
  onBag: () => void = () => {}
  /** One tap aims, the next one stops: the thumb is needed for looking. */
  onAim: () => void = () => {}
  /** The player's own places for the buttons, lying down and standing up. */
  spots: Spots = {}
  /** Moving the buttons about instead of playing. */
  private arranging = false; private picked: Slot = 'jump'
  private x = 0; private z = 0
  private held = new Set<Button>()
  private pressed = new Set<Button>()
  private fingers = new Map<number, Finger>()
  private trail: { t: number; x: number; y: number; sx: number; sz: number }[] = []
  private flick: { x: number; z: number } | null = null; private flicked = -1e9
  private aboard = false; private war = false
  private last = ''
  private act: { b: 'grab' | 'hook'; word: string; t: number } | null = null

  constructor(private root: HTMLElement, onPause: () => void) {
    // Touch events, not pointer events: they are the oldest and steadiest road on iOS.
    // Cancelling them also stops page scroll, zoom, the text loupe and made-up mouse events.
    const each = (type: string, fn: (t: globalThis.Touch) => void) => root.addEventListener(type, (e) => {
      if (e.cancelable) e.preventDefault()
      for (const t of Array.from((e as TouchEvent).changedTouches)) fn(t)
    }, { passive: false })
    root.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false })
    each('touchstart', (t) => {
      const b = (t.target as HTMLElement).closest<HTMLElement>('[data-b]'), now = performance.now(), at = { x: t.clientX, y: t.clientY, x0: t.clientX, y0: t.clientY, at: now }
      if (this.arranging) { if (b?.dataset.slot) { this.pick(b.dataset.slot as Slot); this.fingers.set(t.identifier, { role: 'look', button: b.dataset.b as Button, ...at }) } return }
      if (b?.dataset.b === 'pause') { onPause(); return }
      if (b?.dataset.b === 'bag') { this.onBag(); return }
      const button = b?.dataset.b as Button | undefined, hold = button === 'fire' || (this.aboard && button !== 'use')
      if (button) { b!.classList.add('on'); if (hold) { this.held.add(button); this.pressed.add(button) } }
      const stick = !button && t.clientX < innerWidth * 0.45 && ![...this.fingers.values()].some((f) => f.role === 'stick')
      this.fingers.set(t.identifier, { role: stick ? 'stick' : 'look', button, wait: !!button && !hold, ...at })
      if (stick) { this.trail = []; this.knob(t.clientX, t.clientY, 0, 0) }
    })
    each('touchmove', (t) => {
      const f = this.fingers.get(t.identifier)
      if (!f) return
      if (this.arranging) { const s = this.spot(this.picked); s.x += t.clientX - f.x; s.y += t.clientY - f.y; f.x = t.clientX; f.y = t.clientY; this.place(); return }
      if (f.role === 'stick') this.push(f, t.clientX, t.clientY)
      else {
        if (f.wait && Math.hypot(t.clientX - f.x0, t.clientY - f.y0) > TAP) { f.wait = false; this.dim(f.button!) }
        this.yaw -= (t.clientX - f.x) * 0.0062; this.pitch -= (t.clientY - f.y) * 0.005; f.x = t.clientX; f.y = t.clientY
      }
    })
    const up = (t: globalThis.Touch, off = false) => {
      const f = this.fingers.get(t.identifier)
      if (!f) return
      this.fingers.delete(t.identifier)
      if (this.arranging) { this.tuck(); return }
      if (f.role === 'stick') {
        const dx = t.clientX - f.x0, dy = t.clientY - f.y0, far = Math.hypot(dx, dy)
        if (!off && performance.now() - f.at < FLICK.tap && far > FLICK.far) this.throwStick(dx / far, -dy / far)
        this.x = this.z = 0; this.rest()
      }
      if (f.wait && !off) this.press(f)
      if (f.button) { this.held.delete(f.button); this.dim(f.button) }
    }
    each('touchend', (t) => up(t)); each('touchcancel', (t) => up(t, true))
    addEventListener('resize', () => this.place())
  }

  /** The stick follows the thumb. A quick push further out, while already running, is a flick. */
  private push(f: Finger, x: number, y: number) {
    const now = performance.now()
    // A resting finger sends nothing, so the last place before the window counts as where it was.
    while (this.trail[1] && now - this.trail[1].t >= FLICK.in) this.trail.shift()
    const was = this.trail[0]
    if (was && now - this.flicked > FLICK.rest && Math.hypot(was.sx, was.sz) > 0.8) {
      const dx = x - was.x, dy = y - was.y, far = Math.hypot(dx, dy)
      if (far > FLICK.far && (dx * was.sx - dy * was.sz) / (far * Math.hypot(was.sx, was.sz)) > 0.7) {
        this.throwStick(dx / far, -dy / far)
        // Start again from here, or the next flick would begin halfway across the screen.
        f.x = x - (dx / far) * STICK; f.y = y - (dy / far) * STICK; this.trail = []
      }
    }
    let dx = x - f.x, dy = y - f.y
    const len = Math.hypot(dx, dy)
    if (len > STICK) { dx *= STICK / len; dy *= STICK / len }
    this.x = dx / STICK; this.z = -dy / STICK
    this.trail.push({ t: now, x, y, sx: this.x, sz: this.z })
    this.knob(f.x, f.y, dx, dy)
  }
  private throwStick(x: number, z: number) { if (this.aboard) return; this.flick = { x, z }; this.flicked = performance.now() }

  private press(f: Finger) { f.wait = false; this.pressed.add(f.button!); if (f.button === 'aim') this.onAim() }
  private el(b: string) { return this.root.querySelector<HTMLElement>(`[data-b=${b}]`)! }
  private dim(b: Button) { this.el(b).classList.remove('on') }

  private knob(x: number, y: number, dx: number, dy: number) {
    const s = this.root.querySelector<HTMLElement>('#stick')!
    s.style.left = `${x}px`; s.style.top = `${y}px`; s.style.bottom = 'auto'
    ;(s.firstElementChild as HTMLElement).style.transform = `translate(${dx}px,${dy}px)`
  }
  private rest() { const s = this.root.querySelector<HTMLElement>('#stick')!; s.removeAttribute('style'); (s.firstElementChild as HTMLElement).removeAttribute('style') }

  clear() {
    this.fingers.clear(); this.held.clear(); this.pressed.clear(); this.flick = null; this.x = this.z = this.yaw = this.pitch = 0; this.rest()
    for (const b of this.root.querySelectorAll('.on')) b.classList.remove('on')
  }

  /** Label the buttons for what they do right now. */
  show(m: TouchMode) {
    if (this.arranging) return
    this.aboard = m.aboard; this.war = !!m.war
    const fly = m.aboard, now = performance.now()
    // One place for Steal, Throw, Drop and Hook. What you can take comes first.
    if (fly) this.act = null
    else if (m.grab) this.act = { b: 'grab', word: m.grab, t: now }
    else if (m.hook && !(this.act?.b === 'grab' && now - this.act.t < LINGER)) this.act = { b: 'hook', word: m.hook, t: now }
    else if (this.act && now - this.act.t > LINGER) this.act = null
    const a = this.act
    this.label({
      fire: fly && !m.war ? 'Boost' : m.auto ? '' : 'Fire', jump: fly ? 'Down' : 'Jump', dash: fly ? 'Up' : '', aim: fly ? '' : 'Aim',
      grab: a?.b === 'grab' ? a.word : '', hook: fly ? (m.war ? 'Boost' : '') : a?.b === 'hook' ? a.word : '', use: m.use,
    }, fly, m.aim)
    this.el('reload').hidden = fly; this.el('swap').hidden = fly || !m.guns
  }

  private label(text: Partial<Record<Button, string>>, fly: boolean, aiming: boolean) {
    const key = Object.values(text).join('|') + fly + aiming
    if (key === this.last) return
    this.last = key
    for (const [b, s] of Object.entries(text)) {
      const el = this.el(b), word = document.createElement('span'); word.textContent = s
      el.innerHTML = PICTURE[s] ? icon(PICTURE[s]) : ''; el.append(word); el.hidden = s === ''
      el.dataset.slot = s === 'Boost' ? 'jump' : b === 'use' ? 'use' : b === 'fire' ? 'fire' : fly ? (b === 'dash' ? 'act' : 'aim') : b === 'grab' || b === 'hook' ? 'act' : b
      el.classList.toggle('boost', s === 'Boost'); el.classList.toggle('ready', !fly && (b === 'grab' || b === 'hook' || (b === 'aim' && aiming)))
    }
    this.root.classList.toggle('armed', text.fire === 'Fire')
    this.place()
  }

  /** Put every button where the player wants it. */
  private place() {
    const all = this.spots[innerWidth > innerHeight ? 'side' : 'up'] ?? {}
    for (const el of this.root.querySelectorAll<HTMLElement>('[data-slot]')) { const s = all[el.dataset.slot as Slot]; el.style.translate = s ? `${s.x}px ${s.y}px` : ''; el.style.scale = s ? String(s.s) : '' }
  }
  private spot(slot: Slot) { const way = (this.spots[innerWidth > innerHeight ? 'side' : 'up'] ??= {}); return (way[slot] ??= { x: 0, y: 0, s: 1 }) }
  private pick(slot: Slot) { this.picked = slot; for (const el of this.root.querySelectorAll<HTMLElement>('[data-slot]')) el.classList.toggle('picked', el.dataset.slot === slot) }
  /** Nothing may end up off the screen. */
  private tuck() {
    for (const el of this.root.querySelectorAll<HTMLElement>('[data-slot]:not([hidden])')) {
      const r = el.getBoundingClientRect(), x = Math.max(4 - r.left, 0) + Math.min(innerWidth - 4 - r.right, 0), y = Math.max(4 - r.top, 0) + Math.min(innerHeight - 4 - r.bottom, 0)
      if (x || y) { const s = this.spot(el.dataset.slot as Slot); s.x += x; s.y += y }
    }
    this.place()
  }

  /** Start or stop moving the buttons about. */
  arrange(on: boolean, auto = true) {
    this.clear(); this.arranging = on; this.last = ''
    if (!on) { for (const el of this.root.querySelectorAll('.picked')) el.classList.remove('picked'); return }
    this.label({ fire: auto ? '' : 'Fire', jump: 'Jump', dash: '', aim: 'Aim', grab: 'Steal', hook: '', use: 'Board' }, false, false)
    this.pick('jump')
  }
  resize(by: number) { const s = this.spot(this.picked); s.s = Math.min(1.6, Math.max(0.7, Math.round((s.s + by) * 10) / 10)); this.place(); this.tuck() }
  /** Everything back to its usual place, this way up. */
  usual() { delete this.spots[innerWidth > innerHeight ? 'side' : 'up']; this.place() }

  fill(i: Input) {
    const h = this.held, p = this.pressed, dead = (v: number) => (Math.abs(v) < 0.12 ? 0 : v), now = performance.now()
    for (const f of this.fingers.values()) if (f.wait && now - f.at > REST) this.press(f)
    i.x = dead(this.x); i.z = dead(this.z)
    if (this.aboard) {
      i.z = i.z > 0.3 ? 1 : i.z < -0.3 ? -1 : 0; i.brake = i.z < 0
      i.sprint = h.has(this.war ? 'hook' : 'fire'); i.fire = this.war && h.has('fire'); i.up = h.has('dash'); i.down = h.has('jump')
      if (i.sprint) i.z = 1
    } else {
      i.sprint = this.z > 0.86; i.fire = h.has('fire') || p.has('fire'); i.jump = p.has('jump'); i.reload = p.has('reload')
      i.grab = p.has('grab'); i.hook = p.has('hook'); i.swap = p.has('swap') ? -1 : 0
      if (this.flick) { i.dash = true; i.x = this.flick.x; i.z = this.flick.z }
    }
    this.flick = null
    i.interact = p.has('use')
    p.clear()
  }
}
