import type { Input } from '../sim/input'
import { icon } from './icons'

type Button = 'fire' | 'aim' | 'jump' | 'reload' | 'use' | 'dash' | 'grab' | 'hook' | 'swap'
/** What each button says and does right now. A number is seconds until it is ready. */
export type TouchMode = { aboard: boolean; /** Somebody to shoot at up here. */ war?: boolean; /** The gun fires by itself, so its button makes room for the looking thumb. */ auto?: boolean; carry?: boolean; use: string; dash: string; grab: string | number; hook: string | number; target: boolean; aim: boolean }
/** The picture for each word a button can show. */
const PICTURE: Record<string, string> = { Fire: 'fire', Aim: 'aim', Boost: 'boost', Down: 'down', Jump: 'jump', Up: 'jump', Slide: 'slide', Dash: 'dash', Reload: 'reload', Gun: 'swap', Steal: 'steal', Throw: 'throw', Drop: 'drop', Hook: 'hook' }
const STICK = 52

/**
 * Thumbs. Left side: a stick that appears where you touch. Right side: drag to look.
 * Dragging from any button looks too. With auto shoot on, the fire button is gone and the whole lower right is for looking.
 */
export class Touch {
  yaw = 0; pitch = 0
  onBag: () => void = () => {}
  /** One tap aims, the next one stops: the thumb is needed for looking. */
  onAim: () => void = () => {}
  private x = 0; private z = 0
  private held = new Set<Button>()
  private pressed = new Set<Button>()
  private fingers = new Map<number, { role: 'stick' | 'look'; button?: Button; x: number; y: number }>()
  private aboard = false; private war = false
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
      if (b?.dataset.b === 'bag') { this.onBag(); return }
      const button = b?.dataset.b as Button | undefined
      if (button === 'aim') this.onAim()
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
    this.aboard = m.aboard; this.war = !!m.war
    const fly = m.aboard, text: Record<Button, string | number> = { fire: fly && !m.war ? 'Boost' : m.auto ? '' : 'Fire', aim: fly ? '' : 'Aim', jump: fly ? 'Down' : 'Jump', dash: fly ? 'Up' : m.dash, reload: fly ? '' : 'Reload', swap: fly ? '' : 'Gun', grab: fly ? '' : m.grab, hook: fly ? (m.war ? 'Boost' : '') : m.carry ? '' : m.hook, use: m.use }
    const key = Object.values(text).join('|') + m.target + m.aim
    if (key === this.last) return
    this.last = key
    for (const [b, s] of Object.entries(text)) {
      const el = this.root.querySelector<HTMLElement>(`[data-b=${b}]`)!
      const word = document.createElement('span'); word.textContent = String(s); el.innerHTML = PICTURE[s] ? icon(PICTURE[s]) : ''; el.append(word); el.hidden = s === ''; el.classList.toggle('boost', s === 'Boost'); el.classList.toggle('wait', typeof s === 'number'); el.classList.toggle('ready', (b === 'grab' && m.target) || (b === 'aim' && m.aim))
    }
  }

  fill(i: Input) {
    const h = this.held, p = this.pressed, dead = (v: number) => (Math.abs(v) < 0.12 ? 0 : v)
    i.x = dead(this.x); i.z = dead(this.z)
    if (this.aboard) {
      i.z = i.z > 0.3 ? 1 : i.z < -0.3 ? -1 : 0; i.brake = i.z < 0
      i.sprint = h.has(this.war ? 'hook' : 'fire'); i.fire = this.war && h.has('fire'); i.up = h.has('dash'); i.down = h.has('jump')
      if (i.sprint) i.z = 1
    } else {
      i.sprint = this.z > 0.86; i.fire = h.has('fire') || p.has('fire'); i.jump = p.has('jump'); i.reload = p.has('reload')
      i.dash = p.has('dash'); i.grab = p.has('grab'); i.hook = p.has('hook'); i.swap = p.has('swap') ? -1 : 0
    }
    i.interact = p.has('use')
    p.clear()
  }
}
