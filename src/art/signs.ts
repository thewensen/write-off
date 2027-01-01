import * as THREE from 'three'
import { letGo, letGoOf } from '../render/memory'
import { makeRng } from '../core/rng'

/** Everything with words on it: signs, stencils and posters, painted once onto a single sheet. */
const S = 1024
type Rect = [number, number, number, number]
const AT: Record<string, Rect> = {
  total: [0, 0, 512, 160], denied: [512, 0, 512, 160], claims: [0, 160, 1024, 144], fragile: [0, 304, 256, 256], wanted: [256, 304, 256, 352], dog: [512, 304, 256, 352],
  pad: [768, 304, 256, 256], ship: [0, 656, 512, 128], arrow: [512, 656, 256, 128], keep: [768, 560, 256, 224], memorial: [0, 784, 768, 160], form: [0, 560, 256, 96], skull: [768, 784, 256, 240], pols: [0, 944, 256, 80], repairs: [256, 944, 256, 80], street: [512, 944, 256, 80],
}
export type Sign = 'total' | 'denied' | 'claims' | 'fragile' | 'wanted' | 'dog' | 'pad' | 'ship' | 'arrow' | 'keep' | 'memorial' | 'form' | 'skull' | 'pols' | 'repairs' | 'street'

function sheet() {
  const c = document.createElement('canvas'); c.width = c.height = S
  const g = c.getContext('2d')!, r = makeRng('signs'), FONT = 'Strike, "Avenir Next Condensed", "HelveticaNeue-CondensedBlack", Impact, "Arial Narrow", sans-serif'
  const on = (n: string, draw: (w: number, h: number) => void) => { const [x, y, w, h] = AT[n]; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); draw(w, h); g.restore() }
  /** Words squeezed to fit a width. */
  const say = (t: string, x: number, y: number, size: number, wide: number, color: string, tilt = 0) => { g.save(); g.translate(x, y); g.rotate(tilt); g.font = `900 ${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = color; const m = g.measureText(t).width; g.scale(Math.min(1.25, wide / m), 1); g.fillText(t, 0, 0); g.restore() }
  /** A board with a rough edge and an inked rim. */
  const board = (w: number, h: number, fill: string, rim = '#17101a', m = 10) => {
    g.beginPath(); const n = 7
    for (let e = 0; e < 4; e++) for (let i = 0; i < n; i++) { const k = i / n, j = () => (r() - 0.5) * 7, [x, y] = [[m + k * (w - 2 * m), m], [w - m, m + k * (h - 2 * m)], [w - m - k * (w - 2 * m), h - m], [m, h - m - k * (h - 2 * m)]][e]; g[e + i ? 'lineTo' : 'moveTo'](x + j(), y + j()) }
    g.closePath(); g.fillStyle = fill; g.fill(); g.lineWidth = 8; g.strokeStyle = rim; g.stroke()
  }
  const wear = (w: number, h: number, n = 60) => { g.globalCompositeOperation = 'source-atop'; for (let i = 0; i < n; i++) { g.strokeStyle = `rgba(23,16,26,${0.25 + r() * 0.5})`; g.lineWidth = 1 + r() * 2.5; const x = r() * w, y = r() * h, l = 6 + r() * 26; g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y - l * 0.8); g.stroke() } g.globalCompositeOperation = 'source-over' }
  /** Stencil paint: chips are cut right through it. */
  const chip = (w: number, h: number, n = 90) => { g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < n; i++) { g.beginPath(); g.ellipse(r() * w, r() * h, 1 + r() * 7, 1 + r() * 3, r() * 3, 0, 7); g.fill() } g.globalCompositeOperation = 'source-over' }
  const hound = (x: number, y: number, s: number, color: string) => { // Biscuit, sitting
    g.save(); g.translate(x, y); g.scale(s, s); g.fillStyle = color; g.strokeStyle = '#17101a'; g.lineWidth = 5; g.lineJoin = 'round'
    g.beginPath(); g.moveTo(-34, 60); g.quadraticCurveTo(-42, 0, -14, -18); g.quadraticCurveTo(-34, -30, -28, -56); g.quadraticCurveTo(-20, -76, 8, -74); g.lineTo(46, -58); g.quadraticCurveTo(56, -44, 36, -40); g.lineTo(18, -34); g.quadraticCurveTo(22, 0, 24, 60); g.closePath(); g.fill(); g.stroke()
    g.beginPath(); g.moveTo(-24, -66); g.quadraticCurveTo(-52, -52, -40, -20); g.quadraticCurveTo(-22, -28, -14, -58); g.closePath(); g.fill(); g.stroke()
    g.beginPath(); g.moveTo(-34, 56); g.quadraticCurveTo(-72, 50, -62, 20); g.stroke(); g.fillStyle = '#17101a'; g.beginPath(); g.arc(8, -56, 5, 0, 7); g.arc(48, -54, 6, 0, 7); g.fill(); g.restore()
  }
  on('total', (w, h) => { g.lineWidth = 12; g.strokeStyle = '#c22a1e'; g.strokeRect(18, 18, w - 36, h - 36); say('TOTAL LOSS', w / 2, h / 2 + 6, 118, w - 70, '#c22a1e'); chip(w, h) })
  on('denied', (w, h) => { board(w, h, '#c8341f'); say('CLAIM DENIED', w / 2, h / 2 + 4, 104, w - 70, '#fff3d6', -0.02); wear(w, h) })
  on('claims', (w, h) => { board(w, h, '#f2e3b8'); say('CLAIMS OFFICE', w * 0.4, h / 2 + 4, 92, w * 0.66, '#231a20'); board(0, 0, '#000'); g.save(); g.translate(w * 0.76, 24); g.rotate(0.04); g.fillStyle = '#c8341f'; g.fillRect(0, 0, 210, 92); say('CLOSED', 105, 49, 64, 180, '#fff3d6'); g.restore(); wear(w, h, 110) })
  on('fragile', (w, h) => { say('NOT', w / 2, 62, 90, 180, '#1b1418'); say('FRAGILE', w / 2, 138, 84, 226, '#1b1418'); say('(ANY MORE)', w / 2, 206, 52, 200, '#1b1418'); chip(w, h, 70) })
  on('wanted', (w, h) => { board(w, h, '#efdcae', '#17101a', 14); say('MISSING', w / 2, 56, 62, 190, '#231a20'); g.fillStyle = '#d3b77e'; g.fillRect(44, 88, w - 88, 150); g.strokeStyle = '#17101a'; g.lineWidth = 5; g.strokeRect(44, 88, w - 88, 150); say('?', w / 2, 168, 140, 90, '#231a20'); say('MY LEGS', w / 2, 266, 44, 170, '#231a20'); say('REWARD: LEGS', w / 2, 308, 34, 180, '#c8341f'); wear(w, h, 40) })
  on('dog', (w, h) => { board(w, h, '#57a7a0', '#17101a', 14); say('GOOD BOY', w / 2, 52, 56, 200, '#fff3d6'); hound(w / 2 - 4, 188, 1.5, '#d98a3c'); say('EST. FOREVER', w / 2, 314, 36, 180, '#231a20'); wear(w, h, 40) })
  on('pad', (w, h) => { g.lineWidth = 16; g.strokeStyle = '#f2e3b8'; g.beginPath(); g.arc(w / 2, h / 2, 112, 0, 7); g.stroke(); say('12', w / 2, h / 2 + 6, 170, 170, '#f2e3b8'); chip(w, h, 130) })
  on('ship', (w, h) => { say('ACT OF GOD', w / 2, h / 2, 104, w - 40, '#231a20', -0.03); chip(w, h, 60) })
  on('arrow', (w, h) => { board(w, h, '#efb52f'); g.fillStyle = '#17101a'; g.beginPath(); g.moveTo(34, 48); g.lineTo(150, 48); g.lineTo(150, 24); g.lineTo(224, 64); g.lineTo(150, 104); g.lineTo(150, 80); g.lineTo(34, 80); g.fill(); wear(w, h, 30) })
  on('keep', (w, h) => { board(w, h, '#efb52f'); say('KEEP OUT', w / 2, 62, 66, 210, '#17101a'); say('YOU ARE', w / 2, 122, 48, 180, '#17101a'); say('LEGALLY DEAD', w / 2, 172, 48, 206, '#c8341f'); wear(w, h, 40) })
  on('memorial', (w, h) => { board(w, h, '#caa24a'); say('BISCUIT', w / 2, 58, 82, w * 0.62, '#2a1d12'); say('HE FETCHED EVERY STICK BUT ONE', w / 2, 120, 38, w * 0.82, '#2a1d12'); wear(w, h, 70) })
  on('form', (w, h) => { board(w, h, '#f5ecd2', '#17101a', 8); g.fillStyle = '#231a20'; for (let i = 0; i < 4; i++) g.fillRect(28, 22 + i * 15, 120 + r() * 80, 5); say('VOID', 178, 56, 44, 90, '#c8341f', -0.3) })
  on('skull', (w, h) => { g.strokeStyle = '#1b1418'; g.lineWidth = 14; g.lineCap = 'round'; g.beginPath(); g.moveTo(60, 40); g.lineTo(196, 190); g.moveTo(196, 40); g.lineTo(60, 190); g.stroke(); say('WRITTEN OFF', w / 2, 116, 56, 236, '#c22a1e', -0.08); chip(w, h, 60) })
  on('pols', (w, h) => { board(w, h, '#7c2f22', '#17101a', 6); say('POL’S', w * 0.3, h / 2 + 3, 54, 120, '#f0dfb4', -0.02); say('GOODS & REGRETS', w * 0.74, h / 2 + 3, 24, 108, '#e0b04a'); wear(w, h, 40) })
  on('repairs', (w, h) => { board(w, h, '#b9a878', '#17101a', 6); say('REPAIRS', w / 2, h / 2 + 3, 56, 200, '#231a20', 0.01); wear(w, h, 50) })
  on('street', (w, h) => { board(w, h, '#2f4f4a', '#17101a', 6); say('LONG STREET', w / 2, h / 2 + 3, 46, 212, '#efe4c4'); wear(w, h, 30) })
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4
  return letGoOf(t)
}

let made: THREE.MeshStandardMaterial | null = null
const material = () => (made ??= new THREE.MeshStandardMaterial({ map: sheet(), alphaTest: 0.5, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }))

/** Collects signs and turns them into one mesh. */
export class Signs {
  private pos: number[] = []; private nor: number[] = []; private uv: number[] = []; private m = new THREE.Matrix4()
  /** Following signs are placed inside this frame. */
  frame(m: THREE.Matrix4) { this.m.copy(m); return this }
  /** Centre, width in metres, and rotation. Unrotated, it is read by someone looking along -z. */
  put(n: Sign, at: [number, number, number], wide: number, rot: [number, number, number] = [0, 0, 0]) {
    const [x, y, w, h] = AT[n], H = (wide * h) / w, m = this.m.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot, 'YXZ')), new THREE.Vector3(1, 1, 1))), v = new THREE.Vector3(), nn = new THREE.Vector3(0, 0, 1).transformDirection(m)
    for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { v.set((a - 0.5) * wide, (b - 0.5) * H, 0).applyMatrix4(m); this.pos.push(v.x, v.y, v.z); this.nor.push(nn.x, nn.y, nn.z); this.uv.push((x + a * w) / S, 1 - (y + (1 - b) * h) / S) }
    return this
  }
  done() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    const m = new THREE.Mesh(letGo(g), material()); m.receiveShadow = true
    return m
  }
}
