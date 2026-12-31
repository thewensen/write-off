/** Picture settings. 0 is off, 1 is the lighter version, 2 is the full one. */
export interface Fx { noise: number; normals: number; rough: number; ao: number; sky: number; shadows: number; mirror: number; sss: number; particles: number; rays: number; blur: number; grade: number }
export const PRESETS = {
  low: { noise: 1, normals: 1, rough: 1, ao: 0, sky: 0, shadows: 0, mirror: 0, sss: 1, particles: 0, rays: 0, blur: 0, grade: 1 },
  medium: { noise: 1, normals: 1, rough: 1, ao: 1, sky: 1, shadows: 1, mirror: 1, sss: 1, particles: 1, rays: 1, blur: 1, grade: 1 },
  high: { noise: 1, normals: 1, rough: 1, ao: 2, sky: 1, shadows: 2, mirror: 2, sss: 1, particles: 2, rays: 2, blur: 2, grade: 1 },
} satisfies Record<string, Fx>
export type Preset = keyof typeof PRESETS
