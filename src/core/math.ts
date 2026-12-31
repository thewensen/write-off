import { Matrix4, Quaternion, Vector3 } from 'three'
export type V3 = Vector3
export const v3 = (x = 0, y = 0, z = 0) => new Vector3(x, y, z)
export const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
/** Frame-rate independent approach factor. */
export const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt)
export const Y = Object.freeze(new Vector3(0, 1, 0)) as V3

/** Remove the part of v along unit vector n. */
export const flatten = (v: V3, n: V3) => v.addScaledVector(n, -v.dot(n))

/** Any unit vector at right angles to n. */
export function anyTangent(n: V3): V3 {
  const t = Math.abs(n.y) < 0.9 ? v3(0, 1, 0) : v3(1, 0, 0)
  return flatten(t, n).normalize()
}

const m = new Matrix4(), x = v3(), z = v3()
/** Rotation whose +Y is up and whose -Z faces forward. */
export function frame(up: V3, forward: V3, out = new Quaternion()): Quaternion {
  z.copy(forward).negate()
  flatten(z, up).normalize()
  x.crossVectors(up, z)
  return out.setFromRotationMatrix(m.makeBasis(x, up, z))
}
