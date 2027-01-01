import { ELEMENTS, LEGENDS, MAKERS, RARITIES, SLOT_NAMES, type Slot } from '../data/guns'
import { SLOTS } from '../data/tuning'
import type { Game } from '../sim/game'
import { SLOTS_OF, build, dps, partOf, repair, worth, type Recipe } from '../sim/loot'
import { $ } from './hud'
import { gunPicture } from './icons'

const TYPE = { pistol: 'pistol', shotgun: 'shotgun', rifle: 'rifle', launcher: 'launcher' }
const row = (name: string, now: number, was: number | null, show: (n: number) => string, less = false) => {
  const k = was === null || !was ? 0 : now / was - 1, up = Math.abs(k) < 0.03 ? '' : k > 0 !== less ? 'up' : 'down'
  return `<tr class="${up}"><td>${name}</td><td>${show(now)}</td><td>${up ? (k > 0 ? '▲' : '▼') + (k > 2 ? '' : Math.round(Math.abs(k) * 100) + '%') : was === null ? '' : 'same'}</td></tr>`
}
/** What a gun does, then how much of it. Against the one it would replace. */
export function card(r: Recipe, old?: Recipe, brief = false): string {
  const d = build(r), o = old ? build(old) : null, q = RARITIES[r.rarity], L = r.legend && LEGENDS[r.legend], E = r.element && ELEMENTS[r.element]
  const does = SLOTS_OF.map((s) => partOf(r, s).does).filter(Boolean), n = (x: number) => String(Math.round(x))
  const past = r.kills || r.worlds.length ? `<p class="past">${r.kills} ${r.kills === 1 ? 'kill' : 'kills'}, ${r.worlds.length} ${r.worlds.length === 1 ? 'planet' : 'planets'}${r.repairs ? `, repaired ${r.repairs === 1 ? 'once' : r.repairs + ' times'}` : ''}</p>` : ''
  return `<header style="--q:${q.css}"><b class="name">${r.name}</b><span class="kind">${q.mark} ${q.name} ${TYPE[r.type]}, level ${r.level}, ${MAKERS[r.maker].name}</span></header>
  ${L ? `<p class="big">${L.does}</p><p class="fine">Fine print: ${L.catch}</p>` : ''}${brief && L ? '' : `<p class="${L ? '' : 'big'}">${MAKERS[r.maker].does}</p>`}${E ? `<p style="color:${E.css}">${E.name}. ${E.does}.</p>` : ''}${does.length && !(brief && L) ? `<p>${does.join('. ')}.</p>` : ''}
  <table>${row('Damage a second', dps(d), o && dps(o), n)}${d.price ? `<tr><td>Costs</td><td>${d.price} a shot</td><td></td></tr>` : row('Shots', d.mag, o && !o.price ? o.mag : null, n)}${d.price || brief ? '' : row('Reload', d.reload, o && !o.price ? o.reload : null, (x) => x.toFixed(1) + ' s', true)}${brief || d.shell ? '' : row('Reach', d.fade[1], o && !o.shell ? o.fade[1] : null, (x) => n(x) + ' m')}</table>${past}`
}

/** The list of everything you own, and at the bench a way to mend an old friend with a new part. */
export class GunScreen {
  bench = false
  private at: { where: 'hand' | 'pack'; i: number } = { where: 'hand', i: 0 }
  private onto = 0
  onClose: () => void = () => {}
  constructor(private g: Game) {
    $('gunsBack').onclick = () => this.close()
    addEventListener('keydown', (e) => { if (!$('guns').hidden && (e.code === 'Escape' || e.code === 'Tab')) { e.preventDefault(); this.close() } })
  }
  get open() { return !$('guns').hidden }
  show(bench = false) { this.bench = bench; this.at = { where: 'hand', i: this.g.player.slot }; this.onto = this.g.player.slot; $('guns').hidden = false; this.draw() }
  close() { $('guns').hidden = true; this.onClose() }

  private item(r: Recipe | undefined, where: 'hand' | 'pack', i: number) {
    const b = document.createElement('button'), q = r && RARITIES[r.rarity]
    b.className = 'gunItem' + (this.at.where === where && this.at.i === i ? ' on' : ''); b.disabled = !r
    b.innerHTML = r ? `${gunPicture(build(r).look!)}<b>${r.name}</b><small>${q!.mark} ${r.type}, level ${r.level}</small>` : '<small>Empty hand</small>'
    if (q) b.style.setProperty('--q', q.css)
    b.onclick = () => { this.at = { where, i }; this.draw() }
    return b
  }
  private act(name: string, run: () => void, plain = false, off = false) { const b = document.createElement('button'); b.textContent = name; b.className = plain ? 'plain' : ''; b.disabled = off; b.onclick = () => { run(); this.draw() }; return b }

  private draw() {
    const { g } = this, p = g.player, own = p.guns.map((h) => h.made!)
    $('gunsTitle').textContent = this.bench ? "Odalys's bench" : 'Your guns'; $('gunsCash').textContent = `${g.cash} coins`
    $('gunsHand').replaceChildren(...SLOTS.map((_, i) => this.item(own[i], 'hand', i))); $('gunsPack').replaceChildren(...g.pack.map((r, i) => this.item(r, 'pack', i)))
    $('gunsEmpty').hidden = g.pack.length > 0
    if (this.at.where === 'pack' && !g.pack[this.at.i]) this.at = { where: 'hand', i: p.slot }
    const r = this.at.where === 'hand' ? own[this.at.i] : g.pack[this.at.i], acts: HTMLElement[] = []
    if (!r) { $('gunsCard').innerHTML = ''; $('gunsActs').replaceChildren(); return }
    this.onto = Math.min(this.onto, own.length - 1)
    if (this.at.where === 'pack') {
      const same = own.findIndex((o) => o.type === r.type)
      $('gunsCard').innerHTML = shown(r, own[same < 0 ? p.slot : same] ?? own[0])
      for (let i = 0; i < Math.min(3, own.length + 1); i++) acts.push(this.act(own[i] ? `Swap with ${own[i].name}` : 'Carry it', () => { g.equip(this.at.i, i); this.at = { where: 'hand', i } }))
      if (this.bench) {
        const head = document.createElement('p'); head.textContent = 'Or break it up. One part goes onto a gun you keep, which comes up to its level. This one is gone.'; acts.push(head)
        own.forEach((o, i) => acts.push(this.act(`${i === this.onto ? '✓ ' : ''}Mend ${o.name}`, () => { this.onto = i }, true)))
        const keep = own[this.onto]
        for (const s of SLOTS_OF as Slot[]) { const n = keep && repair(keep, r, s); acts.push(this.act(`${SLOT_NAMES[s]}: ${partOf(r, s).name}${n ? ` (${change(keep, n)})` : ' (does not fit)'}`, () => { if (n) { p.guns[this.onto].made = n; p.guns[this.onto].def = build(n); p.guns[this.onto].ammo = p.guns[this.onto].def.mag; g.pack.splice(this.at.i, 1); this.at = { where: 'hand', i: this.onto }; g.events.push({ type: 'mended', gun: n }) } }, false, !n)) }
      }
      acts.push(this.act(`Sell for ${worth(r)}`, () => g.sell(this.at.i), true))
    } else {
      $('gunsCard').innerHTML = shown(r)
      if (this.bench) acts.push(this.act(`Buy a sealed crate for ${g.cratePrice}`, () => g.buyCrate(), true, g.cash < g.cratePrice))
      else { const t = document.createElement('p'); t.textContent = 'Odalys can move parts between guns at her bench.'; acts.push(t) }
    }
    $('gunsActs').replaceChildren(...acts)
  }
}
const shown = (r: Recipe, old?: Recipe) => card(r, old).replace('</header>', `</header>${gunPicture(build(r).look!)}`)
const change = (a: Recipe, b: Recipe) => { const k = dps(build(b)) / dps(build(a)) - 1; return Math.abs(k) < 0.02 ? 'same damage' : `${k > 0 ? '+' : '−'}${Math.round(Math.abs(k) * 100)}% damage` }
