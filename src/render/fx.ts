/**
 * Picture settings, chosen only by the graphics level. 0 is off, 1 is the lighter version, 2 is the full one.
 *
 * The effects were all taken off on purpose, to build the look back up one instruction at a time. Always on: the ink outlines, smooth edges. Put back so far, in the order asked for: 1. noise, 2. normal maps, 3. roughness, 4. ambient occlusion, 5. sky and air (`haze`; `sky` is the clouds), 6. soft shadows, 7. water and ice that mirror the land (`mirror`, 1 to 3: how fine the picture in it is), 8. sunlight through leaves, grass and skin (`sss`), 9. dust in the air and on the wind, embers, smoke (`particles`, 1 to 3: how much), 10. clouds with depth and sunbeams (`sky`, `rays`), 11. motion blur when you turn or rush (`blur`), 12. the colours of the finished picture (`grade`). `parts` is how much small detail the models carry. The look before this is on the branch `full-look`.
 */
export interface Fx { ink: number; toon: number; /** Soft noise in the colours. */ noise: number; /** The old hand-drawn sheets with pen marks. */ drawn: number; /** Bumps and relief in every surface. */ normals: number; /** Shine, wear and dust of each material. */ rough: number; /** Darkness in corners, under things and in the hollows of a surface. */ ao: number; sky: number; /** 0: one even softness. 1 and up: sharp where things touch, softer further off, on a finer picture. */ shadows: number; mirror: number; sss: number; particles: number; rays: number; blur: number; grade: number; bounce: number; /** The atmosphere: scattered sky, sun glow, distance haze, and light to match. */ haze: number; edges: number; parts: number }
const PLAIN = { ink: 1, toon: 0, noise: 1, drawn: 0, normals: 2, rough: 1, ao: 2, sky: 0, mirror: 0, sss: 1, particles: 0, rays: 0, blur: 0, grade: 1, bounce: 0, haze: 1 }
export const PRESETS = {
  low: { ...PLAIN, normals: 1, ao: 1, mirror: 1, particles: 1, sky: 1, shadows: 0, edges: 1, parts: 0 },
  medium: { ...PLAIN, ao: 1, shadows: 1, mirror: 2, particles: 2, sky: 2, rays: 1, blur: 1, edges: 1, parts: 1 },
  high: { ...PLAIN, shadows: 2, mirror: 3, particles: 3, sky: 3, rays: 2, blur: 2, edges: 2, parts: 2 },
} satisfies Record<string, Fx>
export type Preset = keyof typeof PRESETS
export const LEVELS: Preset[] = ['low', 'medium', 'high']
