/** Planets are data. Milestone 4 replaces these two with the planet dealer. */
export interface PlanetDef {
  id: string
  name: string
  seed: string
  center: [number, number, number]
  /** Direction of the landing pad from the planet's centre. */
  pad: [number, number, number]
  radius: number
  gravity: number
  bumps: number
  sea: number
  colors: { low: number; mid: number; high: number; rock: number; sea: number; sky: number; leaf: number }
  /** Places, positioned by metres walked from the landing pad at a compass angle. */
  sites: { id: string; kind: 'pad' | 'camp' | 'landmark' | 'arena'; name: string; distance: number; angle: number; radius: number; grunts?: number }[]
}

export const PLANETS: PlanetDef[] = [
  {
    id: 'biscuit12', name: 'Biscuit Lake No. 12', seed: 'biscuit-12', center: [0, 0, 0], pad: [0, 1, 0], radius: 600, gravity: 19, bumps: 26, sea: -7,
    colors: { low: 0xd9b36c, mid: 0xc98d4b, high: 0xf0dcae, rock: 0x8a5a44, sea: 0x3f8fb5, sky: 0x9fd0d8, leaf: 0x4f8a5b },
    sites: [
      { id: 'pad', kind: 'pad', name: 'Landing pad', distance: 0, angle: 0, radius: 26 },
      { id: 'camp', kind: 'camp', name: 'Claims camp', distance: 95, angle: 0.2, radius: 34, grunts: 4 },
      { id: 'arena', kind: 'arena', name: 'Dispute resolution', distance: 230, angle: 3.6, radius: 32 },
      { id: 'far', kind: 'landmark', name: 'Biscuit memorial', distance: 1700, angle: 2.4, radius: 30 },
    ],
  },
  {
    id: 'biscuit13', name: 'Biscuit Lake No. 13', seed: 'biscuit-13', center: [2804, 2237, 1531], pad: [-0.8, -0.35, -0.5], // hangs in the sky over the first camp
    radius: 600, gravity: 15, bumps: 38, sea: -12,
    colors: { low: 0xb8a4c9, mid: 0x8f77ad, high: 0xf2e6f0, rock: 0x5b4a72, sea: 0xd46a7e, sky: 0xe6b7c4, leaf: 0xe0a13c },
    sites: [
      { id: 'pad', kind: 'pad', name: 'Second landing pad', distance: 0, angle: 0, radius: 26 },
      { id: 'camp', kind: 'camp', name: 'Appeals camp', distance: 110, angle: 1.4, radius: 36, grunts: 5 },
      { id: 'far', kind: 'landmark', name: 'Another Biscuit memorial', distance: 1500, angle: 4, radius: 30 },
    ],
  },
]
