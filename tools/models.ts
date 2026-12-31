import * as THREE from 'three'
import { buildGrunt, CREWS, JOINTS } from '../src/art/grunt'

import { buildGun } from '../src/art/gun'
import { buildShip } from '../src/art/ship'
import { build } from '../src/art/camp'
import { Kit } from '../src/art/kit'
import { buildLitter, buildRocks, buildStack, buildTrees } from '../src/art/nature'
import { Signs } from '../src/art/signs'
import { PLANETS } from '../src/data/planets'
import type { Prop } from '../src/world/planet'

type Ink = <T extends THREE.Mesh>(m: T) => T
export const MODELS: Record<string, (m: THREE.Material, ink: Ink) => THREE.Object3D> = {
  grunts: (m, ink) => {
    const all = new THREE.Group()
    for (let i = 0; i < 3; i++) {
      const p = buildGrunt(i, CREWS[0]), g = new THREE.Group(), add = (geo: THREE.BufferGeometry, x: number, y: number, z = 0, rx = 0) => { const o = ink(new THREE.Mesh(geo, m)); o.position.set(x, y, z); o.rotation.x = rx; g.add(o) }
      add(p.head, 0, JOINTS.waist + JOINTS.neck); add(p.torso, 0, JOINTS.waist)
      for (const s of [-1, 1]) { add(p.thigh, s * JOINTS.side, JOINTS.hip); add(p.shin, s * JOINTS.side, JOINTS.hip - JOINTS.knee) }
      g.position.x = (i - 1) * 1.05; all.add(g)
    }
    return all
  },
  gun: (m, ink) => {
    const p = buildGun(), g = new THREE.Group(), add = (geo: THREE.BufferGeometry, x = 0, y = 0, z = 0) => { const o = ink(new THREE.Mesh(geo, m)); o.position.set(x, y, z); g.add(o) }
    add(p.frame); add(p.slide, 0, 0.05, -0.07); add(p.right); add(p.left); add(p.mag, 0, -0.055, 0.012); return g
  },
  ship: (m, ink) => ink(new THREE.Mesh(buildShip(), m)),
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
