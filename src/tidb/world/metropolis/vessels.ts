// SPDX-License-Identifier: Apache-2.0
// TiCity changes Copyright 2026 TiCity contributors.

import * as THREE from 'three'
import type { MetroKit } from './kit'

// Cross sections perpendicular to the local bow (+Z).
type Rib = readonly [z: number, x: number, y: number, width: number, height: number]

function shell(parent: THREE.Group, material: THREE.Material, ...parts: Rib[][]): THREE.Mesh {
  const positions: number[] = []
  const indices: number[] = []
  for (const ribs of parts) {
    for (let i = 0; i < ribs.length; i++) {
      const [z, x, y, width, height] = ribs[i]
      const base = positions.length / 3
      for (let k = 0; k < 8; k++) {
        const angle = (k + 0.5) * Math.PI / 4
        positions.push(x + width * 0.54 * Math.cos(angle), y + height * 0.54 * Math.sin(angle), z)
        if (!i) continue
        const a = base + k, b = base + (k + 1) % 8
        indices.push(a - 8, b - 8, a, a, b - 8, b)
      }
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const mesh = new THREE.Mesh(geometry, material)
  parent.add(mesh)
  return mesh
}

function wake(): THREE.Mesh {
  const positions: number[] = []
  const colors: number[] = []
  const indices: number[] = []
  for (const side of [-1, 1]) {
    for (let i = 0; i <= 12; i++) {
      const t = i / 12
      const x = side * (1.1 + 1.6 * t + 1.75 * t * t)
      const base = positions.length / 3
      for (const edge of [-1, 0, 1]) {
        positions.push(x + edge * (1 - t * t), 0.08, -2.3 - t * 13)
        const energy = edge ? 0 : (1 - t) ** 1.5
        colors.push(0.22 * energy, 0.55 * energy, 0.71 * energy)
      }
      if (!i) continue
      for (let j = base; j < base + 2; j++) indices.push(j - 3, j - 2, j, j, j - 2, j + 1)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.setIndex(indices)
  return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false, fog: false,
    blending: THREE.AdditiveBlending,
  }))
}

function transport(kit: MetroKit, air: boolean): THREE.Group {
  const group = new THREE.Group()
  group.name = air ? 'metropolis:air-taxi' : 'metropolis:harbour-ferry'
  const body: Rib[] = [
    [-4.3, 0, 0.6, 0, 0], [-3.9, 0, 0.48, 2.25, 1.35],
    [1.5, 0, 0.48, 2.8, 1.44], [4.75, 0, 0.8, 0, 0],
  ]
  const fins = [-1, 1].map((s): Rib[] => air ? [
    [-3.2, s * 3.75, 0.74, 0, 0], [-2.7, s * 2.1, 0.68, 3.6, 0.45],
    [-1, s * 1.55, 0.56, 2.8, 0.67], [2.5, s * 0.8, 0.5, 0, 0],
  ] : [
    [-4.2, s * 1.2, -0.02, 0, 0], [-4, s * 1.2, 0.15, 0.8, 0.85],
    [2.6, s * 1.2, 0.15, 0.74, 0.75], [4, s * 1.2, 0.4, 0, 0],
  ])
  shell(group, kit.mat(air ? 'steel' : 'alloy'), body, ...fins)
  shell(group, kit.mat('glass'), [
    [-3.4, 0, 0.9, 0, 0], [-2.4, 0, 1.22, 1.9, 0.86],
    [0.65, 0, 1.25, 2.12, 1.07], [3.25, 0, 0.84, 0, 0],
  ])
  if (!air) group.add(wake())
  const lamps = [-1, 1].map((s): Rib[] => air ? [
    [-4.6, s * 2.65, 0.7, 0, 0], [-2.95, s * 2.65, 0.7, 0.82, 0.53],
    [-2.45, s * 2.65, 0.67, 0, 0],
  ] : [
    [-2.5, s * 0.94, 1.35, 0, 0], [-2.26, s * 0.94, 1.35, 0.25, 0.23],
    [0.75, s * 1.02, 1.35, 0.25, 0.23], [1.05, s * 0.93, 1.35, 0, 0],
  ])
  shell(group, kit.mat(air ? 'cyan' : 'gold'), ...lamps)
  const markers = new THREE.BufferGeometry()
  const span = air ? 3.7 : 1.28
  markers.setAttribute('position', new THREE.Float32BufferAttribute([
    -span, 0.92, -2.75, span, 0.92, -2.75, 0, 1.8, 0.6,
  ], 3))
  markers.setAttribute('color', new THREE.Float32BufferAttribute([
    4, 0.04, 0.01, 0.12, 3, 1.1, 3, 2.6, 1.8,
  ], 3))
  group.add(new THREE.Points(markers, new THREE.PointsMaterial({ size: 1.3, vertexColors: true })))
  kit.root.add(group)
  return group
}

/** Decorative traffic never represents SQL or Raft activity. */
export function buildVessels(kit: MetroKit): void {
  function route(air: boolean, x: number, z: number, rx: number, rz: number,
    altitude: number, phase: number, rate: number): void {
    const craft = transport(kit, air)
    const update = (time: number) => {
      const t = time * rate + phase
      const c = Math.cos(t), s = Math.sin(t)
      craft.position.set(x + rx * c, altitude + (air ? 2.4 * Math.sin(t * 3) : 0), z + rz * s)
      craft.rotation.y = Math.atan2(-rx * s * rate, rz * c * rate)
      if (air) craft.rotation.z = -rate * (1.4 + c * c)
    }
    update(0)
    kit.animate(update)
  }
  route(false, -117, 5, 18, 37, 0, 0.34, -0.13)
  route(false, 15, 111, 35, 12, 0, -1.22, 0.113)
  route(true, -153, -263, 95, 36, 85, 2.32, 0.103)
  route(true, 226, -198, 65, 42, 78, 1.23, -0.126)
}
