/** Planets are data. Milestone 4 replaces these two with the planet dealer. */
export interface PlanetDef {
  id: string
  name: string
  /** Which set of trees and rocks, and whose colours the gang wears. */
  biome: number
  seed: string
  center: [number, number, number]
  /** It hangs at its own `center` for good, whichever slot holds it. */
  fixed?: boolean
  /** How people build here (art/builders.ts) and which clothes they wear. Without one: as on the first planets. */
  style?: string
  folk?: number
  /** Direction of the landing pad from the planet's centre. */
  pad: [number, number, number]
  rule?: string
  radius: number
  gravity: number
  bumps: number
  sea: number
  /** Solid posts (pylons, lamps) and pools of water, in metres right and back from a site's middle. */
  posts?: { site: string; x: number; z: number; w?: number; h?: number }[]
  pools?: { site: string; x: number; z: number; r: number }[]
  colors: { low: number; mid: number; high: number; rock: number; sea: number; sky: number; leaf: number; /** Straight up, where the dust thins out. */ deep?: number; /** Its lakes are frozen over. */ ice?: boolean }
  /** Places, positioned by metres walked from the landing pad at a compass angle. */
  sites: { id: string; kind: string; name: string; distance: number; angle: number; radius: number; grunts?: number; /** The site its front looks at. */ face?: string }[]
}

/** Two planets are built in full at a time. Those of the story use these two places; the rest have a place of their own (sim/chart.ts). */
export const SLOTS_AT: [number, number, number][] = [[0, 0, 0], [2804, 2237, 1531]]

export const PLANETS: PlanetDef[] = [
  {
    id: 'biscuit12', name: 'Biscuit Lake No. 12', biome: 0, seed: 'biscuit-12', center: [0, 0, 0], fixed: true, pad: [0, 1, 0], radius: 600, gravity: 19, bumps: 26, sea: -7,
    colors: { low: 0x96805f, mid: 0x735b45, high: 0xb5a386, rock: 0x5a463c, sea: 0x46584a, sky: 0xb5a78e, leaf: 0x5b5636, deep: 0x47626e },
    sites: [
      { id: 'pad', kind: 'pad', name: 'Landing pad', distance: 0, angle: 0, radius: 26 },
      { id: 'camp', kind: 'camp', name: 'Claims camp', distance: 95, angle: 0.2, radius: 34, grunts: 4 },
      { id: 'wreck', kind: 'wreck', name: 'Your vehicle', distance: 205, angle: 0.25, radius: 30, face: 'camp' },
      { id: 'arena', kind: 'arena', name: 'Dispute resolution', distance: 230, angle: 3.6, radius: 32 },
      { id: 'far', kind: 'landmark', name: 'Biscuit memorial', distance: 1700, angle: 2.4, radius: 30 },
    ],
  },
  {
    id: 'biscuit13', name: 'Biscuit Lake No. 13', biome: 1, seed: 'biscuit-13', center: [2804, 2237, 1531], pad: [-0.8, -0.35, -0.5], // hangs in the sky over the first camp
    radius: 600, gravity: 15, bumps: 38, sea: -12,
    colors: { low: 0x86727c, mid: 0x5d4856, high: 0xa9949a, rock: 0x3d2f3d, sea: 0x6e2a28, sky: 0xb5705c, leaf: 0x7c3a2c, deep: 0x3f2c40 },
    sites: [
      { id: 'pad', kind: 'pad', name: 'Second landing pad', distance: 0, angle: 0, radius: 26 },
      { id: 'camp', kind: 'camp', name: 'Appeals camp', distance: 110, angle: 1.4, radius: 36, grunts: 5 },
      { id: 'far', kind: 'landmark', name: 'Another Biscuit memorial', distance: 1500, angle: 4, radius: 30 },
    ],
  },
]
