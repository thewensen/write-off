import { WORDS } from '../data/words'

/** Every action that can sit on another key. The code it has from the start is also its name inside the game. */
export const ACTIONS: [string, string][] = [
  ['KeyW', 'Forward, faster'], ['KeyS', 'Back, brake'], ['KeyA', 'Left'], ['KeyD', 'Right'], ['Space', 'Jump, up'], ['ShiftLeft', 'Sprint, boost'], ['KeyR', 'Reload'], ['KeyE', 'Use, board, land'],
  ['KeyQ', 'Repossess, throw'], ['KeyF', 'Grapple'], ['KeyC', 'Slide, dash, down'], ['KeyV', 'Aim, on and off'], ['Tab', 'Your guns'],
]
export const keyName = (code: string) => code.replace(/^Key|^Digit/, '').replace('ShiftLeft', 'Shift').replace('ShiftRight', 'Right Shift').replace('Arrow', 'Arrow ').replace('Control', 'Ctrl ').replace(/([a-z])(Left|Right)$/, '$1 $2').trim()

/** Which key does what. Two actions never share a key: taking one that is in use swaps them. */
export class Keys {
  private of: Record<string, string> = {}
  constructor(saved?: string) { try { const m = JSON.parse(saved ?? '{}'); for (const [a] of ACTIONS) if (typeof m[a] === 'string') this.of[a] = m[a] } catch { /* start fresh */ }
    // Keys saved before an action existed may already use its key: give the new one a free key.
    for (const [a] of ACTIONS) if (!this.of[a] && Object.values(this.of).includes(a)) this.of[a] = ['KeyB', 'KeyG', 'KeyX', 'KeyZ', 'KeyT', 'KeyY'].find((k) => !ACTIONS.some(([b]) => this.key(b) === k)) ?? a
  }
  key(action: string) { return this.of[action] ?? action }
  /** The action behind a pressed key. */
  action(code: string) { const a = ACTIONS.find(([a]) => this.key(a) === code)?.[0]; return a ?? (ACTIONS.some(([x]) => x === code) ? '' : code) }
  bind(action: string, code: string) { const old = this.key(action), other = ACTIONS.find(([a]) => a !== action && this.key(a) === code)?.[0]; if (other) this.of[other] = old; this.of[action] = code }
  reset() { this.of = {} }
  save() { return JSON.stringify(this.of) }
  /** The same words, with the keys as they are now. */
  words(from: typeof WORDS) {
    const swap = (s: string) => s.replace(/\b(Space|Shift|[A-Z])\b(?!')/g, (m) => { const a = ACTIONS.find(([a]) => keyName(a) === m); return a ? keyName(this.key(a[0])) : m })
    return Object.fromEntries(Object.entries(from).map(([k, v]) => [k, swap(v)])) as typeof WORDS
  }
}
