import * as THREE from 'three'
import { B, FACE, JOINTS, type Body } from '../src/art/body'
import { buildPerson } from '../src/art/crew'
import { buildArm, buildDoor, buildGrunt, buildPlate, CREWS, HELD } from '../src/art/grunt'

import { buildGun, buildHands } from '../src/art/gun'
import { buildShip } from '../src/art/ship'
import { build } from '../src/art/camp'
import { buildArch, buildBones, buildBoulders, buildDead, buildHulk, buildJunk, buildLog, buildMesa, buildPlants, buildPole } from '../src/art/wild'
import { PLANETS } from '../src/data/planets'
import { buildThing, THINGS } from '../src/art/things'
import { buildBailiff, buildBurrower, buildClerk, buildNotary, buildSkitter } from '../src/art/foes'
import { Kit, type Mark } from '../src/art/kit'
import { TINY, tinies } from '../src/art/tiny'
import { buildStack, buildTrees } from '../src/art/nature'
import { Signs } from '../src/art/signs'
import type { Prop } from '../src/world/planet'

type Ink = <T extends THREE.Mesh>(m: T) => T
/** Somebody standing still with their eyes open. */
const stand = (b: Body, m: THREE.Material, ink: Ink, g = new THREE.Group()) => { for (const [geo, w] of b.parts) { const o = ink(new THREE.Mesh(geo, m)); if (w === B.lids) o.position.y = FACE.lift; g.add(o) } return g }
const crowd = (m: THREE.Material, ink: Ink, list: Body[], gap = 1) => { const all = new THREE.Group(); list.forEach((b, i) => { const g = stand(b, m, ink); g.position.x = (i - (list.length - 1) / 2) * -gap; all.add(g) }); return all }
export const MODELS: Record<string, (m: THREE.Material, ink: Ink) => THREE.Object3D> = {
  ...Object.fromEntries([0, 1, 2].map((sort) => ['grunt' + sort, (m: THREE.Material, ink: Ink) => { const all = crowd(m, ink, [0, 1, 2].map((w) => buildGrunt(sort, CREWS[0], w))); for (const g of all.children) { const a = ink(new THREE.Mesh(buildArm(sort, CREWS[0]), m)); a.position.set(HELD[0], JOINTS.waist + HELD[1], HELD[2]); g.add(a) } return all }])),
  armour: (m, ink) => { const g = new THREE.Group(); [buildDoor(CREWS[0]), buildPlate(CREWS[0])].forEach((q, i) => { const o = ink(new THREE.Mesh(q, m)); o.position.x = i; g.add(o) }); return g },
  ...Object.fromEntries([0, 1].flatMap((b) => { const c = PLANETS[b].colors, row = (list: [THREE.BufferGeometry, number, number, number?][]) => (m: THREE.Material, ink: Ink) => { const g = new THREE.Group(); for (const [geo, x, s, h = s] of list) { const o = ink(new THREE.Mesh(geo, m)); o.position.x = -x; o.scale.set(s, h, s); g.add(o) } return g }
    return [['land' + b, () => row([[buildMesa(c, 0), 0, 1], [buildMesa(c, 1), 2.4, 1], [buildArch(c), 4.8, 1]])], ['rocks' + b, () => row(buildBoulders(c).map((g, i) => [g, i * 2.4, 1]))], ['wood' + b, () => row([[buildLog(c, b), 0, 1], [buildDead(b), 2, 1.5], [buildDead(b), 3.8, 1]])], ['junk' + b, () => row(buildJunk(c).map((g, i) => [g, i * 2.1, 1]))], ['plants' + b, () => row(buildPlants(c, b).map((g, i) => [g, i * 1.2, 1]))], ['wrecks' + b, () => row([[buildHulk(c), 0, 1], [buildBones(), 8, 1], [buildPole(), 13, 1]])]].map(([n, f]) => [n, (m: THREE.Material, ink: Ink) => (f as () => (m: THREE.Material, ink: Ink) => THREE.Group)()(m, ink)]) })),
  od: (m, ink) => crowd(m, ink, [buildPerson('od')]), dez: (m, ink) => crowd(m, ink, [buildPerson('dez')]),
  people: (m, ink) => crowd(m, ink, ['od', 'dez'].map(buildPerson)),
  foes: (m, ink) => { const all = new THREE.Group(), add = (x: number, ...gs: [THREE.BufferGeometry, number, number, number][]) => { const g = new THREE.Group(); for (const [geo, a, b, c] of gs) { const o = ink(new THREE.Mesh(geo, m)); o.position.set(a, b, c); g.add(o) } g.position.x = x; all.add(g) }
    const c = buildClerk(), n = buildNotary(), b = buildBailiff(), s = buildSkitter(0x8a5a3a), w = buildBurrower(0x8a5a3a)
    add(3.6, [c.body, 0, 1.6, 0], [c.rotor, -0.52, 1.75, 0], [c.rotor, 0.52, 1.75, 0]); add(2.2, [n.body, 0, 0, 0], [n.seal, 0.34, 1.75, -0.16]); add(0, [b.torso, 0, 1.1, 0], [b.leg, -0.32, 1, 0], [b.leg, 0.32, 1, 0], [b.chest, 0, 1.1, -0.36], [b.shoulder, -0.68, 2.2, 0], [b.shoulder, 0.68, 2.2, 0])
    add(-2.2, [s.body, 0, 0, 0], ...[0, 1, 2].map((i): [THREE.BufferGeometry, number, number, number] => [s.leg, 0.2, 0.38, -0.2 + i * 0.26])); add(-4.6, ...[0, 1, 2, 3].map((i): [THREE.BufferGeometry, number, number, number] => [w.ring, 0, 0.1 + i * 0.44, 0]), [w.mouth, 0, 1.9, 0], [w.jaw, 0, 1.9, 0]); return all },
  things: (m, ink) => { const all = new THREE.Group(); THINGS.forEach((w, i) => { const o = ink(new THREE.Mesh(buildThing(w, true), m)); o.position.set(-(i % 5 - 2) * 3.4, 0, Math.floor(i / 5) * -3.4); all.add(o) }); return all },
  gun: (m, ink) => gunRack(m, ink, [0, 1, 2, 3].map((t) => [t, 0, 0])),
  makers: (m, ink) => gunRack(m, ink, [1, 2, 3, 4, 5].map((k) => [(k + 1) % 4, k, k % 3])),
  arms: (m, ink) => { const all = new THREE.Group(); [0, 1, 2].forEach((s) => { const o = ink(new THREE.Mesh(buildArm(s, CREWS[0]), m)); o.position.y = (1 - s) * 0.26; all.add(o) }); return all },
  ship: (m, ink) => ink(new THREE.Mesh(buildShip(), m)),
}

function gunRack(m: THREE.Material, ink: Ink, list: number[][], hands = false) {
  const all = new THREE.Group()
  list.forEach(([t, maker, v], i) => {
    const type = (['pistol', 'shotgun', 'rifle', 'launcher'] as const)[t], p = buildGun({ type, maker, barrel: v, grip: v, sight: v, mag: v }), h = buildHands(), g = new THREE.Group(), add = (geo: THREE.BufferGeometry, at: number[] = [0, 0, 0], marks: Mark[] = []) => { const o = ink(new THREE.Mesh(geo, m)); o.position.set(at[0], at[1], at[2]); g.add(o); for (const q of marks) { const s = new THREE.Mesh(tinies()[TINY.indexOf(q.kind as 'pin')], m); s.applyMatrix4(q.m); o.add(s) } }
    add(p.frame, undefined, p.marks[0]); add(p.slide, p.slideAt, p.marks[1]); add(p.mag, p.magAt, p.marks[2]); if (p.stock) add(p.stock, undefined, p.marks[3]); if (hands) { add(h.right); add(h.left, p.left) }
    g.position.y = (list.length / 2 - i) * 0.26; g.rotation.y = 0; all.add(g)
  })
  return all
}
const SIZES: [Prop['kind'], number, number, number, number][] = [['crate', 1.1, 1.2, 1.1, 0.2], ['crate', 1.1, 1, 1.1, 0.7], ['wall', 2.4, 0.95, 0.4, 0.4], ['wall', 1.8, 0.95, 0.4, 0.8], ['hut', 4.5, 2.4, 3.4, 0.3], ['tower', 1.8, 5.5, 1.8, 0.5], ['pad', 6, 0.3, 6, 0.5], ['plinth', 4, 5, 4, 0.6]]
const place = (m: THREE.Material, ink: Ink, list: typeof SIZES, gap: number) => {
  const g = new THREE.Group()
  list.forEach(([kind, x, y, z, tint], i) => { const k = new Kit(kind + i), s = new Signs(); build(k, { kind, half: new THREE.Vector3(x, y, z), tint } as Prop, s); const o = ink(new THREE.Mesh(k.done(), m)); o.add(s.done()); o.position.set((i - (list.length - 1) / 2) * -gap, y, 0); o.rotation.y = Math.PI; g.add(o) })
  return g
}
Object.assign(MODELS, {
  boxes: (m: THREE.Material, i: Ink) => place(m, i, SIZES.slice(0, 4), 4.4), hut: (m: THREE.Material, i: Ink) => place(m, i, SIZES.slice(4, 5), 1), tower: (m: THREE.Material, i: Ink) => place(m, i, SIZES.slice(5, 6), 1),
  pad: (m: THREE.Material, i: Ink) => place(m, i, SIZES.slice(6, 7), 1), plinth: (m: THREE.Material, i: Ink) => place(m, i, SIZES.slice(7), 1),
  ...Object.fromEntries([0, 1].map((p) => ['nature' + p, (m: THREE.Material, ink: Ink) => {
    const g = new THREE.Group(), c = PLANETS[p].colors, all: [THREE.BufferGeometry, number, number][] = [...buildTrees(c, p).map((q): [THREE.BufferGeometry, number, number] => [q, 3.2, 0]), [buildStack(c, p), 2, 1.9]]
    all.forEach(([q, s, y], i) => { const o = ink(new THREE.Mesh(q, m)); o.scale.setScalar(s); o.position.set(-(i % 5 - 2) * 3.6, y, Math.floor(i / 5) * -3.5); g.add(o) }); return g
  }])),
})
