// SPDX-License-Identifier: Apache-2.0
// TiCity changes Copyright 2026 TiCity contributors.

import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'
import { districts } from '..'
import { createInterior } from './index'

// Compare the active transforms, not buffer slots left over from a previous frame.
function pose(scene: THREE.Scene): string {
  scene.updateMatrixWorld()
  const parts: string[] = []
  scene.traverseVisible(object => {
    if (!(object instanceof THREE.Mesh)) return
    const values = [...object.matrixWorld.elements]
    if (object instanceof THREE.InstancedMesh) {
      for (const attribute of [object.instanceMatrix, object.instanceColor]) {
        if (!attribute) continue
        expect(object.count).toBeLessThanOrEqual(attribute.count)
        values.push(...attribute.array.subarray(0, object.count * attribute.itemSize))
      }
    }
    expect(values.every(Number.isFinite)).toBe(true)
    parts.push(values.join(','))
  })
  return parts.sort().join('|')
}

describe('metropolis interiors', () => {
  it('builds five distinct machines with four separate callouts and bounded geometry', () => {
    expect(new Set(districts)).toEqual(new Set(['tiproxy', 'tidb', 'pd', 'tikv', 'tiflash']))
    const poses = new Set<string>()
    const camera = new THREE.PerspectiveCamera()
    for (const district of districts) {
      const view = createInterior(district, null)
      try {
        expect(view.district).toBe(district)
        expect(view.points).toHaveLength(4)
        const pins = view.points.map(p => p.toArray())
        expect(pins.flat().every(Number.isFinite)).toBe(true)
        expect(new Set(pins.map(p => p.join(','))).size).toBe(4)
        view.seek(1)
        view.update(camera, 0)
        poses.add(pose(view.scene))
        let batches = 0, triangles = 0
        view.scene.traverse(object => {
          if (!(object instanceof THREE.Mesh)) return
          const geometry: THREE.BufferGeometry = object.geometry
          for (const [name, attribute] of Object.entries(geometry.attributes)) {
            expect(attribute.array.every(Number.isFinite), `${district} ${name}`).toBe(true)
          }
          const positions = geometry.attributes.position.count
          if (geometry.index) expect(geometry.index.array.every(i => i < positions)).toBe(true)
          // Budget for every allocated instance, even on a quiet step of the animation.
          const capacity = object instanceof THREE.InstancedMesh ? object.instanceMatrix.count : 1
          triangles += (geometry.index?.count ?? positions) * capacity / 3
          batches += Array.isArray(object.material) ? geometry.groups.length : 1
        })
        expect(batches, district).toBeLessThan(64)
        expect(triangles, district).toBeLessThan(70_000)
      } finally {
        view.dispose()
      }
    }
    expect(poses.size).toBe(5)
  })

  it.each(districts)('%s reconstructs every pose on backward seek and loops from the last stop', district => {
    const view = createInterior(district, null)
    const camera = new THREE.PerspectiveCamera()
    try {
      function at(step: number) {
        view.seek(step)
        expect(view.update(camera, 0)).toBe(true)
        expect(Math.floor(view.phase)).toBe(step)
        return pose(view.scene)
      }
      const forward = [0, 1, 2, 3].map(at)
      expect(new Set(forward).size).toBe(4)
      expect(view.update(camera, 3.6)).toBe(true)
      expect(Math.floor(view.phase)).toBe(0)
      for (const step of [3, 2, 1, 0]) {
        expect(at(step) === forward[step], `step ${step}`).toBe(true)
      }
      const paused = view.phase
      for (const invalid of [-1, 4, 1.5, NaN]) view.seek(invalid)
      expect(view.update(camera, 0)).toBe(false)
      camera.position.x += 5
      camera.updateMatrixWorld()
      expect(view.update(camera, 0)).toBe(true)
      expect(view.update(camera, 0)).toBe(false)
      camera.aspect = 16 / 9
      camera.updateProjectionMatrix()
      expect(view.update(camera, 0)).toBe(true)
      expect(view.update(camera, 0)).toBe(false)
      expect(view.phase).toBe(paused)
      expect(pose(view.scene) === forward[0]).toBe(true)
    } finally {
      view.dispose()
    }
  })

  it.each(districts)('%s releases its shared resources once and leaves the environment to the caller', district => {
    const environment = new THREE.Texture()
    const borrowed = vi.fn()
    environment.addEventListener('dispose', borrowed)
    const view = createInterior(district, environment)
    expect(view.scene.environment).toBe(environment)
    expect(view.update(new THREE.PerspectiveCamera(), 0)).toBe(true)
    const owned = new Set<THREE.BufferGeometry | THREE.Material | THREE.Texture | THREE.InstancedMesh>()
    view.scene.traverse(object => {
      if (!(object instanceof THREE.Mesh)) return
      if (object instanceof THREE.InstancedMesh) owned.add(object)
      owned.add(object.geometry)
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
        owned.add(material)
        for (const value of Object.values(material)) {
          if (value instanceof THREE.Texture) owned.add(value)
        }
      }
    })
    const releases = [...owned].map(resource => vi.spyOn(resource, 'dispose'))
    view.dispose()
    expect(view.scene.children).toHaveLength(0)
    expect(view.scene.environment).toBeNull()
    expect(borrowed).not.toHaveBeenCalled()
    for (const release of releases) expect(release).toHaveBeenCalledTimes(1)
    environment.dispose()
  })
})
