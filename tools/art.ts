// Looks at the game's models one by one. `npx vite`, then open /tools/art.html#grunt
import * as THREE from 'three'
import { MODELS } from './models'
import { Kit, whole } from '../src/art/kit'
import { ink, inked, surf } from '../src/render/surface'

const r = new THREE.WebGLRenderer({ canvas: document.getElementById('c') as HTMLCanvasElement, antialias: true, preserveDrawingBuffer: true })
r.shadowMap.enabled = true; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.88
surf.uScreen.value.set(1200, 800)
// Clay comes fresh from the recipe, unless the address says ?carved: then it is what the game shows.
const q = new URLSearchParams(location.search); if (!q.has('carved')) Kit.carver = (_k, c) => whole(c.skin()); Kit.far = q.has('far')
const mat = inked()
const show = (name: string, turn = 0.6, zoom = 1, high = 0.35, lift = 0) => {
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(35, 1.5, 0.05, 500), model = MODELS[name](mat, ink)
  cam.layers.enable(1); scene.background = new THREE.Color(0x9fd0d8)
  const b = new THREE.Box3().setFromObject(model), mid = b.getCenter(new THREE.Vector3()), size = b.getSize(new THREE.Vector3()).length()
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ color: 0xd9b36c })); floor.rotation.x = -Math.PI / 2; floor.position.y = b.min.y; floor.receiveShadow = true
  const sun = new THREE.DirectionalLight(0xffe2b8, 3.4); sun.position.set(-size, size * 1.1, -size * 0.8).add(mid); sun.target.position.copy(mid); sun.castShadow = true; sun.shadow.mapSize.setScalar(2048); sun.shadow.normalBias = size * 0.004
  Object.assign(sun.shadow.camera, { left: -size, right: size, top: size, bottom: -size, near: 0.01, far: size * 5 })
  if (q.has('flat')) { scene.background = new THREE.Color(0x00ff00); floor.visible = false } // for cutting out
  const soft = q.get('soft'); if (soft) { scene.background = new THREE.Color(parseInt(soft, 16)); floor.visible = false; sun.intensity = 2.2; sun.position.set(-Math.sin(turn + 0.55), 0.75, -Math.cos(turn + 0.55)).multiplyScalar(size).add(mid) } // a portrait: light from the front, and a plain wall
  scene.add(model, floor, sun, sun.target, new THREE.HemisphereLight(0xc8e4ea, 0x8a6a48, soft ? 3.4 : 1.6))
  const d = (size * 1.25) / zoom; mid.y += lift; cam.position.set(-Math.sin(turn) * Math.cos(high) * d, Math.sin(high) * d, -Math.cos(turn) * Math.cos(high) * d).add(mid); cam.lookAt(mid)
  r.render(scene, cam)
  let tris = 0; model.traverse((o) => { if (o instanceof THREE.Mesh && o.name !== 'line') tris += (o.geometry.getIndex()?.count ?? o.geometry.getAttribute('position').count) / 3 }); return tris
}
Object.assign(window, { show, names: Object.keys(MODELS) })
if (location.hash) show(location.hash.slice(1))
