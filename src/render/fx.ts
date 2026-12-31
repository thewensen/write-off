/** Picture settings. 0 is off, 1 is the lighter version, 2 is the full one. */
export interface Fx { noise: number; normals: number; rough: number; ao: number; sky: number; shadows: number }
export const PRESETS = {
  low: { noise: 1, normals: 1, rough: 1, ao: 0, sky: 0, shadows: 0 },
  medium: { noise: 1, normals: 1, rough: 1, ao: 1, sky: 1, shadows: 1 },
  high: { noise: 1, normals: 1, rough: 1, ao: 2, sky: 1, shadows: 2 },
} satisfies Record<string, Fx>
export type Preset = keyof typeof PRESETS
