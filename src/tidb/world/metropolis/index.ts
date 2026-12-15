// SPDX-License-Identifier: Apache-2.0

import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { CityShell, Panorama } from '../../engine/shell'
import type { TraceFlowPlayback } from '../../engine/trace-flows'
import { METROPOLIS as plan } from '../layout'
import { createFabricator, type MetroKit, type XYZ } from './kit'
import { atmosphere, createBay } from './bay'
import { buildSkyline } from './skyline'
import { buildAnalytics } from './analytics'
import { buildDriver } from './driver'
import { buildSql, SQL_CROWNS } from './sql'
import { buildStorage, STORAGE_DECKS } from './storage'
import { buildGateway } from './gateway'
import { buildBridges } from './bridges'
import { buildVessels } from './vessels'
import { createInterior, type Interior } from './interiors'

export const districts = ['tidb', 'pd', 'tikv', 'tiflash', 'tiproxy'] as const
export type District = typeof districts[number]

function offset(id: District, [x, y, z]: XYZ): XYZ {
  return [plan[id][0] + x, y, plan[id][2] + z]
}
export const crowns = SQL_CROWNS.map(xyz => offset('tidb', xyz))
export const groups = STORAGE_DECKS.map(([x, y, z]) => offset('tikv', [x, y + 12, z]))
export const landmarks: Record<District, XYZ> = {
  pd: offset('pd', [0, 119, 0]),
  tidb: crowns[1],
  tikv: offset('tikv', [0, 14, 0]),
  tiflash: offset('tiflash', [0, 33, 0]),
  tiproxy: offset('tiproxy', [0, 25, 0]),
}

// PD links indicate clock and placement metadata only. Their atmospheric
// accents run independently of the playback cursor. No SQL payload traverses PD.
function scheduling(kit: MetroKit) {
  const center = landmarks.pd
  const endpoints = [landmarks.tiflash, ...crowns, landmarks.tikv]
  const beam = (opacity: number) => new THREE.MeshBasicMaterial({
    color: 0x6ae5ff, blending: THREE.AdditiveBlending, transparent: true, opacity, depthWrite: false,
  })
  const core = beam(.76), haze = beam(.125), air = beam(.043)
  for (const end of endpoints) {
    kit.beam(core, center, end, .24, 6)
    kit.beam(haze, center, end, .65, 6)
    kit.beam(air, center, end, 1.57, 6)
    kit.glow(end, 23, 0x49ddff, .95)
    kit.glow(end, 8, 0xcbf9ff, 1.35)
  }
  const spark = new THREE.InstancedMesh(new THREE.SphereGeometry(.21, 7, 5), kit.mat('ice'), endpoints.length * 3)
  spark.frustumCulled = false
  const start = new THREE.Vector3(...center)
  const pose = new THREE.Object3D()
  pose.scale.set(1.1, 1.1, 12)
  const points = endpoints.map(x => new THREE.Vector3(...x))
  kit.root.add(spark)
  kit.animate(time => {
    for (let i = 0; i < spark.count; i++) {
      const to = points[i % points.length]
      pose.position.lerpVectors(start, to, (time * .102 + i * .376 + .16) % 1)
      pose.lookAt(to)
      pose.updateMatrix()
      spark.setMatrixAt(i, pose.matrix)
    }
    spark.instanceMatrix.needsUpdate = true
  })
}

export function buildMetropolis(scene: THREE.Scene) {
  const factory = createFabricator()
  const add = (id: string, build: (k: MetroKit) => void, at: XYZ = [0, 0, 0]) => {
    scene.add(factory.district(id, [at[0], 0, at[2]], build))
  }
  try {
    add('skyline', buildSkyline)
    add('pd', buildDriver, plan.pd)
    add('tidb', buildSql, plan.tidb)
    add('tiflash', buildAnalytics, plan.tiflash)
    add('tikv', buildStorage, plan.tikv)
    add('tiproxy', buildGateway, plan.tiproxy)
    add('infrastructure', buildBridges)
    add('vessels', buildVessels)
    add('metadata', scheduling)
    scene.add(atmosphere())
    scene.fog = new THREE.FogExp2(0x5a6c80, .00126)
    const fill = new THREE.HemisphereLight(0xc7e0ff, 0x44516b, .84)
    const sun = new THREE.DirectionalLight(0xffd4a8, 1.74)
    sun.position.set(-360, 160, -175)
    const rim = new THREE.DirectionalLight(0xa9d9ff, .87)
    rim.position.set(165, 110, 190)
    scene.add(fill, sun, rim)
    scene.environmentIntensity = .43
    factory.update(0)
    return factory
  } catch (error) {
    factory.dispose(scene)
    throw error
  }
}

export interface Metropolis extends Panorama {
  readonly interior: Interior | null
  inspect(id: District): void
  pick(x: number, y: number): District | null
  focus(id: District | null): void
  freeze(value: boolean): void
  cancelFocus(): void
  orbit: OrbitControls
}

export function createMetropolis(shell: CityShell, host: HTMLElement,
  project: (camera: THREE.PerspectiveCamera, playback: TraceFlowPlayback) => void,
): Metropolis {
  const scene = new THREE.Scene()
  scene.environment = shell.scene.environment
  const factory = buildMetropolis(scene)
  const camera = new THREE.PerspectiveCamera(39, 1, .45, 3800)
  camera.position.set(...plan.camera)
  const orbit = new OrbitControls(camera, host)
  orbit.target.set(...plan.target)
  orbit.enablePan = false
  orbit.minPolarAngle = Math.PI * .05
  orbit.maxPolarAngle = Math.PI * .48
  orbit.maxDistance = 810
  orbit.minDistance = 45
  orbit.enableDamping = false
  orbit.rotateSpeed = .42
  orbit.zoomSpeed = .72
  orbit.update()
  const bay = createBay(scene, camera)
  const from = new THREE.Vector3(), to = new THREE.Vector3()
  const target = new THREE.Vector3(), origin = new THREE.Vector3()
  const view: Record<District, { eye: XYZ, height: number }> = {
    tidb: { eye: [27, 80, 147], height: 32 },
    tiproxy: { eye: [-35, 61, 80], height: 14 },
    pd: { eye: [85, 138, 267], height: 84 },
    tiflash: { eye: [52, 75, 177], height: 30 },
    tikv: { eye: [-17, 143, 214], height: 0 },
  }
  let transition = 1
  let time = 0
  let frozen = false
  let disposed = false
  function cancelFocus() { transition = 1 }
  orbit.addEventListener('start', cancelFocus)
  const cityEye = new THREE.Vector3(), cityTarget = new THREE.Vector3()
  const ray = new THREE.Raycaster(), pointer = new THREE.Vector2()
  const districtsByObject = new Map<THREE.Object3D, District>()
  for (const id of districts) districtsByObject.set(scene.getObjectByName('metropolis:' + id)!, id)
  const buildings = [...districtsByObject.keys(), scene.getObjectByName('metropolis:skyline')!]
  let room: Interior | null = null
  let width = 1, height = 1
  let invalidate = true

  function frame() {
    invalidate = true
    camera.aspect = width / height
    if (room) {
      // Leave room above the machine for its four projected stops.
      const zoom = THREE.MathUtils.clamp(height / 800, .94, 1.08)
      camera.zoom = Math.min(zoom, camera.aspect * .79)
      camera.setViewOffset(width, height, 0, height * .05, width, height)
    } else {
      // Keep the centre of every district in frame on tall, narrow phones.
      const portrait = Math.min(.355, camera.aspect * .71)
      camera.zoom = Math.min(1, Math.max(portrait, camera.aspect / 1.69))
      camera.clearViewOffset()
    }
  }

  return {
    get scene() { return room?.scene ?? scene },
    get interior() { return room },
    camera, orbit, cancelFocus,
    resize(w, h) {
      width = w
      height = h
      frame()
      const ratio = shell.renderer.getPixelRatio()
      bay.resize(width * ratio, height * ratio)
    },
    pick(x, y) {
      if (room) return null
      // Only test solid architecture on tap. The clock rays, glows and
      // passing traffic should never intercept a tap on a building.
      camera.updateMatrixWorld()
      ray.setFromCamera(pointer.set(x, y), camera)
      const hit = ray.intersectObjects(buildings).find(({ object }) =>
        object instanceof THREE.Mesh && object.material.blending !== THREE.AdditiveBlending)
      let root = hit?.object
      while (root?.parent && root.parent !== scene) root = root.parent
      return root ? districtsByObject.get(root) ?? null : null
    },
    inspect(id) {
      const next = createInterior(id, scene.environment)
      if (room) room.dispose()
      else {
        cityEye.copy(camera.position)
        cityTarget.copy(orbit.target)
      }
      room = next
      cancelFocus()
      camera.position.set(10, 50, 110)
      orbit.target.set(0, 6, 0)
      orbit.maxDistance = 210
      orbit.update()
      frame()
    },
    focus(id) {
      if (room) {
        room.dispose()
        room = null
        camera.position.copy(cityEye)
        orbit.target.copy(cityTarget)
        orbit.maxDistance = 810
        orbit.update()
        frame()
      }
      from.copy(camera.position)
      origin.copy(orbit.target)
      if (id) {
        const [x, , z] = plan[id]
        target.set(x, view[id].height, z)
        const [dx, dy, dz] = view[id].eye
        to.set(x + dx, dy, z + dz)
      } else {
        target.set(...plan.target)
        to.set(...plan.camera)
      }
      transition = from.distanceToSquared(to) + origin.distanceToSquared(target) < 1e-8 ? 1 : 0
    },
    freeze(next) { frozen = next },
    update(dt, playback, reducedMotion) {
      const redraw = invalidate
      invalidate = false
      if (room) {
        camera.updateMatrixWorld()
        const changed = room.update(camera, frozen ? 0 : dt)
        project(camera, playback)
        return changed || redraw
      }
      if (transition < 1) {
        transition = reducedMotion ? 1 : Math.min(1, transition + dt * 1.15)
        const t = transition * transition * (3 - 2 * transition)
        orbit.target.lerpVectors(origin, target, t)
        camera.position.lerpVectors(from, to, t)
        camera.position.y += 52 * Math.sin(Math.PI * t)
        // With damping off, input updates the orbit directly. Recomputing a
        // stationary spherical pose can jitter and invalidate the mirror.
        orbit.update()
      }
      // Keep low-angle views above the quay and the outer skyline.
      const radius = Math.hypot(camera.position.x - plan.ring.x, camera.position.z - plan.ring.z)
      const clearance = Math.min(110, 25 + Math.max(0, radius - 235) * 0.43)
      if (camera.position.y < clearance - 1e-6) {
        camera.position.y = clearance
        orbit.update()
      }
      camera.updateMatrixWorld()
      if (!frozen && dt) {
        time += dt
        factory.update(time)
      }
      const moved = bay.update(shell.renderer, time)
      project(camera, playback)
      return redraw || moved || !frozen
    },
    dispose() {
      if (disposed) return
      disposed = true
      orbit.removeEventListener('start', cancelFocus)
      orbit.dispose()
      room?.dispose()
      room = null
      bay.dispose()
      scene.environment = null
      factory.dispose(scene)
    },
  }
}
