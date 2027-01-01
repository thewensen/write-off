import { expect, test } from 'vitest'
import * as THREE from 'three'
import { v3 } from '../src/core/math'
import { makeRng } from '../src/core/rng'
import { PLANETS } from '../src/data/planets'
import { Sight, sunk } from '../src/render/cull'
import { Planet } from '../src/world/planet'

const rng = makeRng('cull'), any = () => v3(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize()

test('nothing hidden by the curve of the planet could have been seen', () => {
  const planet = new Planet(PLANETS[0]), sea = planet.def.radius + planet.def.sea; let hidden = 0
  for (let i = 0; i < 6000; i++) {
    const a = any(), eye = a.clone().multiplyScalar(planet.ground(a) + 1.7 + (i % 3 ? 0 : rng() * 200)), b = a.clone().addScaledVector(any(), rng() * 1.4).normalize(), r = 1 + rng() * 12, at = b.multiplyScalar(planet.ground(b))
    if (!sunk(eye, at, r, sea)) continue
    hidden++
    const top = at.clone().addScaledVector(any(), r), to = top.clone().sub(eye), far = to.length(); to.divideScalar(far)
    // The straight line there has to go through the ball under the water level.
    const near = Math.max(0, Math.min(far, -eye.dot(to))); expect(eye.clone().addScaledVector(to, near).length()).toBeLessThan(sea + 0.01)
  }
  expect(hidden).toBeGreaterThan(1000)
})

test('every copy on screen is drawn, also between two updates of the lists', () => {
  const cam = new THREE.PerspectiveCamera(80, 844 / 390, 0.1, 5000), sight = new Sight(), view = new THREE.Frustum(), center = v3(300, -50, 900); let on = 0, off = 0
  cam.position.copy(center).add(v3(0, 610, 0))
  for (let i = 0; i < 1500; i++) {
    if (i % 40 === 0) cam.quaternion.setFromUnitVectors(v3(0, 0, -1), any())
    cam.rotateY((rng() - 0.5) * 0.03); cam.rotateX((rng() - 0.5) * 0.02); cam.rotateZ((rng() - 0.5) * 0.03); cam.position.add(any().multiplyScalar(0.15)); cam.updateMatrixWorld()
    sight.aim(cam, center, null, null)
    view.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse))
    for (let k = 0; k < 12; k++) {
      const world = new THREE.Sphere(cam.position.clone().addScaledVector(any(), 1 + rng() * 150), 0.2 + rng() * 4), local = new THREE.Sphere(world.center.clone().sub(center), world.radius)
      if (view.intersectsSphere(world)) { on++; expect(sight.sees(local)).toBe(3) } else if (!sight.sees(local)) off++
    }
  }
  expect(on).toBeGreaterThan(1000); expect(off).toBeGreaterThan(5000)
})
