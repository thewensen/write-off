import type { Input } from '../sim/input'

type Button = 'fire' | 'jump' | 'reload' | 'use'
export type TouchMode = { aboard: boolean; use: string }
const STICK = 52

/**
 * Thumbs. Left side: a stick that appears where you touch. Right side: drag to look.
 * Dragging from the fire button looks too, so you can shoot and turn with one thumb.
 */
export class Touch {
  yaw = 0; pitch = 0
  private x = 0; private z = 0
  private held = new Set<Button>()
  private pressed = new Set<Button>()
  private fingers = new Map<number, { role: 'stick' | 'look'; button?: Button; x: number; y: number }>()
  private aboard = false
  private last = ''

  constructor(private root: HTMLElement, onPause: () => void) {
    // Touch events, not pointer events: they are the oldest and steadiest road on iOS.
    // Cancelling them also stops page scroll, zoom, the text loupe and made-up mouse events.
    const each = (type: string, fn: (t: globalThis.Touch) => void) => root.addEventListener(type, (e) => {
      if (e.cancelable) e.preventDefault()
      for (const t of Array.from((e as TouchEvent).changedTouches)) fn(t)
    }, { passive: false })
    root.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false })
    each('touchstart', (t) => {
      const b = (t.target as HTMLElement).closest<HTMLElement>('[data-b]')
      if (b?.dataset.b === 'pause') { onPause(); return }
      const button = b?.dataset.b as Button | undefined
      if (button) { b!.classList.add('on'); this.held.add(button); this.pressed.add(button) }
      const stick = !button && t.clientX < innerWidth * 0.45 && ![...this.fingers.values()].some((f) => f.role === 'stick')
      this.fingers.set(t.identifier, { role: stick ? 'stick' : 'look', button, x: t.clientX, y: t.clientY })
      if (stick) this.knob(t.clientX, t.clientY, 0, 0)
    })
    each('touchmove', (t) => {
      const f = this.fingers.get(t.identifier)
      if (!f) return
      if (f.role === 'stick') {
        let dx = t.clientX - f.x, dy = t.clientY - f.y
        const len = Math.hypot(dx, dy)
        if (len > STICK) { dx *= STICK / len; dy *= STICK / len }
        this.x = dx / STICK; this.z = -dy / STICK
        this.knob(f.x, f.y, dx, dy)
      } else { this.yaw -= (t.clientX - f.x) * 0.0062; this.pitch -= (t.clientY - f.y) * 0.005; f.x = t.clientX; f.y = t.clientY }
    })
    const up = (t: globalThis.Touch) => {
      const f = this.fingers.get(t.identifier)
      if (!f) return
      this.fingers.delete(t.identifier)
      if (f.role === 'stick') { this.x = this.z = 0; this.rest() }
      if (f.button) { this.held.delete(f.button); root.querySelector(`[data-b=${f.button}]`)!.classList.remove('on') }
    }
    each('touchend', up); each('touchcancel', up)
  }

  private knob(x: number, y: number, dx: number, dy: number) {
    const s = this.root.querySelector<HTMLElement>('#stick')!
    s.style.left = `${x}px`; s.style.top = `${y}px`; s.style.bottom = 'auto'
    ;(s.firstElementChild as HTMLElement).style.transform = `translate(${dx}px,${dy}px)`
  }
  private rest() { const s = this.root.querySelector<HTMLElement>('#stick')!; s.removeAttribute('style'); (s.firstElementChild as HTMLElement).removeAttribute('style') }

  clear() {
    this.fingers.clear(); this.held.clear(); this.pressed.clear(); this.x = this.z = this.yaw = this.pitch = 0; this.rest()
    for (const b of this.root.querySelectorAll('.on')) b.classList.remove('on')
  }

  /** Label the buttons for what they do right now. */
  show(m: TouchMode) {
    this.aboard = m.aboard
    const key = `${m.aboard}|${m.use}`
    if (key === this.last) return
    this.last = key
    const set = (b: Button, s: string) => { const el = this.root.querySelector<HTMLElement>(`[data-b=${b}]`)!; el.textContent = s; el.hidden = !s }
    set('fire', m.aboard ? 'Boost' : 'Fire'); set('jump', m.aboard ? 'Down' : 'Jump'); set('reload', m.aboard ? 'Up' : 'Reload'); set('use', m.use)
  }

  fill(i: Input) {
    const h = this.held, p = this.pressed, dead = (v: number) => (Math.abs(v) < 0.12 ? 0 : v)
    i.x = dead(this.x); i.z = dead(this.z)
    if (this.aboard) {
      i.z = i.z > 0.3 ? 1 : i.z < -0.3 ? -1 : 0; i.brake = i.z < 0
      i.sprint = h.has('fire'); i.up = h.has('reload'); i.down = h.has('jump')
      if (i.sprint) i.z = 1
    } else {
      i.sprint = this.z > 0.86; i.fire = h.has('fire') || p.has('fire'); i.jump = p.has('jump'); i.reload = p.has('reload')
    }
    i.interact = p.has('use')
    p.clear()
  }
}
