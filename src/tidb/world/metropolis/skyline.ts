// SPDX-License-Identifier: Apache-2.0
// TiCity changes Copyright 2026 TiCity contributors.

import * as THREE from 'three'
import { METROPOLIS } from '../layout'
import type { MetroKit } from './kit'

type Corner = readonly [number, number]
const RECT: Corner[] = [[-1, -1], [1, -1], [1, 1], [-1, 1]]
const CHAMFER: Corner[] = [
  [-0.7, -1], [0.7, -1], [1, -0.7], [1, 0.7],
  [0.7, 1], [-0.7, 1], [-1, 0.7], [-1, -0.7],
]
const ROUND = Array.from({ length: 12 }, (_, i): Corner =>
  [Math.cos(i * Math.PI / 6), Math.sin(i * Math.PI / 6)])
const COLUMNS = 64
const FLOORS = 128
const STYLES = 3
const CELL = 6

function seeded(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 0x100000000
  }
}

/** One mipmapped sheet of apartments, ribbon windows and blue curtain walls.
 * Each facade samples its own run of floors, with correlated office lighting. */
function windows(): THREE.DataTexture {
  const random = seeded(0x83a)
  const w = COLUMNS * CELL
  const h = STYLES * FLOORS * CELL
  const rgba = new Uint8Array(w * h * 4)
  for (let floor = 0; floor < STYLES * FLOORS; floor++) {
    const style = Math.floor(floor / FLOORS)
    const office = random()
    const afterHours = office > 0.86
    const block = Math.floor(floor / 8)
    for (let col = 0; col < COLUMNS; col++) {
      // A few continuous office suites between scattered residential windows.
      const occupied = style === 0 ? 0.2 : afterHours ? 0.58 : 0.06 + office * 0.21
      const service = style === 2 && (col % 7 === 0 || floor % 13 === 0)
      const lit = !service && random() < occupied
      const warm = random() < (style === 0 ? 0.94 : style === 1 ? 0.81 : 0.59)
      const shade = random() < 0.31 ? 0.93 + random() * 0.07 : 0.36 + random() * 0.38
      const yellow = 152 + random() * 68
      const reflected = 0.82 + 0.32 * Math.sin(col * 0.61 + block * 0.35)
      for (let y = 0; y < CELL; y++) {
        for (let x = 0; x < CELL; x++) {
          const index = ((floor * CELL + y) * w + col * CELL + x) * 4
          const frame = x === 0 || y < 2 || y === 5 || (style === 0 && x === 5)
          if (frame || !lit) {
            const value = (frame ? 0.62 : 1) * reflected
            rgba[index] = 15 * value
            rgba[index + 1] = 31 * value
            rgba[index + 2] = 50 * value
          } else {
            const brightness = shade * (y === 4 ? 1 : 0.86)
            rgba[index] = (warm ? 255 : 145) * brightness
            rgba[index + 1] = (warm ? yellow : 203) * brightness
            rgba[index + 2] = (warm ? yellow - 83 : 255) * brightness
          }
          rgba[index + 3] = 255
        }
      }
    }
  }
  // The first texel is a white swatch for untextured roofs, trims and quays.
  rgba.fill(255, 0, 4)
  const texture = new THREE.DataTexture(rgba, w, h)
  texture.name = 'metropolis:skyline-windows'
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = THREE.RepeatWrapping
  texture.generateMipmaps = true
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return texture
}

/** Static city dressing beyond the perimeter road, independent of model activity. */
export function buildSkyline(kit: MetroKit): void {
  const { ring } = METROPOLIS
  const random = seeded(0x425c17)
  const detail = seeded(0xafe)
  const streetLights: number[] = []
  const streetColors: number[] = []
  const positions: number[] = []
  const colors: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  const lights: number[][] = [[], [], []]
  const roof = new THREE.Color(0x22344b)
  const deck = new THREE.Color(0x101e33)
  const metal = new THREE.Color(0x172a41)
  const amber = new THREE.Color(0xffad53).multiplyScalar(1.45)
  const cyan = new THREE.Color(0x49ddfa).multiplyScalar(1.3)
  const glass = new THREE.Color(1, 1, 1)
  const whiteU = 0.5 / (CELL * COLUMNS)
  const whiteV = 0.5 / (CELL * FLOORS * STYLES)
  const cos = Math.cos(0.23)
  const sin = Math.sin(0.23)

  function vertex(x: number, y: number, z: number, color: THREE.Color,
    value: number, u = whiteU, v = whiteV): void {
    positions.push(x, y, z)
    colors.push(color.r * value, color.g * value, color.b * value)
    uvs.push(u, v)
  }

  // Bake the complete skyline into one indexed mesh. No hidden undersides.
  function prism(x: number, z: number, bottom: number, height: number, width: number,
    depth: number, finish: THREE.Color, outline = RECT, style = -1, tint = 1, taper = 1): void {
    const top = bottom + height
    const count = outline.length
    const cap = positions.length / 3
    const glazed = style >= 0
    const floors = Math.min(FLOORS - 2, Math.max(1, Math.round(height / 1.10)))
    // Street canyons receive less skylight than the upper floors.
    const footLight = glazed ? 0.52 + 0.62 * Math.min(1, bottom / 57) : 1
    const roofLight = glazed ? 0.52 + 0.62 * Math.min(1, top / 57) : 1
    for (let i = 0; i < count; i++) {
      const px = outline[i][0] * width / 2
      const pz = outline[i][1] * depth / 2
      vertex(x + (px * cos + pz * sin) * taper, top, z + (pz * cos - px * sin) * taper,
        glazed ? roof : finish, glazed ? 0.75 + tint * 0.19 : tint)
      if (i >= 2) indices.push(cap, cap + i, cap + i - 1)
    }
    for (let i = 0; i < count; i++) {
      const a = (cap + i) * 3
      const b = (cap + (i + 1) % count) * 3
      const ax = positions[a], az = positions[a + 2]
      const bx = positions[b], bz = positions[b + 2]
      const length = Math.hypot(ax - bx, az - bz) / taper
      const shade = tint * (0.74 + 0.26 * (az - bz) / length)
      const u = glazed ? Math.floor(random() * COLUMNS) / COLUMNS : whiteU
      const v = glazed ? (style * FLOORS + 1 + Math.floor(random() * (FLOORS - floors - 2))) /
        (FLOORS * STYLES) : whiteV
      const u2 = glazed ? u + Math.max(1, Math.round(length / 0.86)) / COLUMNS : u
      const v2 = glazed ? v + floors / (STYLES * FLOORS) : v
      const base = positions.length / 3
      vertex(x + (ax - x) / taper, bottom, z + (az - z) / taper, finish, shade * footLight, u, v)
      vertex(ax, top, az, finish, shade * roofLight, u, v2)
      vertex(bx, top, bz, finish, shade * roofLight, u2, v2)
      vertex(x + (bx - x) / taper, bottom, z + (bz - z) / taper, finish, shade * footLight, u2, v)
      indices.push(base, base + 1, base + 2, base, base + 2, base + 3)
    }
  }

  function building(x: number, z: number, w: number, d: number, height: number): void {
    const style = Math.floor(random() * STYLES)
    const tint = 0.86 + 2.1 * random() ** 1.55
    const form = random()
    const outline = form < 0.06 ? ROUND : form < 0.25 ? CHAMFER : RECT
    const tiers = height > 68 ? 3 : height > 29 && random() < 0.68 ? 2 : 1
    const accent = random() < 0.19 ? cyan : amber
    let floor = 1.2
    for (let tier = 0; tier < tiers; tier++) {
      const rise = tier === 0 && tiers > 1 ? height * 0.68
        : tier === 1 && tiers > 2 ? height * 0.22 : height + 1.2 - floor
      prism(x, z, floor, rise, w, d, glass, outline, style, tint)
      floor += rise
      if (height > 32) {
        const trim = tier === tiers - 1 && random() < 0.22 ? accent : metal
        prism(x, z, floor - 0.13, 0.23, w + 0.34, d + 0.34, trim, outline)
      }
      if (tier < tiers - 1) {
        const shift = outline === RECT ? w * (random() - 0.5) * 0.16 : 0
        x += shift * cos
        z -= shift * sin
        w *= 0.68 + 0.14 * random()
        d *= 0.74
      }
    }
    if (height > 20) {
      const plant = 1 + random() * 2.5
      prism(x, z, floor, plant, w * 0.48, d * 0.58, roof)
      if (height > 38 || z > 150 || detail() < 0.34) {
        // Penthouse vents, service hatch and asymmetric communications array.
        for (const side of [-1, 1]) {
          const dx = side * w * 0.145
          prism(x + dx * cos, z - dx * sin, floor + plant, 0.48,
            w * 0.13, d * 0.39, metal)
        }
        prism(x + w * 0.36 * cos, z - w * 0.36 * sin, floor, 0.82, w * 0.13, d * 0.34, metal)
      }
      if (height > 47 && random() < 0.54) {
        const mast = 3 + random() * 12
        prism(x, z, floor + plant, mast, 0.5, 0.5, metal)
        lights[Math.floor(random() * lights.length)].push(x, floor + plant + mast + 0.25, z)
      }
    }
  }

  // Reserve a few blocks for distinctive silhouettes. Keep the central
  // district behind the timestamp tower low and leave its clock unobstructed.
  const peaks = [
    [-4, -4, 77], [-3, -5, 60], [-1, -4, 64],
    [4, -4, 68], [5, -3, 75], [6, -2, 82],
  ] as const
  function spire(x: number, z: number, height: number, round: boolean): void {
    const outline = round ? ROUND : CHAMFER
    const light = round ? amber : cyan
    const w = round ? 17 : 14
    const shoulder = height * 0.74
    prism(x, z, 1.2, shoulder - 1.2, w, 19, glass, outline, 2, 3.1, 0.82)
    prism(x, z, shoulder, height - shoulder, w * 0.78, 14, glass, outline, 1, 2.8, 0.66)
    prism(x, z, shoulder, 0.39, w * 0.85, 16, light, outline)
    for (let i = 0; i < 4; i++) {
      const width = 9 - i * 1.8
      prism(x, z, height + 2 * i, 2, width, width, metal, outline, -1, 1.8, 0.85)
      prism(x, z, height + 2 * i, 0.32, width + 0.17, width + 0.17, light, outline)
    }
    for (const side of [-1, 1]) {
      const offset = side * (w * 0.5 + 0.55)
      const rise = shoulder * (side === 1 ? 0.92 : 0.71)
      const px = x + offset * cos, pz = z - offset * sin
      prism(px, pz, 1.2, rise, 3.4, 8, glass, RECT, 1, 2.3)
      prism(px, pz, rise + 1.2, 0.31, 3.5, 8.1, light)
      prism(px, pz, rise + 1.5, 4, 2, 6, metal, RECT, -1, 1, 0.42)
    }
    prism(x, z, height + 8, 15, 1.4, 1.4, metal, RECT, -1, 2, 0.17)
    lights[round ? 0 : 1].push(x, height + 23, z)
    kit.glow([x, height + 6, z], 8, round ? 0xffb561 : 0x68ceff, 0.65)
  }

  function streets(cx: number, cz: number) {
    // Rows of amber street lamps and white headlamps along the avenues.
    for (let i = 0; i < 28; i++) {
      const lane = detail() < 0.5 ? -36 : 36
      const along = -38 + detail() * 76
      const x = i % 2 ? lane : along, z = i % 2 ? along : lane
      const energy = 0.13 + detail() ** 3 * 1.5
      streetLights.push(cx + cos * x + sin * z, 2 + detail() * 1.8, cz + cos * z - sin * x)
      if (i % 6 === 0) streetColors.push(0.75 * energy, 0.9 * energy, energy)
      else streetColors.push(energy, 0.43 * energy, 0.075 * energy)
    }
  }

  // Tilted street grid with open water along the camera approach. Low central
  // roofs leave the hero skyline legible. Peaks sit at either end of the bay.
  for (let i = -10; i <= 10; i++) {
    for (let j = -10; j <= 10; j++) {
      const cx = ring.x + (i * cos + j * sin) * 81
      const cz = ring.z + (j * cos - i * sin) * 81
      const radius = Math.hypot((cx - ring.x) / ring.rx, (cz - ring.z) / ring.rz)
      if (radius < 1.25 || radius > 3.14 || (cz > 80 && cz < 510 && Math.abs(cx) < 270)) continue
      prism(cx, cz, -2, 3.2, 80.8, 80.8, deck)
      const peak = peaks.find(([a, b]) => a === i && b === j)
      streets(cx, cz)
      for (const side of [-1, 1]) {
        prism(cx + side * 37 * sin, cz + side * 37 * cos, 1.2, 0.15,
          71, 0.48, side > 0 ? amber : metal)
        prism(cx + side * 37 * cos, cz - side * 37 * sin, 1.2, 0.15,
          0.42, 69, side > 0 ? metal : amber)
      }
      for (let u = -1; u <= 1; u++) {
        for (let v = -1; v <= 1; v++) {
          if (peak && u === 0 && v === 0) {
            spire(cx, cz, peak[2], (i + j) % 2 === 0)
            continue
          }
          if (random() < 0.08) continue
          const px = u * 24 + (random() - 0.5) * 2
          const pz = v * 24 + (random() - 0.5) * 2
          const x = cx + cos * px + sin * pz
          const z = cz + cos * pz - sin * px
          const cluster = Math.exp(-(((Math.abs(x) - 340) / 126) ** 2 + ((z + 305) / 195) ** 2))
          const height = 7 + random() ** 2.1 * (12 + radius * 6.2 + cluster * 49)
          const limit = z > 60 && z < 500 ? 25 : 117
          building(x, z, 11 + random() * 10, 13 + random() * 8, Math.min(limit, height))
        }
      }
    }
  }

  // Waterfront roofs frame the bottom corners, leaving room for both approach roads.
  for (const [cx, cz, width, bays] of [
    [-126, 194, 37, [-9, 9]],
    [139, 175, 68, [-22, 0, 22]],
  ] as const) {
    prism(cx, cz, -2, 3.2, width, 42, deck)
    for (const offset of bays) {
      for (const row of [-10, 10]) {
        const x = cx + offset * cos + row * sin
        const z = cz + row * cos - offset * sin
        building(x, z, 15, 17, (cx < 0 ? 16 : 25) + random() * 12)
      }
    }
  }

  // A second band of low waterfront blocks sits behind the cross-bay
  // bridges. Sparser and lower than the downtown towers outside the ring.
  for (let i = -5; i <= 5; i++) {
    const a = i * 0.192
    const cx = ring.x + Math.sin(a) * 219
    const cz = ring.z - Math.cos(a) * 219
    if (Math.hypot(cx - METROPOLIS.pd[0], cz - METROPOLIS.pd[2]) < 84) continue
    prism(cx, cz, -2, 3.2, 34, 34, deck, CHAMFER)
    prism(cx, cz, 1.13, 0.29, 34.2, 34.2, metal, CHAMFER)
    for (let j = 0; j < 4; j++) {
      const dx = j & 1 ? 7 : -7
      const dz = j & 2 ? 7 : -7
      building(cx + dx * cos + dz * sin, cz + dz * cos - dx * sin, 9 + random() * 3,
        11, 6 + random() ** 2 * (i % 3 ? 29 : 56))
      const x = cx + dx * 1.5 * cos + dz * 1.5 * sin
      const z = cz + dz * 1.5 * cos - dx * 1.5 * sin
      kit.glow([x, 2.8, z], 14, 0xffb069, 0.79)
    }
    for (let j = -4; j <= 4; j++) {
      const x = cx + j * 3 * cos + 17 * sin
      const z = cz + 17 * cos - j * 3 * sin
      prism(x, z, 0.7, 0.35, 2.7, 0.36, amber)
    }
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  const city = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map: windows(), vertexColors: true }))
  city.name = 'metropolis:outer-city'
  kit.root.add(city)

  const avenues = new THREE.BufferGeometry()
  avenues.setAttribute('position', new THREE.Float32BufferAttribute(streetLights, 3))
  avenues.setAttribute('color', new THREE.Float32BufferAttribute(streetColors, 3))
  const lamps = new THREE.Points(avenues, new THREE.PointsMaterial({
    size: 1.7, vertexColors: true, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, fog: false,
  }))
  lamps.name = 'metropolis:avenues'
  kit.root.add(lamps)

  lights.forEach((vertices, phase) => {
    const material = new THREE.PointsMaterial({
      color: 0xff4e29, size: 3.7, transparent: true, depthWrite: false,
      toneMapped: false, fog: false, blending: THREE.AdditiveBlending,
    })
    const points = new THREE.BufferGeometry()
    points.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
    const beacons = new THREE.Points(points, material)
    beacons.name = 'metropolis:aviation-beacons'
    kit.root.add(beacons)
    kit.animate(time => {
      material.opacity = 0.24 + 0.76 * Math.max(0, Math.sin(time * 3.1 + phase * 2.1)) ** 6
    })
  })
}
