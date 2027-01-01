// Draws the logo and the mark as SVG, from hand-cut letters. Usage: node tools/brand/logo.mjs
import { mkdirSync, writeFileSync } from 'node:fs'
export const C = { ink: '#17101a', paper: '#f4e7c5', gold: '#f7b92b', sun: '#ffd965', rust: '#d98a12', red: '#dc3520', blood: '#9c1f14', sea: '#2f9c95', deep: '#1c6a6b', foam: '#7fd0bf' }
/** One letter each: width, outline, and holes. Cut with a knife, not a compass: no two edges are quite parallel. */
const CUT = {
  W: [106, [[0, 2], [31, 0], [37, 54], [45, 16], [62, 14], [69, 55], [76, 1], [106, 0], [91, 99], [62, 101], [53, 58], [43, 100], [13, 101]]],
  R: [75, [[1, 1], [52, 0], [71, 15], [72, 43], [58, 57], [76, 100], [43, 101], [32, 66], [31, 100], [0, 99]], [[31, 24], [43, 23], [43, 41], [31, 42]]],
  I: [33, [[1, 0], [33, 1], [31, 34], [33, 100], [0, 101]]],
  T: [73, [[0, 1], [73, 0], [71, 28], [52, 29], [53, 101], [20, 100], [21, 29], [1, 28]]],
  E: [63, [[1, 0], [63, 1], [60, 26], [31, 27], [31, 38], [55, 37], [53, 61], [31, 62], [31, 74], [63, 73], [62, 101], [0, 100]]],
  F: [63, [[0, 1], [64, 0], [61, 27], [31, 27], [31, 42], [56, 41], [54, 66], [31, 67], [33, 100], [0, 101]]],
}
const path = (ps) => ps.map((p) => 'M' + p.map((q) => q.map((n) => +n.toFixed(1)).join(' ')).join('L') + 'Z').join('')
const put = (ch, x, y, s, turn = 0) => { const [, ...ps] = CUT[ch], c = Math.cos(turn), n = Math.sin(turn); return path(ps.map((p) => p.map(([a, b]) => [x + (a * c - b * n) * s, y + (a * n + b * c) * s]))) }
/** The struck planet: a printed world with a red line through it. Radius 50 about 0,0. */
const ROUND = [[-50, -4], [-45, -24], [-32, -40], [-13, -49], [8, -50], [28, -42], [42, -28], [50, -8], [49, 13], [40, 31], [24, 44], [5, 50], [-16, 47], [-34, 37], [-46, 20]]
const STRIKE = [[-74, 24], [-66, 12], [-70, 9], [60, -32], [74, -31], [69, -22], [76, -17], [-60, 27]]
export const planet = (k = '') => `
  <clipPath id="r${k}"><path d="${path([ROUND])}"/></clipPath>
  <path d="${path([ROUND])}" fill="${C.sea}"/>
  <g clip-path="url(#r${k})">
    <path d="M-60-60H20Q-22-30-24 4T-4 60H-60Z" fill="${C.foam}"/>
    <path d="M60-30Q34 34-30 60H60Z" fill="${C.deep}"/>
    <path d="M-44-22l16-10 14 4 10-8 12 6-6 12-16 2-8 12-14-2zM4 20l16-8 18 4 8 12-18 14-22-4-8-10z" fill="${C.gold}" stroke="${C.ink}" stroke-width="3" stroke-linejoin="round"/>
    <path d="M22-44l-4 10 8 6-4 10M30 34l-6-8" fill="none" stroke="${C.ink}" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"/>
    <path d="M30 2l14-10M28 12l20-14M30 22l18-12" stroke="${C.ink}" stroke-width="2" opacity=".55"/>
  </g>`
const strike = `<path d="${path([STRIKE])}" fill="${C.red}" stroke="${C.ink}" stroke-width="7" stroke-linejoin="round" paint-order="stroke"/><path d="M-58 19L62-20" stroke="${C.blood}" stroke-width="3.5" stroke-dasharray="46 5 22 4 60" fill="none"/>`
export const mark = (pad = '') => `<path d="${path([ROUND])}" fill="${C.ink}" stroke="${C.ink}" stroke-width="15" stroke-linejoin="round" transform="translate(3 4)"/><path d="${path([ROUND])}" fill="none" stroke="${C.ink}" stroke-width="13" stroke-linejoin="round"/>${planet(pad)}${strike}`

const top = [['W', 0, 3, 1, -0.02], ['R', 112, 0, 1, 0.01], ['I', 194, 2, 1, 0], ['T', 234, -1, 1, 0.015], ['E', 314, 1, 1, -0.01]]
const S = 1.56, low = [['F', 172, 112, S, -0.012], ['F', 276, 109, S, 0.012]]
const word = [...top, ...low].map((a) => put(...a)).join(''), O = `translate(84 191) scale(1.6)`
const silhouette = (d) => `<path d="${word}" stroke-width="23" fill-rule="nonzero" ${d}/><g transform="${O}"><path d="${path([ROUND])}" stroke-width="12.5" ${d}/></g>`
// Light from the upper left: every letter has a bright top and a dark foot, cut on a slant.
const shade = (id, y, h) => `<path clip-path="url(#${id})" d="M-20 ${y + h * 0.66}L400 ${y + h * 0.5}V${y + h + 10}H-20Z" fill="${C.rust}"/><path clip-path="url(#${id})" d="M-20 ${y - 10}H400V${y + h * 0.1}L-20 ${y + h * 0.17}Z" fill="${C.sun}"/>`
const nick = 'M20 22l9 14M26 20l7 10M128 78l-5 12M206 60l12 8M207 67l9 6M262 62l10 10M330 84l14 4M196 238l10 12M202 234l8 10M214 130l16 6M296 212l10 16M318 126l18 5M322 133l12 3'
export const logo = `
  <g stroke="${C.ink}" fill="${C.ink}" stroke-linejoin="round" transform="rotate(-4)">
    <g transform="translate(9 11)">${silhouette('')}</g><g transform="translate(5 6)">${silhouette('')}</g>${silhouette('')}
  </g>
  <g transform="rotate(-4)">
    <clipPath id="t"><path clip-rule="evenodd" d="${top.map((a) => put(...a)).join('')}"/></clipPath><clipPath id="b"><path clip-rule="evenodd" d="${low.map((a) => put(...a)).join('')}"/></clipPath>
    <path d="${word}" fill="${C.gold}" fill-rule="evenodd"/>${shade('t', 0, 100)}${shade('b', 110, 156)}
    <path d="${nick}" stroke="${C.ink}" stroke-width="3" stroke-linecap="round" fill="none"/>
    <g transform="${O}">${planet('o')}${strike}</g>
  </g>`
const svg = (box, body, more = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}"${more}>${body.replace(/\n\s*/g, '')}</svg>\n`
export const LOGO = svg('-50 -42 458 336', logo, ' role="img" aria-label="Write-Off"')
export const MARK = svg('-82 -66 168 136', mark('m'), ' role="img" aria-label="Write-Off mark"')
export const ICON = svg('-90 -90 180 180', `<path d="M-90-90H90V90H-90Z" fill="${C.gold}"/><path d="M-90 30L90-34V90H-90Z" fill="#eca51c"/><g transform="scale(1.12)">${mark('i')}</g>`)
if (import.meta.url === `file://${process.argv[1]}`) { mkdirSync('brand', { recursive: true }); mkdirSync('src/ui/brand', { recursive: true }); for (const [n, s] of Object.entries({ logo: LOGO, mark: MARK, icon: ICON })) { writeFileSync(`brand/${n}.svg`, s); writeFileSync(`src/ui/brand/${n}.svg`, s) } }
