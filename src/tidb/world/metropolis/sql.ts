// SPDX-License-Identifier: Apache-2.0

import * as THREE from 'three'
import { METROPOLIS } from '../layout'
import type { Finish, MetroKit, XYZ } from './kit'

const degree = Math.PI / 180
const towers = [
  { x: -28, z: 0, high: 54, pitch: 10, yaw: 17 * degree, slope: -1 },
  { x: -8.4, z: -31.3, high: 67, pitch: 14, yaw: -9 * degree, slope: 1 },
  { x: 27, z: 10, high: 59, pitch: 12, yaw: -23 * degree, slope: 1 },
]
/** The scheduling rays meet the antenna tips in SQL instance order. */
export const SQL_CROWNS = towers.map(({ x, z, yaw, slope, high }) =>
  frame(yaw, x, z)(slope * 7.5, high + 2.95, 1.4))

const street = METROPOLIS.tidb[1]
const serviceYaw = Math.atan2(40, 26)
const approaches = ([
  ['tiproxy', 14], ['pd', 12], ['tikv', 8], ['tiflash', 8],
] as const).map(([id, width]) => {
  const [x, , z] = METROPOLIS[id]
  return { id, width, yaw: Math.atan2(x - METROPOLIS.tidb[0], z - METROPOLIS.tidb[2]) }
})

function frame(yaw: number, cx = 0, cz = 0) {
  const s = Math.sin(yaw), c = Math.cos(yaw)
  return (x: number, y: number, z: number): XYZ => [cx + x * c + z * s, y, cz + z * c - x * s]
}

function lerp(a: XYZ, b: XYZ, t: number): XYZ {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
}

const windowCount = 16
// Build thin facade layers as sheets. UVs count actual bays and floors, so
// clipped corners and long faces have the same window size.
function curtainWalls(kit: MetroKit) {
  const sheets = new Map<Finish, { vertices: number[], uv: number[] }>()
  function quad(style: Finish, a: XYZ, b: XYZ, c: XYZ, d: XYZ, bays = windowCount, floors = windowCount) {
    let sheet = sheets.get(style)
    if (!sheet) sheets.set(style, sheet = { vertices: [], uv: [] })
    sheet.vertices.push(...a, ...b, ...c, ...a, ...c, ...d)
    const u = bays / windowCount, v = floors / windowCount
    sheet.uv.push(0, 0, u, 0, u, v, 0, 0, u, v, 0, v)
  }
  function finish() {
    for (const [style, sheet] of sheets) {
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(sheet.vertices, 3))
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(sheet.uv, 2))
      geometry.computeVertexNormals()
      kit.add(style, geometry)
    }
  }
  return { quad, finish }
}

type Quad = ReturnType<typeof curtainWalls>['quad']
const footprint = [
  [-0.65, 1], [0.65, 1], [1, 0.6], [1, -0.6],
  [0.65, -1], [-0.65, -1], [-1, -0.6], [-1, 0.6],
]

// Dark curtain glass with suites lit in clusters.
// The fine grid is mipmapped so it survives the wide establishing view.
function officeGlass() {
  const cell = 16
  const size = cell * windowCount
  const pixels = new Uint8Array(size * size * 4)
  const random = (id: number) => {
    const value = Math.sin(17 * id + 13) * 7719
    return value - Math.floor(value)
  }
  for (let row = 0; row < windowCount; row++) {
    for (let col = 0; col < windowCount; col++) {
      const suite = random(row * windowCount + Math.floor(col / 3))
      const light = random(501 + row * windowCount + col) * 0.6 + suite * 0.4
      const color = light > 0.72 ? [255, 196, 115] : light > 0.61 ? [137, 215, 252]
        : light > 0.41 ? [32, 70, 111] : [10, 37, 65]
      for (let y = 0; y < cell; y++) {
        for (let x = 0; x < cell; x++) {
          const i = ((row * cell + y) * size + col * cell + x) * 4
          const mullion = y < 5 || x < 2
          pixels[i] = mullion ? 10 : color[0]
          pixels[i + 1] = mullion ? 26 : color[1]
          pixels[i + 2] = mullion ? 43 : color[2]
          pixels[i + 3] = 255
        }
      }
    }
  }
  const map = new THREE.DataTexture(pixels, size, size)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.generateMipmaps = true
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.colorSpace = THREE.SRGBColorSpace
  map.needsUpdate = true
  return new THREE.MeshStandardMaterial({
    map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 1.12,
    color: 0x628fb4, roughness: 0.3, metalness: 0.4,
  })
}

function tower(kit: MetroKit, quad: Quad, glass: Finish, index: number) {
  const { x, high, z, yaw, slope, pitch } = towers[index]
  const point = frame(yaw, x, z)
  const base = street + 4
  const shoulder = high - pitch
  const floors = Math.round((shoulder - base) / 0.89)
  const radius = high > 60 ? 9.4 : 8.85

  // Each shaft leans towards its tall side. A second, more pronounced
  // taper above the mechanical floor forms the sloping glass lantern.
  function corner(i: number, level: number, outset = 0): XYZ {
    const [u, v] = footprint[i % 8]
    const top = Math.max(0, level - 1)
    const scale = radius * (1 - 0.21 * Math.min(level, 1) - 0.15 * top) + outset
    const y = level <= 1 ? base + level * (shoulder - base)
      : shoulder + top * pitch * (7 + 4.2 * u * slope + 0.8 * v) / 12
    return point(scale * u + slope * 1.36 * level, y, 0.9 * scale * v)
  }

  for (let i = 0; i < 8; i++) {
    const bevel = i % 2 === 1
    const bays = bevel ? 6 : i % 4 === 0 ? 18 : 14
    const face = (u: number, h: number, offset = 0) =>
      lerp(corner(i, h, offset), corner(i + 1, h, offset), u)
    const strip = (style: Finish, l: number, r: number, a: number, b: number, offset: number) =>
      quad(style, face(l, a, offset), face(r, a, offset), face(r, b, offset), face(l, b, offset))

    quad(glass, face(0, 0), face(1, 0), face(1, 1), face(0, 1), bays, floors)
    for (let floor = 1; floor < floors; floor++) {
      const t = floor / floors
      if (floor % 10 === 0) {
        strip('black', 0, 1, t - 0.23 / floors, t + 0.46 / floors, 0.07)
        strip('alloy', 0, 1, t - 0.12 / floors, t, 0.12)
        strip('gold', 0.09, 0.91, t + 0.14 / floors, t + 0.28 / floors, 0.13)
      } else {
        strip('steel', 0, 1, t - 0.05 / floors, t + 0.036 / floors, 0.04)
      }
    }
    if (bevel) {
      strip('black', 0.16, 0.84, 0, 1, 0.14)
      strip('glass', 0.22, 0.78, 0.02, 1, 0.18)
      strip('cyan', 0.35, 0.44, 0.09, 1, 0.22)
      strip('ice', 0.54, 0.58, 0.35, 1, 0.22)
      for (let j = 1; j < 10; j++) {
        strip('steel', 0.16, 0.84, j / 10, j / 10 + 0.008, 0.26)
      }
    } else {
      for (let j = 1; j < bays; j++) {
        const u = j / bays
        const thick = j === 3 || j === bays - 3
        kit.beam(thick ? 'alloy' : 'hull', face(u, 0, 0.09), face(u, 1, 0.09), thick ? 0.135 : 0.052, 4)
      }
      for (const side of [0, 1]) {
        for (let j = 1; j <= 3; j++) {
          const u = Math.abs(side - j / bays)
          const bottom = 0.63 + j * 0.083
          const top = 1 + (4 - j) * 0.15
          kit.beam('black', face(u, bottom, 0.17), face(u, 1, 0.17), 0.21, 4)
          kit.beam('amber', face(u, bottom, 0.38), face(u, 1, 0.38), 0.086, 4)
          kit.beam('gold', face(u, 1, 0.38), face(u, top, 0.38), 0.11, 4)
        }
      }
    }

    strip('black', 0, 1, 0.97, 1, 0.13)
    strip('cyan', 0, 1, 0.983, 0.991, 0.19)
    strip('glass', 0, 1, 1, 2, 0)
    for (let j = 1; j < bays; j++) {
      const u = j / bays
      kit.beam('steel', face(u, 1), face(u, 2), 0.064, 4)
    }
    if (bevel) {
      strip('cyan', 0.35, 0.44, 1, 2, 0.15)
      strip('ice', 0.54, 0.58, 1, 2, 0.15)
    } else {
      const reversed = (i === 4 || i === 6) !== (slope > 0)
      const start = reversed ? 0 : 1
      const end = 1 - start
      kit.beam('black', face(start, 1, 0.12), face(end, 2, 0.12), 0.46, 6)
      kit.beam('cyan', face(start, 1, 0.54), face(end, 2, 0.54), 0.18, 5)
      kit.glow(face(end, 2, 0.54), 10, 0x27ceff, 0.69)
    }
    // Projecting steel fins continue through the break in the facade.
    for (const h of [0, 1]) {
      kit.beam('steel', face(0, h, 0.09), face(0, h + 1, 0.09), 0.33, 6)
      kit.beam('alloy', face(0, h, 0.38), face(0, h + 1, 0.38), 0.12, 4)
    }
    kit.beam('steel', face(0, 2), face(1, 2), 0.38, 6)
    kit.beam('ice', face(0, 2, 0.32), face(1, 2, 0.32), 0.15)
    const core = point(slope * 2.72, high - 6.3, 0)
    const inner = (u: number) => lerp(face(u, 2), core, 0.23)
    quad('hull', face(0, 2), face(1, 2), inner(1), inner(0))
    kit.beam('cyan', inner(0), inner(1), 0.09)
    quad('black', inner(0), inner(1), lerp(inner(1), core, 0.8), lerp(inner(0), core, 0.8))
  }

  const cap = point(slope * 2.72, high - 6.3, 0)
  kit.drum('steel', cap, 1.96, 2.1, 12)
  kit.ring('cyan', [cap[0], cap[1] + 1.03, cap[2]], 1.6, 0.11, undefined, 24)
  for (const [offset, length] of [[0, 4.6], [1.15, 2.8], [2.05, 1.8]]) {
    const mount = point(slope * (7.5 - offset), high - 1.65 - offset * 0.5, 1.4)
    const tip: XYZ = offset === 0 ? SQL_CROWNS[index] : [mount[0], mount[1] + length, mount[2]]
    kit.beam('steel', mount, tip, 0.12, 6)
    kit.beam('red', lerp(mount, tip, 0.87), tip, 0.17, 6)
    kit.glow(tip, 5, 0xff260e, 0.9)
  }

  const podium = (style: Finish, y: number, r: number, h: number) =>
    kit.drum(style, [x, y, z], r, h, 16)
  podium('hull', 9.5, 11.7, 1.4)
  podium('amber', 10.2, 11.42, 0.22)
  podium('glass', 11.53, 10.7, 2.46)
  podium('steel', 12.91, 11.36, 0.48)
  podium('ice', 13.2, 11.05, 0.14)
  for (let i = 0; i < 32; i++) {
    const p = frame(i * Math.PI / 16, x, z)
    kit.beam('alloy', p(0, 9.9, 11.4), p(0, 12.85, 10.7), 0.19)
    kit.beam('gold', p(0.6, 10.35, 10.75), p(0.6, 12.58, 10.75), 0.11)
    if (i % 4 === 0) kit.glow(p(0.6, 11.3, 11.07), 9, 0xff9933, 0.78)
  }
}

// Armoured caisson, recessed maintenance gallery and floodlit promenade.
function waterfront(kit: MetroKit) {
  function shell(style: Finish, low: number, high: number, radius: number, top = radius) {
    kit.drum(style, [0, (low + high) / 2, 0], radius, high - low, 128, top)
  }
  shell('black', -1.3, 1.22, 58.4)
  shell('steel', 1.22, 1.65, 58.5, 58.1)
  shell('amber', 1.65, 1.86, 58.13)
  shell('hull', 1.86, 5.15, 58.1, 57.6)
  shell('alloy', 5.15, 5.5, 57.9)
  shell('black', 5.5, 7.55, 56.98)
  shell('steel', 7.55, 8.24, 57.4, 57.9)
  shell('gold', 8.24, 8.48, 57.92)
  shell('deck', 8.48, street - 0.18, 57.95)
  kit.ring('alloy', [0, 8.86, 0], 57.58, 0.12, undefined, 128)
  kit.ring('amber', [0, 8.83, 0], 50.5, 0.09, undefined, 128)
  kit.ring('steel', [0, 8.84, 0], 39.1, 0.11, undefined, 100)

  for (let i = 0; i < 64; i++) {
    const yaw = i * Math.PI / 32
    const p = frame(yaw)
    const panel = (style: Finish, a: number, y: number, r: number, w: number, h: number, d: number) =>
      kit.box(style, p(a, y, r), [w, h, d], [0, yaw, 0])
    panel('steel', 0, 3.52, 57.85, 0.92, 3.45, 1.28)
    panel('hull', 0, 3.5, 58.58, 0.62, 2.84, 0.3)
    panel('alloy', 0, 6.56, 57.03, 0.55, 2.16, 1.01)
    for (const offset of [-1.38, 1.38]) {
      panel('black', offset, 3.69, 57.95, 1.29, 1.55, 0.33)
      panel('steel', offset, 3.69, 58.14, 0.98, 1.09, 0.1)
      panel('amber', offset, 7.2, 57, 1.96, 0.17, 0.25)
      panel('gold', offset, 5.98, 57, 1.96, 0.1, 0.26)
    }
    if (i % 2 === 0) {
      panel('white', 0, 5.25, 58.35, 1.08, 0.29, 0.31)
      kit.glow(p(0, 5.23, 58.65), 8, 0xffa334, 0.8)
      kit.glow(p(0, 1.2, 58.65), 6.8, 0xff9518, 0.45)
    }
    const onRoad = Math.abs(yaw - serviceYaw) < 8 * degree || approaches.some(road =>
      Math.abs(Math.sin((road.yaw - yaw) / 2)) * 112 < road.width / 2 + 2.8)
    if (onRoad) continue
    panel('hull', 0, 9.14, 56.88, 5.36, 0.74, 0.9)
    panel('gold', 0, 9.54, 56.88, 5.33, 0.1, 0.83)
    panel('steel', 0, 9.41, 56.85, 0.83, 1.21, 1.48)
    panel('gold', 0, 10.06, 56.85, 0.6, 0.18, 1.14)
    panel('alloy', 0, 8.86, 53.39, 0.09, 0.07, 5.4)
    panel('hull', 0, 9.33, 49.05, 3.46, 1.05, 0.79)
    if (i % 3 === 0) {
      kit.beam('alloy', p(0, 9.3, 49), p(0, 12.36, 49.9), 0.095)
      panel('gold', 0, 12.33, 50.3, 0.28, 0.19, 1.45)
      kit.glow(p(0, 12.23, 50.47), 8.8, 0xffab30, 0.86)
    }
  }
}

function roads(kit: MetroKit) {
  for (const {id, yaw, width} of approaches) {
    const p = frame(yaw)
    const main = id === 'tiproxy'
    const half = width / 2
    const slab = (style: Finish, x: number, y: number, r: number, w: number, h: number, d: number) =>
      kit.box(style, p(x, y, r), [w, h, d], [0, yaw, 0])
    slab('black', 0, street - 0.1, 29.25, width, 0.2, 40)
    for (const sign of [-1, 1]) {
      slab('steel', sign * (half - 0.35), street + 0.12, 30, 0.7, 0.24, 38.5)
      slab('gold', sign * (half - 0.35), street + 0.27, 30, 0.18, 0.08, 38.5)
      slab('alloy', sign * 0.2, street + 0.02, 31, 0.085, 0.04, 36)
      for (let j = 0; j < 12; j++) {
        const r = 13 + j * 3
        slab('white', sign * half * 0.45, street + 0.03, r, 0.1, 0.04, 1.23)
        if (j % 3 === 0) {
          const edge = sign * (half - 0.42)
          slab('hull', edge, street + 0.58, r, 0.56, 1.16, 0.76)
          slab('amber', edge, street + 1.19, r, 0.65, 0.17, 0.72)
          kit.glow(p(edge, street + 1.29, r), 5.5, 0xff9a16, 0.76)
        }
      }

      // The two tipped pylons of each gate sit outside the vehicle lanes.
      const edge = (offset: number, y: number, r: number) => p(sign * (half + offset), y, r)
      const height = main ? 19.5 : 15.5
      slab('steel', sign * (half + 1.6), 10.7, 53, 3.6, 3.8, 6.2)
      slab('hull', sign * (half + 1.6), 11, 53, 3.81, 2.73, 6.42)
      slab('gold', sign * (half + 1.6), 12.54, 53, 3.88, 0.21, 6.3)
      for (const r of [51.1, 54.9]) {
        kit.beam('steel', edge(2.7, 12.44, r), edge(0.61, height, r), 0.87, 6)
        kit.beam('gold', edge(1.96, 12.52, r + 0.5), edge(-0.19, height, r + 0.5), 0.27, 6)
        kit.beam('alloy', edge(0.56, 12.44, r), edge(0.61, height, r), 0.32, 6)
      }
      slab('amber', sign * (half + 0.58), height, 53, 1.86, 0.45, 5.4)
      slab('white', sign * (half + 0.58), height + 0.32, 53, 1.54, 0.25, 2.8)
      kit.glow(edge(0.43, height, 55.3), main ? 17 : 11, 0xff980e, 1.15)
      kit.glow(edge(1.47, 12.6, 56.34), 10, 0xffaa24, 0.85)
    }
    if (main) {
      slab('hull', 0, 17.7, 53, width + 1.2, 1.37, 3.39)
      slab('alloy', 0, 18.54, 53, width + 1.32, 0.31, 4.22)
      slab('gold', 0, 17.18, 54.83, width, 0.38, 0.33)
      for (let j = -4; j <= 4; j++) slab('gold', j * 1.22, 17.92, 54.84, 0.66, 0.43, 0.3)
      kit.glow(p(0, 17.46, 55.2), 16, 0xff9918, 0.72)
    }
  }

  kit.drum('black', [0, 8.94, 0], 12.8, 0.26, 64)
  kit.ring('alloy', [0, 9.09, 0], 10, 0.085, undefined, 64)
  kit.drum('steel', [0, 9.46, 0], 6.84, 0.93, 48)
  kit.drum('glass', [0, 10.11, 0], 5.87, 0.42, 48)
  kit.ring('gold', [0, 9.96, 0], 6.46, 0.17)
  kit.ring('cyan', [0, 10.36, 0], 5.04, 0.14)
  kit.drum('black', [0, 10.45, 0], 3.67, 0.27, 32)
  for (let i = 0; i < 24; i++) {
    const p = frame(i * Math.PI / 12)
    kit.beam(i % 3 ? 'cyan' : 'white', p(0, 10.35, 2.97), p(0, 10.64, 4.71), 0.086)
  }
  kit.glow([0, 10.9, 0], 19, 0x11ceff, 0.52)
}

// Narrow parcels on the outer boulevard and a few taller office blocks
// behind them. Setbacks keep the sightlines down the four avenues clear.
function offices(kit: MetroKit) {
  function block(angle: number, radius: number, width: number, depth: number, height: number, index: number) {
    const yaw = angle * degree
    const p = frame(yaw)
    const top = street + height
    const part = (style: Finish, x: number, y: number, z: number, w: number, h: number, d: number) =>
      kit.box(style, p(x, y, radius + z), [w, h, d], [0, yaw, 0])
    part('hull', 0, 9.66, 0, width + 0.48, 1.67, depth + 0.42)
    part('amber', 0, 10.48, 0, width + 0.19, 0.21, depth + 0.13)
    part('window', 0, (10.56 + top) / 2, 0, width, top - 10.56, depth)
    for (const sign of [-1, 1]) {
      part('steel', sign * width / 2, 9 + height / 2, 0, 0.19, height, depth + 0.28)
      part('hull', sign * width * 0.34, 9 + height / 2, 0, 0.23, height, depth + 0.29)
    }
    if (index % 2 === 0) {
      part('glass', 0, 9 + height * 0.55, 0, width * 0.27, height * 0.9, depth + 0.48)
      part('ice', 0, 9 + height * 0.69, 0, 0.13, height * 0.61, depth + 0.61)
    }
    for (let y = top - 3.6; y > 11; y -= 3.6) {
      part('hull', 0, y, 0, width + 0.54, 0.36, depth + 0.61)
    }
    part('steel', 0, top, 0, width + 0.51, 0.42, depth + 0.54)
    part('black', 0, top + 0.24, 0, width - 0.17, 0.14, depth - 0.16)
    part(index % 3 ? 'amber' : 'cyan', 0, top - 0.4, 0, width + 0.19, 0.14, depth + 0.22)
    part('hull', -0.12 * width, top + 0.84, 0, width * 0.49, 1.14, depth * 0.78)
    for (let j = -1; j <= 1; j++) {
      part('steel', -0.12 * width, top + 1.51, j * 1.14, width * 0.41, 0.28, 0.76)
      part('alloy', width * 0.29, top + 0.71, j * 1.14, 1.24, 0.86, 0.9)
    }
    if (index % 3 === 0) {
      const tip = p(0, top + 4.7, radius)
      kit.beam('steel', p(0, top + 1, radius), tip, 0.11)
      kit.beam('red', p(0, top + 4.3, radius), tip, 0.15)
      kit.glow(tip, 4.2, 0xff320d, 0.72)
    }
    kit.glow(p(0, 10.5, radius + depth * 0.52), 8, 0xff960e, 0.53)
  }

  const outer = [-119, -107, -95, -83, -71, -59, -23, -11, 1, 13, 25, 37, 48, 64, 75, 86, 97, 125, 136, 146, 176, 212]
  outer.forEach((a, i) => {
    const width = a > 120 ? 5.8 : 6.5 + i % 3 * 0.45
    const depth = Math.abs(a * degree - serviceYaw) < 10 * degree ? 4.8 : 6.2
    block(a, 44.7, width, depth, 5 + (i * 7 % 9), i)
  })
  const inner = [
    [0, 20, 8, 7, 11], [-16, 32, 7, 8, 15], [3, 33, 8, 9, 8], [23, 32, 8, 8, 17],
    [41, 36, 6, 7, 11], [131, 31, 7, 9, 21], [143, 36, 5, 6, 12],
    [-119, 34, 5, 7, 14], [-61, 34, 5, 7, 10],
  ]
  inner.forEach(([a, r, w, d, h], i) => block(a, r, w, d, h, i))
}

// Tiered annexes occupy the narrow plots between the four approach roads.
// The west annex grows directly out of the first tower's podium.
function annexes(kit: MetroKit, glass: Finish) {
  const lots = [
    [-17.8, 4, -41, 5.1, 6.1, 38],
    [-5.1, -16.2, 0, 4.8, 4.5, 27],
    [16, -15, 17, 5.5, 5.5, 41],
    [10, 18, -12, 8, 7, 34],
    [36, -4, 0, 5, 5, 22],
  ]
  lots.forEach(([x, z, angle, width, depth, roof], i) => {
    const yaw = angle * degree
    const point = frame(yaw, x, z)
    const part = (style: Finish, x: number, y: number, z: number, w: number, h: number, d: number) =>
      kit.box(style, point(x, y, z), [w, h, d], [0, yaw, 0])
    const levels = Math.ceil((roof - street) / 12)
    const rise = (roof - street) / levels
    for (let j = 0; j < levels; j++) {
      const y = street + j * rise
      const w = width - 0.73 * j
      const d = depth - 0.66 * j
      part(glass, 0, y + rise / 2, 0, w, rise, d)
      part('hull', 0, y + rise - 0.21, 0, w + 0.31, 0.51, d + 0.31)
      part('amber', 0, y + rise - 0.54, 0, w + 0.18, 0.14, d + 0.18)
      part('alloy', 0, y + rise, 0, w + 0.2, 0.12, d + 0.2)
      for (const edge of [-1, 1]) {
        part('black', 0, y + rise / 2, edge * d / 2, w * 0.32, rise, 0.25)
        part('glass', edge * w / 2, y + rise / 2, 0, 0.25, rise, d * 0.41)
        for (const side of [-1, 1]) {
          part('steel', side * w / 2, y + rise / 2, edge * d / 2, 0.31, rise, 0.31)
          part('alloy', side * w * 0.17, y + rise / 2, edge * d / 2, 0.1, rise, 0.36)
        }
        const line = i % 2 === 0 ? 'gold' : 'cyan'
        part(line, 0, y + rise * 0.54, edge * (d / 2 + 0.16), 0.14, rise * 0.78, 0.12)
      }
    }
    const w = width * 0.45, d = depth * 0.42
    part('hull', 0, roof + 0.62, 0, w, 1.26, d)
    part('gold', 0, roof + 1.31, 0, w, 0.15, d)
    part('glass', 0, roof + 1.77, 0, w * 0.7, 0.83, d * 0.7)
    for (let k = -1; k <= 1; k++) {
      part('steel', k * 0.58, roof + 1.64, 0, 0.19, k === 0 ? 4.21 : 2.63, d * 0.76)
    }
    kit.glow(point(0, roof + 1.31, d / 2), 7.5, 0xffae41, 0.62)
  })
}

export function buildSql(kit: MetroKit): void {
  waterfront(kit)
  roads(kit)
  offices(kit)
  const walls = curtainWalls(kit)
  const glass = officeGlass()
  for (let i = 0; i < towers.length; i++) tower(kit, walls.quad, glass, i)
  walls.finish()
  annexes(kit, glass)
}
