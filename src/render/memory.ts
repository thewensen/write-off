import * as THREE from 'three'

/**
 * Where the memory goes. Once something is on the graphics card, the copy the script kept is only needed if the card forgets
 * everything (a "lost context"), and then the page starts again from the saved game anyway (see main.ts). So it is let go.
 */
const none = new Uint8Array(0)
export function letGo<T extends THREE.BufferGeometry>(g: T): T {
  const drop = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute | null) => { if (a instanceof THREE.BufferAttribute && a.usage === THREE.StaticDrawUsage) a.onUpload(function (this: THREE.BufferAttribute) { (this as { array: THREE.TypedArray }).array = none }) }
  if (!g.boundingSphere) g.computeBoundingSphere()
  Object.values(g.attributes).forEach(drop); drop(g.getIndex()); return g
}
/** The same for a picture made by the script. */
export function letGoOf<T extends THREE.Texture>(t: T): T {
  t.onUpdate = () => { const i = t.image as { data?: unknown; width: number; height: number }; if (i instanceof HTMLCanvasElement) i.width = i.height = 1; else if (i.data) i.data = none; t.onUpdate = null }
  return t
}

/** Light brighter than white in 4 bytes a pixel instead of 8. No transparency, which the pictures made here never use. */
export const bright = (r: THREE.WebGLRenderer): THREE.RenderTargetOptions => (r.extensions.has('EXT_color_buffer_float') ? { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat } : { type: THREE.HalfFloatType })
