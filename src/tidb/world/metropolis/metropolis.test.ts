// SPDX-License-Identifier: Apache-2.0
// TiCity changes Copyright 2026 TiCity contributors.

import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'
import type { CityShell } from '../../engine/shell'
import type { TraceFlowPlayback } from '../../engine/trace-flows'
import { METROPOLIS } from '../layout'
import { buildMetropolis, createMetropolis, districts, landmarks } from './index'

const idle: TraceFlowPlayback = {
  phase: 'idle', currentIndex: -1, total: 0, event: null, eventProgress: 0, overallProgress: 0,
  elapsedMs: 0, durationMs: 0, motion: 'full', atEnd: false, looping: false, iteration: 0, holdProgress: 0,
}

// Exercise the real orbit controls and reflection pass without a DOM or WebGL context.
function panorama() {
  const doc = new EventTarget()
  const host = Object.assign(new EventTarget(), {
    style: {}, ownerDocument: doc, getRootNode: () => doc,
  }) as HTMLElement
  const scene = new THREE.Scene()
  const environment = new THREE.Texture()
  scene.environment = environment
  let target: THREE.WebGLRenderTarget | null = null
  const render = vi.fn((city: THREE.Scene) => {
    expect(city.getObjectByName('metropolis:water')?.visible).toBe(false)
    return target
  })
  const renderer = {
    render, getPixelRatio: () => 1, getRenderTarget: () => target,
    setRenderTarget(value: THREE.WebGLRenderTarget | null) { target = value },
  }
  const project = vi.fn()
  const view = createMetropolis({ scene, renderer } as unknown as CityShell, host, project)
  view.resize(1600, 900)
  view.update(0, idle, false)
  return { view, renderer, project, environment }
}

describe('metropolis', () => {
  it('keeps animated geometry finite and the full city within a single-pass budget', () => {
    const scene = new THREE.Scene()
    const city = buildMetropolis(scene)
    try {
      city.update(12.5)
      scene.updateMatrixWorld()
      let batches = 0, triangles = 0, points = 0
      scene.traverse(object => {
        if (!(object instanceof THREE.Mesh || object instanceof THREE.Points)) return
        const geometry: THREE.BufferGeometry = object.geometry
        const positions = geometry.attributes.position.count
        const label = object.name || object.parent?.name
        expect(object.matrixWorld.elements.every(Number.isFinite), label).toBe(true)
        for (const [name, attribute] of Object.entries(geometry.attributes)) {
          expect(attribute.array.every(Number.isFinite), `${label} ${name}`).toBe(true)
        }
        if (geometry.index) {
          expect(geometry.index.array.every(i => i < positions), label).toBe(true)
        }
        let count = geometry.index?.count ?? positions
        if (object instanceof THREE.InstancedMesh) {
          expect(object.instanceMatrix.array.every(Number.isFinite), label).toBe(true)
          count *= object.count
        }
        batches += Array.isArray(object.material) ? geometry.groups.length : 1
        if (object instanceof THREE.Points) points += count
        else triangles += count / 3
      })
      // Count all districts before frustum culling, including each vehicle and its lights.
      expect(batches).toBeLessThan(180)
      expect(triangles).toBeLessThan(600_000)
      expect(points).toBeLessThan(12_000)
    } finally {
      city.dispose(scene)
    }
  })

  it('keeps the focused districts clear of foreground buildings on a phone and large screen', () => {
    const { view } = panorama()
    const { camera } = view
    const ray = new THREE.Raycaster()
    try {
      view.freeze(true)
      view.scene.updateMatrixWorld()
      const city = view.scene.getObjectByName('metropolis:outer-city')!
      for (const [width, height] of [[360, 800], [1600, 900]]) {
        view.resize(width, height)
        for (const id of districts) {
          view.focus(id)
          expect(view.update(0.016, idle, true)).toBe(true)
          const target = new THREE.Vector3(...landmarks[id])
          const ndc = target.clone().project(camera)
          expect(Math.abs(ndc.x), id).toBeLessThan(0.99)
          expect(Math.abs(ndc.y), id).toBeLessThan(0.89)
          ray.setFromCamera(new THREE.Vector2(ndc.x, ndc.y), camera)
          ray.far = camera.position.distanceTo(target)
          expect(ray.intersectObject(city).length, id).toBe(0)
          expect(view.update(0.016, idle, true), id).toBe(false)
        }
      }
    } finally {
      view.dispose()
    }
  })

  it('keeps landmarks in view, caches reflections and honors reduced motion while focusing', () => {
    const { view, renderer, project } = panorama()
    const { scene, camera } = view
    try {
      scene.updateMatrixWorld()
      const skyline = scene.getObjectByName('metropolis:skyline')!
      const ray = new THREE.Raycaster()
      for (const id of districts) {
        const [x, , z] = METROPOLIS[id]
        expect(scene.getObjectByName('metropolis:' + id)?.position.toArray()).toEqual([x, 0, z])
        const anchor = new THREE.Vector3(...landmarks[id])
        const ndc = anchor.clone().project(camera)
        expect(ndc.toArray().every(n => Math.abs(n) <= 1), id).toBe(true)
        ray.setFromCamera(new THREE.Vector2(ndc.x, ndc.y), camera)
        ray.far = camera.position.distanceTo(anchor)
        expect(ray.intersectObject(skyline), id).toHaveLength(0)
      }
      const ferry = scene.getObjectByName('metropolis:harbour-ferry')!
      const start = ferry.position.clone()
      const traffic = scene.getObjectByName('metropolis:infrastructure')!.children
        .find(object => object instanceof THREE.InstancedMesh)!
      const vehicles = traffic.instanceMatrix
      const initial = vehicles.array.slice()
      view.update(0.25, idle, false)
      expect(ferry.position.equals(start)).toBe(false)
      expect(traffic.instanceMatrix).toBe(vehicles)
      expect(vehicles.array.some((n, i) => n !== initial[i])).toBe(true)
      expect(renderer.render).toHaveBeenCalledTimes(1)
      const paused = ferry.position.clone()
      const version = vehicles.version
      view.freeze(true)
      view.focus('tidb')
      view.update(0, idle, false)
      expect(view.orbit.target.x).toBeCloseTo(METROPOLIS.target[0])
      view.update(0, idle, true)
      expect(view.orbit.target.x).toBeCloseTo(METROPOLIS.tidb[0])
      expect(renderer.render).toHaveBeenCalledTimes(2)
      // OrbitControls can move the idle camera by ~1e-14 when recomputing its polar coordinates.
      for (let frame = 0; frame < 5; frame++) expect(view.update(0.016, idle, false)).toBe(false)
      expect(ferry.position).toEqual(paused)
      expect(vehicles.version).toBe(version)
      expect(renderer.render).toHaveBeenCalledTimes(2)
      expect(renderer.getRenderTarget()).toBeNull()
      expect(scene.getObjectByName('metropolis:water')?.visible).toBe(true)
      expect(project).toHaveBeenLastCalledWith(camera, idle)
    } finally {
      view.dispose()
    }
  })

  it('suspends the bay while inspecting a district and releases each machine on the way out', () => {
    const { view, renderer, environment } = panorama()
    const city = view.scene
    const camera = view.camera
    const initial = camera.position.clone()
    const ferry = city.getObjectByName('metropolis:harbour-ferry')!
    const before = ferry.position.clone()
    try {
      view.inspect('tikv')
      const raft = view.scene
      expect(raft.environment).toBe(environment)
      expect(view.pick(0, 0)).toBeNull()
      expect(view.update(.5, idle, false)).toBe(true)
      expect(view.interior?.phase).toBeGreaterThan(0)
      view.freeze(true)
      expect(view.update(.5, idle, false)).toBe(false)
      view.resize(800, 450)
      expect(view.update(.5, idle, false)).toBe(true)
      expect(view.update(.5, idle, false)).toBe(false)
      view.inspect('pd')
      expect(raft.children).toHaveLength(0)
      const clock = view.scene
      expect(view.update(.5, idle, false)).toBe(true)
      expect(renderer.render).toHaveBeenCalledTimes(1)
      expect(ferry.position).toEqual(before)
      view.focus(null)
      expect(view.scene).toBe(city)
      expect(clock.children).toHaveLength(0)
      expect(view.interior).toBeNull()
      expect(camera.view?.enabled).toBe(false)
      expect(view.update(.1, idle, false)).toBe(true)
      expect(camera.position.distanceTo(initial)).toBeLessThan(1e-6)
      expect(view.update(.1, idle, false)).toBe(false)
      view.inspect('tidb')
      const sql = view.scene
      view.dispose()
      expect(sql.children).toHaveLength(0)
      expect(city.children).toHaveLength(0)
    } finally {
      view.dispose()
    }
  })

  it('releases shared resources, instance buffers and the mirror once, preserving the shell environment', () => {
    const { view, renderer, environment } = panorama()
    const resources = new Set<THREE.Material | THREE.Texture | THREE.BufferGeometry | THREE.InstancedMesh>()
    view.scene.traverse(object => {
      if (!(object instanceof THREE.Mesh || object instanceof THREE.Points)) return
      if (object instanceof THREE.InstancedMesh) resources.add(object)
      resources.add(object.geometry)
      const materials: THREE.Material[] = Array.isArray(object.material) ? object.material : [object.material]
      for (const material of materials) {
        resources.add(material)
        for (const value of Object.values(material)) {
          if (value instanceof THREE.Texture) resources.add(value)
        }
        if (material instanceof THREE.ShaderMaterial) {
          for (const { value } of Object.values(material.uniforms)) {
            if (value instanceof THREE.Texture && !value.isRenderTargetTexture) resources.add(value)
          }
        }
      }
    })
    const mirror = renderer.render.mock.results[0].value as THREE.WebGLRenderTarget
    const release = [...resources, mirror].map(resource => vi.spyOn(resource, 'dispose'))
    const borrowed = vi.spyOn(environment, 'dispose')
    expect([...resources].some(r => r instanceof THREE.InstancedMesh)).toBe(true)
    view.dispose()
    view.dispose()
    expect(view.scene.children).toHaveLength(0)
    expect(view.scene.environment).toBeNull()
    expect(borrowed).not.toHaveBeenCalled()
    for (const dispose of release) expect(dispose).toHaveBeenCalledExactlyOnceWith()
  })
})
