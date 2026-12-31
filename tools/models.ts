import * as THREE from 'three'
import { buildArm, buildDoor, buildGrunt, buildPlate, CREWS, FACE, HELD, JOINTS, type FaceParts } from '../src/art/grunt'

import { buildGun, buildHands } from '../src/art/gun'
import { buildShip } from '../src/art/ship'
import { build } from '../src/art/camp'
import { buildPerson, buildThing, NECK, THINGS } from '../src/art/things'
import { buildBailiff, buildBurrower, buildClerk, buildNotary, buildSkitter } from '../src/art/foes'
import { Kit } from '../src/art/kit'
import { buildLitter, buildRocks, buildStack, buildTrees } from '../src/art/nature'
import { Signs } from '../src/art/signs'
import { PLANETS } from '../src/data/planets'
import type { Prop } from '../src/world/planet'

/** A face at rest: eyes open, mouth closed. */
const face = (add: (g: THREE.BufferGeometry, x: number, y: number, z: number) => void, f: FaceParts, y: number) => { if (f.jaw) add(f.jaw, FACE.jaw[0], y + FACE.jaw[1], FACE.jaw[2]); if (f.lids) add(f.lids, 0, y + FACE.eye[1] + FACE.lift, FACE.eye[2]); if (f.left) add(f.left, -FACE.brow[0], y + FACE.brow[1], FACE.brow[2]); if (f.right) add(f.right, FACE.brow[0], y + FACE.brow[1], FACE.brow[2]) }
type Ink = <T extends THREE.Mesh>(m: T) => T
export const MODELS: Record<string, (m: THREE.Material, ink: Ink) => THREE.Object3D> = {
  grunts: (m, ink) => {
    const all = new THREE.Group()
    for (let i = 0; i < 3; i++) {
      const p = buildGrunt(i, CREWS[0]), g = new THREE.Group(), add = (geo: THREE.BufferGeometry, x: number, y: number, z = 0, rx = 0) => { const o = ink(new THREE.Mesh(geo, m)); o.position.set(x, y, z); o.rotation.x = rx; g.add(o) }
      add(p.head, 0, JOINTS.waist + JOINTS.neck); add(p.torso, 0, JOINTS.waist)
      add(buildArm(i, CREWS[0]), HELD[0], JOINTS.waist + HELD[1], HELD[2]); if (i === 0) add(buildDoor(CREWS[0]), -0.1, 0.95, -0.95); if (i === 1) add(buildPlate(CREWS[0]), 0, JOINTS.waist + 0.26, -0.17)
      for (const s of [-1, 1]) { add(p.thigh, s * JOINTS.side, JOINTS.hip); add(p.shin, s * JOINTS.side, JOINTS.hip - JOINTS.knee); add(p.foot, s * JOINTS.side, JOINTS.hip - JOINTS.knee - JOINTS.ankle) }
      face(add, p.face, JOINTS.waist + JOINTS.neck)
      g.position.x = (i - 1) * 1.05; all.add(g)
    }
    return all
  },
  people: (m, ink) => { const all = new THREE.Group(); ['od', 'dez'].forEach((w, i) => { const p = buildPerson(w), g = new THREE.Group(), h = ink(new THREE.Mesh(p.head, m)); h.position.y = NECK[w]; g.add(ink(new THREE.Mesh(p.body, m)), h); face((geo, x, y, z) => { const o = ink(new THREE.Mesh(geo, m)); o.position.set(x, y, z); g.add(o) }, p.face, NECK[w]); for (const s of [-1, 1]) for (const [q, y] of [[p.thigh, 0.93], [p.shin, 0.49], [p.foot, 0.08]] as const) { const o = ink(new THREE.Mesh(q, m)); o.position.set(s * 0.095, y, 0); g.add(o) } g.position.x = i - 0.5; all.add(g) }); return all },
  foes: (m, ink) => { const all = new THREE.Group(), add = (x: number, ...gs: [THREE.BufferGeometry, number, number, number][]) => { const g = new THREE.Group(); for (const [geo, a, b, c] of gs) { const o = ink(new THREE.Mesh(geo, m)); o.position.set(a, b, c); g.add(o) } g.position.x = x; all.add(g) }
    const c = buildClerk(), n = buildNotary(), b = buildBailiff(), s = buildSkitter(0x8a5a3a), w = buildBurrower(0x8a5a3a)
    add(3.6, [c.body, 0, 1.6, 0], [c.rotor, -0.52, 1.75, 0], [c.rotor, 0.52, 1.75, 0]); add(2.2, [n.body, 0, 0, 0], [n.seal, 0.34, 1.75, -0.16]); add(0, [b.torso, 0, 1.1, 0], [b.leg, -0.32, 1, 0], [b.leg, 0.32, 1, 0], [b.chest, 0, 1.1, -0.36], [b.shoulder, -0.68, 2.2, 0], [b.shoulder, 0.68, 2.2, 0])
    add(-2.2, [s.body, 0, 0, 0], ...[0, 1, 2].map((i): [THREE.BufferGeometry, number, number, number] => [s.leg, 0.2, 0.38, -0.2 + i * 0.26])); add(-4.6, ...[0, 1, 2, 3].map((i): [THREE.BufferGeometry, number, number, number] => [w.ring, 0, 0.1 + i * 0.44, 0]), [w.mouth, 0, 1.9, 0], [w.jaw, 0, 1.9, 0]); return all },
  things: (m, ink) => { const all = new THREE.Group(); THINGS.forEach((w, i) => { const o = ink(new THREE.Mesh(buildThing(w, true), m)); o.position.set(-(i % 5 - 2) * 3.4, 0, Math.floor(i / 5) * -3.4); all.add(o) }); return all },
  gun: (m, ink) => gunRack(m, ink, [0, 1, 2, 3].map((t) => [t, 0, 0])),
  makers: (m, ink) => gunRack(m, ink, [1, 2, 3, 4, 5].map((k) => [(k + 1) % 4, k, k % 3])),
  ship: (m, ink) => ink(new THREE.Mesh(buildShip(), m)),
}

function gunRack(m: THREE.Material, ink: Ink, list: number[][]) {
  const all = new THREE.Group()
  list.forEach(([t, maker, v], i) => {
    const type = (['pistol', 'shotgun', 'rifle', 'launcher'] as const)[t], p = buildGun({ type, maker, barrel: v, grip: v, sight: v, mag: v }), h = buildHands(), g = new THREE.Group(), add = (geo: THREE.BufferGeometry, at: number[] = [0, 0, 0]) => { const o = ink(new THREE.Mesh(geo, m)); o.position.set(at[0], at[1], at[2]); g.add(o) }
    add(p.frame); add(p.slide, p.slideAt); add(p.mag, p.magAt); if (!maker) { add(h.right); add(h.left, p.left) }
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
    const g = new THREE.Group(), c = PLANETS[p].colors, all: [THREE.BufferGeometry, number, number][] = [...buildRocks(c, p).map((q): [THREE.BufferGeometry, number, number] => [q, 1.3, 0.5]), ...buildTrees(c, p).map((q): [THREE.BufferGeometry, number, number] => [q, 3.2, 0]), [buildStack(c, p), 2, 1.9], ...buildLitter(c, p).map((q): [THREE.BufferGeometry, number, number] => [q, 1.3, 0])]
    all.forEach(([q, s, y], i) => { const o = ink(new THREE.Mesh(q, m)); o.scale.setScalar(s); o.position.set(-(i % 5 - 2) * 3.6, y, Math.floor(i / 5) * -3.5); g.add(o) }); return g
  }])),
})
