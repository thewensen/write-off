/** Picture settings. 0 is off, 1 is the lighter version, 2 is the full one. */
export interface Fx { ink: number; toon: number; noise: number; normals: number; rough: number; ao: number; sky: number; shadows: number; mirror: number; sss: number; particles: number; rays: number; blur: number; grade: number; bounce: number; haze: number; edges: number }
export const PRESETS = {
  low: { ink: 1, toon: 1, noise: 1, normals: 1, rough: 1, ao: 0, sky: 0, shadows: 0, mirror: 0, sss: 1, particles: 0, rays: 0, blur: 0, grade: 1, bounce: 1, haze: 1, edges: 1 },
  medium: { ink: 1, toon: 1, noise: 1, normals: 1, rough: 1, ao: 1, sky: 1, shadows: 1, mirror: 1, sss: 1, particles: 1, rays: 1, blur: 1, grade: 1, bounce: 1, haze: 1, edges: 1 },
  high: { ink: 1, toon: 1, noise: 1, normals: 1, rough: 1, ao: 2, sky: 1, shadows: 2, mirror: 2, sss: 1, particles: 2, rays: 2, blur: 2, grade: 1, bounce: 1, haze: 1, edges: 2 },
} satisfies Record<string, Fx>
export type Preset = keyof typeof PRESETS
export const LEVELS: Preset[] = ['low', 'medium', 'high']
/** What the menu calls each effect. */
export const FX_NAMES: Record<keyof Fx, string> = {
  ink: 'Ink lines', toon: 'Comic shading', noise: 'Drawn surfaces', normals: 'Bumps', rough: 'Shine and wear', ao: 'Contact shading', sky: 'Clouds', shadows: 'Soft shadows',
  mirror: 'Lake reflections', sss: 'Glowing leaves', particles: 'Dust and smoke', rays: 'Light shafts', blur: 'Motion blur', grade: 'Color grade', bounce: 'Bounced light', haze: 'Haze and sunsets', edges: 'Smooth edges',
}
