import * as THREE from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'
import { leaves } from '../art/leaves'
import { CARD, fades, inked, WIND } from './surface'

/**
 * Far off, a tree is a flat picture of itself that always turns to you: two triangles instead of hundreds, and one look at each pixel instead of many.
 * The pictures are taken once per planet, from eight sides, each with its colours (as square roots) and with the way every spot faces, so the sun still lights them
 * from the right side. Between two sides they melt into each other, and so do the picture and the real tree where one takes over from the other.
 */
const SIDES = 8, TILE = 128, FINE = 512, EDGE = 0.94
const pose = /* glsl */ `#include <common>\n attribute vec4 aFin; attribute vec3 aOut; varying vec3 vCard, vTone; varying vec2 vRest; varying vec3 vWay;`
const taker = (facing: boolean) => new THREE.ShaderMaterial({
  side: THREE.DoubleSide, vertexColors: true, uniforms: { uLeaves: { value: leaves } },
  vertexShader: `${pose} void main() { vCard = vec3(uv, aFin.x); vTone = color.rgb * color.rgb; vRest = vec2(aOut.z * 0.5 + 0.5, 0.0); vWay = mat3(viewMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
  // Everything is times its cover, or the emptiness round the leaves would darken their edges when the picture is made smaller.
  fragmentShader: `${CARD} varying vec3 vCard, vTone; varying vec2 vRest; varying vec3 vWay; void main() {
    float there; vec4 s = card(vCard.xy, floor(vCard.z + 0.5), there); bool leafy = vCard.z > 7.5; if (leafy && there < 0.5) discard;
    vec3 c = vTone; if (leafy) { c *= (0.35 + 1.3 * s.r) * (1.0 + vec3(0.55, 0.12, -0.35) * (s.g - 0.5)) * mix(0.6, 1.0, vRest.x); c = mix(c, vec3(0.1, 0.07, 0.045) * (0.5 + s.r), s.b * 0.85); } else c *= 0.95;
    gl_FragColor = vec4(${facing ? 'normalize(vWay) * 0.5 + 0.5' : 'sqrt(clamp(c, 0.0, 1.0))'}, 1.0); }`,
})

/** The pictures of a few plants, and the cards that wear them. */
export class StandIns {
  private colour: THREE.WebGLRenderTarget; private facing: THREE.WebGLRenderTarget
  private u = { uColour: { value: null as THREE.Texture | null }, uFacing: { value: null as THREE.Texture | null }, uRows: { value: 1 } }
  readonly material: THREE.Material
  constructor(rows: number) {
    const make = (size: number) => new THREE.WebGLRenderTarget(SIDES * size, rows * size, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter })
    this.colour = make(TILE); this.facing = make(TILE / 2); this.u.uColour.value = this.colour.texture; this.u.uFacing.value = this.facing.texture; this.u.uRows.value = rows
    this.material = this.dress()
  }
  /** `geo` is the tree, `row` its place in the picture. Gives back the card for it. */
  take(renderer: THREE.WebGLRenderer, geo: THREE.BufferGeometry, row: number, reach: number) {
    const ball = geo.boundingSphere!, half = Math.max(0.5, ball.radius), mid = ball.center.y, scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-half / EDGE, half / EDGE, half / EDGE, -half / EDGE, 0.01, half * 6)
    const mesh = new THREE.Mesh(geo); mesh.frustumCulled = false; scene.add(mesh); const old = renderer.getRenderTarget(), auto = renderer.autoClear, clear = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha(), shadows = renderer.shadowMap.enabled
    // First large and sharp, then four by four pixels (or eight by eight) become one.
    const big = new THREE.WebGLRenderTarget(FINE, FINE, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), shrink = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: { uBig: { value: big.texture }, uStep: { value: 2 } }, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'uniform sampler2D uBig; uniform float uStep; varying vec2 vUv; void main() { gl_FragColor = textureLod(uBig, vUv, uStep); }',
    }))
    renderer.shadowMap.enabled = false; renderer.autoClear = false; renderer.setClearColor(0, 0)
    for (const [to, size, facing] of [[this.colour, TILE, false], [this.facing, TILE / 2, true]] as const) {
      const m = (mesh.material = taker(facing)); to.scissorTest = true
      for (let i = 0; i < SIDES; i++) {
        const a = (i / SIDES) * Math.PI * 2; cam.position.set(Math.sin(a) * half * 3, mid, Math.cos(a) * half * 3); cam.up.set(0, 1, 0); cam.lookAt(0, mid, 0); cam.updateMatrixWorld()
        renderer.setRenderTarget(big); renderer.clear(); renderer.render(scene, cam)
        to.viewport.set(i * size, row * size, size, size); to.scissor.copy(to.viewport); (shrink.material as THREE.ShaderMaterial).uniforms.uStep.value = Math.log2(FINE / size); renderer.setRenderTarget(to); shrink.render(renderer)
      }
      to.scissorTest = false; to.viewport.set(0, 0, to.width, to.height); m.dispose()
    }
    big.dispose(); shrink.material.dispose(); shrink.dispose(); renderer.setRenderTarget(old); renderer.autoClear = auto; renderer.setClearColor(clear, alpha); renderer.shadowMap.enabled = shadows
    const g = new THREE.BufferGeometry(), four = (name: string, k: number, v: number[]) => g.setAttribute(name, new THREE.Float32BufferAttribute(Array.from({ length: 4 }, () => v).flat(), k))
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); four('normal', 3, [0, 0, 1]); four('color', 3, [1, 1, 1]); four('uv', 2, [0, 0]); four('aFin', 4, [5, 0, 217, 16]); four('aTile', 3, [row, half / EDGE, mid])
    fades(g, reach, 1); g.boundingSphere = ball.clone(); g.userData.flat = this.material; return g
  }
  private dress() {
    const m = inked({}, { side: THREE.DoubleSide, alphaToCoverage: true }), before = m.onBeforeCompile
    m.stencilWrite = true; m.stencilRef = 1; m.stencilZPass = THREE.ReplaceStencilOp // plants get no ink (see grown)
    m.onBeforeCompile = (s, r) => {
      before.call(m, s, r); Object.assign(s.uniforms, this.u)
      s.vertexShader = s.vertexShader.replace('attribute vec4 aFin;', `attribute vec4 aFin; attribute vec3 aTile; varying vec4 vTile; varying vec2 vPart; varying float vOff; varying mat3 vFrame;${WIND}`).replace('#include <begin_vertex>', `#include <begin_vertex>
        { mat4 M = instanceMatrix; vec3 root = M[3].xyz, X = normalize(M[0].xyz), Y = normalize(M[1].xyz), Z = normalize(M[2].xyz), v = cameraPosition - modelMatrix[3].xyz - root; vOff = length(v);
          vec3 f = normalize(v - Y * dot(v, Y)), side = cross(Y, f); float turn = atan(dot(f, X), dot(f, Z)) / 6.2831853 * ${SIDES}.0 + ${SIDES}.0, k = floor(turn);
          transformed = vec3(dot(side, X), 0.0, dot(side, Z)) * position.x * aTile.y + vec3(0.0, aTile.z + position.y * aTile.y, 0.0);
          transformed = sway(transformed, vec3(0.0)); // it leans in the same wind
          vPart = vec2(turn - k, aTile.x); vTile = vec4(position.xy * 0.5 + 0.5, mod(k, ${SIDES}.0), mod(k + 1.0, ${SIDES}.0)); vFrame = mat3(viewMatrix) * mat3(side, Y, f); }`)
      s.fragmentShader = s.fragmentShader.replace('varying vec4 vFin;', `varying vec4 vFin; varying vec4 vTile; varying vec2 vPart; varying float vOff; varying mat3 vFrame; uniform sampler2D uColour, uFacing; uniform float uRows; uniform vec2 uSwap;
          vec4 look(sampler2D t, float k) { return texture(t, vec2((k + vTile.x) / ${SIDES}.0, (vPart.y + vTile.y) / uRows)); }`)
        .replace('#include <alphatest_fragment>', `{ vec4 c = mix(look(uColour, vTile.z), look(uColour, vTile.w), smoothstep(0.25, 0.75, vPart.x)); vec2 px = vec2(dFdx(vTile.x), dFdy(vTile.y)) * ${TILE}.0; float there = c.a * (1.0 + 0.25 * max(0.0, log2(max(length(px), 1.0))));
          float a = smoothstep(0.12, 0.88, there), melt = smoothstep(uSwap.x, uSwap.y, vOff), grit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          if (a < 0.12 || grit >= melt) discard;
          c.rgb /= max(c.a, 0.02); vec2 by = lumps(vSpot / 9.0); diffuseColor = vec4(c.rgb * c.rgb * (1.0 + vec3(0.55, 0.12, -0.35) * by.r * 0.5) * (1.0 + 0.25 * by.g), a); inkHere = 0.0; hollow = 1.0; grime = by.r; }
        #include <alphatest_fragment>`)
        .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
          { vec4 n = mix(look(uFacing, vTile.z), look(uFacing, vTile.w), smoothstep(0.25, 0.75, vPart.x)); normal = normalize(vFrame * (n.rgb / max(n.a, 0.02) * 2.0 - 1.0) + 1e-5); }`)
    }
    const key = m.customProgramCacheKey; m.customProgramCacheKey = () => 'standin' + key(); return m
  }
  dispose() { this.colour.dispose(); this.facing.dispose(); this.material.dispose() }
}
