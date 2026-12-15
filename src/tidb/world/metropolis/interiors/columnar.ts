// SPDX-License-Identifier: Apache-2.0

import * as THREE from 'three'
import type { Finish, MetroKit, XYZ } from '../kit'

export const columnarPins: readonly XYZ[] = [
  [-28.7, 19.5, -4], [-11.1, 17.8, -6], [8.7, 18.5, -5], [27.5, 19.8, -3],
]

const TAU = Math.PI * 2
const CYAN = 0x21e5ff
const VIOLET = 0xa967ff
const GOLD = 0xffb049
const FIELDS = [0x79a3c5, CYAN, 0x6583af, VIOLET]
const columnX = (i: number) => -16.95 + 3.9 * i
const clamp = (x: number) => Math.max(0, Math.min(1, x))
const active = (t: number) => clamp(Math.min(t, 1 - t) * 8)

function illumination(k: MetroKit, step: number, hex: number) {
  const color = new THREE.Color(hex)
  const lamp = new THREE.MeshBasicMaterial({ color })
  k.animate(t => { lamp.color.copy(color).multiplyScalar(0.28 + active(t - step) * 1.92) })
  return lamp
}

// Column cells, scan heads, aggregate bars and all in-flight blocks share a
// single dynamic mesh. Derive every pose directly from the four-step clock.
function blocks(k: MetroKit) {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 256)
  mesh.frustumCulled = false
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  k.root.add(mesh)
  const pose = new THREE.Matrix4()
  const tint = new THREE.Color()
  const frames: Array<(time: number) => void> = []
  let n = 0
  function put(hex: number, gain: number, x: number, y: number, z: number, w: number, h: number, d: number) {
    pose.makeScale(w, h, d).setPosition(x, y, z)
    mesh.setMatrixAt(n, pose)
    mesh.setColorAt(n++, tint.setHex(hex).multiplyScalar(gain))
  }
  function route(
    lamp: Finish, hex: number, start: number, duration: number, count: number,
    a: XYZ, b: XYZ, c: XYZ, d: XYZ,
  ) {
    const path = new THREE.CubicBezierCurve3(
      new THREE.Vector3(...a), new THREE.Vector3(...b), new THREE.Vector3(...c), new THREE.Vector3(...d),
    )
    k.add(lamp, new THREE.TubeGeometry(path, 28, 0.128, 6))
    const p = new THREE.Vector3()
    frames.push(time => {
      const t = (time - start) / duration
      if (t <= 0 || t >= 1) return
      // Tapered trails show direction even when parked at the step midpoint.
      for (let i = 0; i < count; i++) {
        for (let j = 0; j < 3; j++) {
          const u = (t * 1.57 + i / count + 1 + a[2] * 0.007 - j * 0.049) % 1
          const size = (0.77 - j * 0.17) * active(t) * active(u)
          if (size < 0.04) continue
          path.getPoint(u, p)
          put(j === 0 ? 0xeaffff : hex, 1.92 - j * 0.31, p.x, p.y, p.z, size, size, size)
        }
      }
    })
  }
  function update(t: number) {
    n = 0
    for (let i = 0; i < frames.length; i++) frames[i](t % 4)
    mesh.count = n
    mesh.instanceMatrix.needsUpdate = true
    mesh.instanceColor!.needsUpdate = true
  }
  return {
    put, route, frames,
    install() {
      update(0)
      mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage)
      k.animate(update)
    },
  }
}

type Blocks = ReturnType<typeof blocks>

// The front hemisphere and its supports have been removed. The rear half
// retains the triangular glazing, five radial trusses and cut metal rim.
function dome(k: MetroKit, x: number, z: number, lamp: Finish, pane: Finish): void {
  const r = 7.36, spring = 10.5
  const point = (angle: number, pitch: number): XYZ => [
    x + r * Math.cos(angle) * Math.cos(pitch),
    spring + r * Math.sin(pitch),
    z - r * Math.sin(angle) * Math.cos(pitch),
  ]
  k.drum('steel', [x, 0.53, z], r + 0.62, 1.06, 40, r + 0.32)
  k.drum('black', [x, 1.49, z], r + 0.16, 0.86, 40)
  k.drum('glass', [x, 2, z], r - 0.12, 0.22, 40)
  k.ring(lamp, [x, 1.55, z], r + 0.21, 0.16, undefined, 40)
  k.ring('alloy', [x, 2.18, z], r - 0.3, 0.13, undefined, 40)
  for (let i = 0; i < 32; i++) {
    const a = i * TAU / 32
    k.box(i % 4 ? 'hull' : 'alloy', [x + r * Math.sin(a), 1.5, z + r * Math.cos(a)],
      [0.69, 1.17, 0.89], [0, a, 0])
  }
  k.add(pane, new THREE.SphereGeometry(r, 16, 6, Math.PI, Math.PI, 0, Math.PI / 2), [x, spring, z])
  k.add(pane, new THREE.CylinderGeometry(r, r, spring - 2, 16, 1, true, Math.PI / 2, Math.PI),
    [x, (spring + 2) / 2, z])
  for (let i = 0; i <= 16; i++) {
    const a = i * Math.PI / 16
    const foot: XYZ = [x + r * Math.cos(a), 2, z - r * Math.sin(a)]
    if (i % 4 === 0) {
      k.beam('alloy', foot, point(a, 0), 0.34, 8)
      k.beam(lamp, [foot[0], 2, foot[2] + 0.34], [foot[0], spring, foot[2] + 0.34], 0.1)
      k.glow(point(a, 0), 4.4, CYAN, 0.52)
    }
    for (let j = 0; j < 6; j++) {
      const b = j * Math.PI / 12, next = b + Math.PI / 12
      const q = point(a, b)
      k.beam(i % 4 === 0 ? 'alloy' : 'glass', q, point(a, next), i % 4 === 0 ? 0.18 : 0.08)
      if (i === 16) continue
      const right = a + Math.PI / 16
      k.beam(j % 2 ? 'steel' : lamp, q, point(right, b), j === 0 ? 0.19 : 0.074)
      if (j < 5) k.beam(lamp, q, point(right, next), 0.065, 4)
    }
  }
}

function learner(k: MetroKit, data: Blocks, pane: Finish): void {
  const lamp = illumination(k, 0, CYAN)
  const x = -28.7
  dome(k, x, -4, lamp, pane)
  // The amber TiKV source has one outbound replication stream. There is no
  // return vote, nor a client-write path into the column store.
  const source: XYZ = [-33.25, 6.24, 10.6]
  for (let i = 0; i < 4; i++) {
    const y = 0.8 + i * 1.49
    k.drum('hull', [source[0], y, source[2]], 3.35, 1.55, 12, 3.11)
    k.drum('black', [source[0], y + 0.49, source[2]], 3.31, 0.48, 12)
    k.ring('amber', [source[0], y + 0.47, source[2]], 3.34, 0.103, undefined, 12)
    for (let j = 0; j < 12; j++) {
      const a = (j + 0.5) * TAU / 12
      const pos: XYZ = [source[0] + Math.sin(a) * 3.15, y - 0.16, source[2] + Math.cos(a) * 3.15]
      k.box('steel', pos, [1.15, 0.69, 0.25], [0, a, 0])
      k.box(j % 3 ? 'black' : 'gold', pos, [0.78, 0.22, 0.33], [0, a, 0])
    }
  }
  k.drum('glass', source, 2.45, 0.51, 20)
  k.ring('gold', [source[0], 6.53, source[2]], 1.72, 0.23, undefined, 24)
  k.glow([source[0], 6.6, source[2]], 6, GOLD, 0.55)
  data.route(lamp, GOLD, 0, 0.88, 3, source, [-34.6, 10.1, 9], [-34.4, 10.1, 4], [-33.6, 7.63, -1.8])
  for (const sign of [-1, 1]) {
    k.box('steel', [x + sign * 4.89, 7.34, -4], [0.51, 10.43, 5.78])
    k.box(lamp, [x + sign * 4.89, 7.34, -1.07], [0.27, 9.56, 0.16])
  }
  k.box('black', [x, 2.64, -4], [10.7, 0.95, 6.38])
  k.box('alloy', [x, 12.37, -4], [10.4, 0.32, 6.13])
  k.box('black', [x, 12.64, -4], [9.75, 0.36, 5.78])
  for (let i = -5; i <= 5; i++) {
    k.box(i === 0 ? lamp : 'steel', [x + 0.8 * i, 12.87, -4], [0.41, 0.19, 4.47])
  }
  for (let row = 0; row < 6; row++) {
    const y = 3.55 + row * 1.52
    k.box('hull', [x, y, -4], [9.24, 1.24, 5.28])
    k.box('steel', [x, y - 0.57, -3.9], [9.24, 0.18, 5.52])
  }
  data.frames.push(t => {
    for (let row = 0; row < 6; row++) {
      const progress = clamp((t - row * 0.104) * 6)
      const strength = 0.11 + 0.66 * progress + active(t - row * 0.104) * (1 - progress) * 3
      for (let i = 0; i < 4; i++) {
        data.put(FIELDS[i], strength, x + (i - 1.5) * 2.21, 3.58 + row * 1.52, -1.3, 1.91, 0.83, 0.32)
      }
    }
  })
  // One field per conduit. Each colour arrives in its own vertical stack.
  for (let i = 0; i < 4; i++) {
    const dx = x + (i - 1.5) * 2.21
    const z = 18.65 - i * 2.05
    data.route(lamp, FIELDS[i], 0.28, 0.72, 3,
      [dx, 3.55, -1.16], [dx, 3.55, z], [columnX(i), 1.82 + i * 0.63, z], [columnX(i), 2.6 + i * 0.63, 8.78])
  }
}

function columns(k: MetroKit, data: Blocks, pane: Finish): void {
  const lamps = [illumination(k, 1, CYAN), illumination(k, 1, VIOLET)]
  k.box('hull', [-11.1, 0.55, -2.2], [16.14, 1.1, 25.1])
  k.box('black', [-11.1, 1.23, -2.2], [15.7, 0.36, 24.6])
  for (let i = 0; i < 4; i++) {
    const x = columnX(i)
    const selected = i === 1 || i === 3
    const trim = selected ? lamps[i >> 1] : 'steel'
    for (const bank of [0, 1]) {
      const n = bank ? 4 : 8
      const z = bank ? 6.2 : -7
      const h = n * 1.56
      k.box('steel', [x, 1.77, z], [3.62, 0.85, 5.96])
      k.box('black', [x, 2.15 + h / 2, z - 2.15], [3.25, h, 0.62])
      k.box('alloy', [x, 2.44 + h, z], [3.34, 0.36, 5.16])
      k.box(trim, [x, 2.69 + h, z], [2.32, 0.16, 4.32])
      for (const side of [-1, 1]) {
        k.box('hull', [x + side * 1.51, 2.16 + h / 2, z], [0.26, h, 5.06])
        k.box(trim, [x + side * 1.51, 2.16 + h / 2, z + 2.54], [0.2, h, 0.11])
      }
      for (let j = 0; j < n; j++) {
        const y = 2.96 + j * 1.56
        k.box('glass', [x, y, z], [2.94, 1.32, 4.28])
        k.box('alloy', [x, y - 0.72, z], [2.89, 0.1, 4.45])
      }
      if (selected) {
        k.box(pane, [x, 2.16 + h / 2, z + 2.49], [2.92, h, 0.11])
        k.glow([x, h + 2.8, z + 1.31], 5, FIELDS[i], 0.41)
      }
      data.frames.push(t => {
        const sweep = clamp((t - 1.05) / 0.88) * (n - 1)
        for (let j = 0; j < n; j++) {
          const glow = selected ? active(t - 1) * clamp(1.4 - Math.abs(sweep - j)) : 0
          const applied = clamp((t - 0.26) * 2.3 - j * 0.085)
          const gain = 0.03 + applied * (selected ? 0.52 + 1.81 * glow : 0.21)
          const y = 2.96 + j * 1.56
          data.put(FIELDS[i], gain, x, y, z + 2.22, 2.55, 1.02, 0.36)
        }
        if (selected) {
          const y = 2.96 + sweep * 1.56
          data.put(0xe3fcff, 0.27 + 2.6 * active(t - 1), x, y, z + 2.77, 3.55, 0.35, 0.36)
        }
      })
      if (!selected) continue
      const offset = i === 1 ? 1 : -1
      const y = (bank ? 6.45 : 11.3) + 1.21 * offset
      data.route(trim, FIELDS[i], 1.14, 0.86, 2,
        [x, y, z + 2.68], [x + 1.9, y, z + 5.7], [-1, y, z + 6.1],
        [2.24, (bank ? 6.3 : 9.6) + offset, (bank ? 8 : -8) - offset])
    }
  }
}

function exchange(k: MetroKit, data: Blocks, pane: Finish): void {
  const lamps = [illumination(k, 2, CYAN), illumination(k, 2, VIOLET)]
  const colors = [CYAN, VIOLET]
  const at = (end: number, lane: number): XYZ => [end ? 15.31 : 2.24, lane ? 6.3 : 9.6, lane ? 8 : -8]
  for (let lane = 0; lane < 2; lane++) {
    const [x, y, z] = at(0, lane)
    k.box('deck', [8.78, 0.4, z], [19.34, 0.8, 9.11])
    for (const side of [-1, 1]) {
      k.box('steel', [8.78, 0.92, z + side * 4.03], [19.43, 0.4, 0.62])
      k.box(lamps[lane], [8.78, 1.14, z + side * 4.03], [19.45, 0.08, 0.2])
    }
    for (let i = 0; i < 12; i++) {
      k.box('black', [8.78, 0.82, z + (i - 5.5) * 0.56], [4.4, 0.09, 0.31])
    }
    for (let end = 0; end < 2; end++) {
      const cx = at(end, lane)[0]
      k.drum('steel', [cx, 1.62, z], 3.76, 1.69, 12, 3.33)
      k.drum('black', [cx, 2.26, z], 3.45, 0.71, 24)
      k.drum('glass', [cx, 1 + y / 2, z], 2.09, y - 1.88, 20)
      k.add(pane, new THREE.CylinderGeometry(3.01, 3.01, y - 2.17, 24, 1, true), [cx, 1.24 + y / 2, z])
      for (let j = 0; j < 12; j++) {
        const a = j * TAU / 12
        const r = j % 3 === 0 ? 3 : 2.21
        const finish = j % 3 === 0 ? 'steel' : lamps[end ? lane : j % 2]
        k.box(finish, [cx + r * Math.sin(a), y / 2 + 1.26, z + r * Math.cos(a)],
          [0.49, y - 2.35, 0.4], [0, a, 0])
      }
      k.drum('alloy', [cx, y + 0.17, z], 3.14, 0.62, 24, 2.84)
      k.drum('black', [cx, y + 0.54, z], 2.56, 0.25, 24)
      for (const v of [0.17, 0.78]) {
        const band: XYZ = [cx, 2.54 + (y - 2.54) * v, z]
        k.ring('steel', band, 3.07, 0.19, undefined, 24)
        k.ring('alloy', [cx, band[1] + 0.24, z], 3.07, 0.08, undefined, 24)
      }
      for (let j = 0; j < 3; j++) {
        k.ring(lamps[end ? lane : j % 2], [cx, y + 0.77 + j * 0.52, z], 2.57 - j * 0.68, 0.18, undefined, 24)
      }
      k.glow([cx, y + 1.51, z], 8, colors[lane], 0.76)
    }

    // Two scan tasks each send partial sums to both hash partitions. A
    // destination colour denotes a group, independently of the source task.
    for (let target = 0; target < 2; target++) {
      const [tx, ty, tz] = at(1, target)
      const lift = lane === target ? 1.7 : lane ? 10.85 : -2.35
      data.route(lamps[target], colors[target], 2, 1, 3,
        [x, y + 1.53, z], [x + 5.5, y + lift, z], [tx - 5.5, ty + lift, tz], [tx, ty + 1.53, tz])
    }
  }
}

function reduce(k: MetroKit, data: Blocks, pane: Finish): void {
  const x = 27.5, z = -3
  const lamp = illumination(k, 3, CYAN)
  const output = illumination(k, 3, GOLD)
  dome(k, x, z, lamp, pane)
  k.drum('steel', [x, 2.58, z], 5.49, 1.02, 24, 5.1)
  k.drum('black', [x, 3.28, z], 4.81, 0.62, 24)
  k.ring(lamp, [x, 3.65, z], 4.77, 0.17, undefined, 24)
  for (let i = 0; i < 2; i++) {
    const cx = x + (i ? 2 : -2)
    const hex = i ? VIOLET : CYAN
    const trim = i ? illumination(k, 3, hex) : lamp
    data.route(trim, hex, 3, 0.44, 3,
      [15.31, i ? 7.92 : 11.3, i ? 8 : -8], [20.4, 10.5, i ? 9.2 : -8],
      [cx, 6, 3.5], [cx, 3.83, z])
    k.box(pane, [cx, 8.51, z], [3.34, 9.93, 4.63])
    k.box('hull', [cx, 8.51, z - 2.44], [3.52, 10.05, 0.42])
    k.box('alloy', [cx, 13.57, z], [3.62, 0.33, 5.11])
    k.box(trim, [cx, 13.85, z], [2.85, 0.28, 4.18])
    for (const sign of [-1, 1]) {
      const edge = cx + sign * 1.68
      k.beam('alloy', [edge, 3.58, z + 2.29], [edge, 13.6, z + 2.29], 0.14)
      k.beam(trim, [edge, 3.58, z + 2.44], [edge, 13.6, z + 2.44], 0.062)
    }
    for (let j = 0; j < 11; j++) {
      k.box('steel', [cx + (i ? 1.84 : -1.84), 4 + j * 0.88, z], [0.31, 0.14, 4.49])
      k.box('black', [cx, 3.61 + j * 0.88, z + 2.2], [3.26, 0.14, 0.18])
      k.box('glass', [cx, 4 + j * 0.88, z - 2.19], [3.18, 0.72, 0.15])
    }
    data.frames.push(t => {
      const rise = clamp((t - 3.075 - i * 0.024) / 0.34) * (i ? 7 : 11)
      for (let j = 0; j < 11; j++) {
        const h = 0.76 * clamp(rise - j)
        if (h > 0) data.put(hex, 0.68 + j * 0.08, cx, 3.67 + j * 0.88 + h * 0.5, z, 3.13, h, 4.16)
      }
    })
  }
  // A compact, two-field result leaves the final aggregation for TiDB.
  const target: XYZ = [33.08, 6.1, 11.12]
  k.box('steel', [33.08, 0.75, 11.12], [7.23, 1.5, 7.86])
  k.box('window', [33.08, 3.64, 11.12], [5.62, 4.5, 5.98])
  k.box('black', target, [6.25, 0.79, 6.66])
  k.box(output, [33.08, 6.55, 11.12], [5.4, 0.18, 5.84])
  k.box('glass', [33.08, 6.68, 11.12], [4.86, 0.17, 5.21])
  k.glow([33.08, 6.87, 11.12], 7.1, GOLD, 0.62)
  for (const sign of [-1, 1]) {
    k.box('alloy', [33.08 + 2.86 * sign, 3.45, 14.1], [0.61, 4.58, 0.68])
    data.route(output, sign > 0 ? VIOLET : CYAN, 3.45, 0.55, 2,
      [x + sign * 2, 4, 0], [x + sign * 2, 4.6, 8.8], [24 + sign, 6.52, 11.12],
      [33, 6.82, 11.12 - sign * 1.09])
  }
}

function services(k: MetroKit): void {
  // The casing is cut across the front edge, exposing a split coolant header
  // and the heat sinks beneath the memory and processor banks.
  for (const side of [-1, 1]) {
    const z = 15.98 + 0.44 * side
    k.pipe('steel', [[-28.8, 0.56, 12.4], [-25.9, 0.56, z], [23.31, 0.56, z], [26.36, 0.56, 12.4]], 0.28)
    k.pipe('glass', [[-28.8, 0.83, 12.4], [-25.9, 0.83, z], [23.31, 0.83, z], [26.36, 0.83, 12.4]], 0.08)
  }
  for (const x of [-28.8, 26.36]) {
    k.box('steel', [x, 0.68, 12.4], [1.68, 1.36, 1.98])
    k.box('black', [x, 1.42, 12.4], [1.36, 0.17, 1.68])
    k.box('ice', [x, 1.52, 12.4], [0.91, 0.07, 0.31])
  }
  for (let i = 0; i < 10; i++) {
    const x = -24.38 + i * 5.17
    k.box('hull', [x, 0.56, 15.98], [0.94, 1.09, 1.82])
    k.box('alloy', [x, 1.13, 15.98], [0.51, 0.17, 1.66])
    if (i % 2 === 0) k.box('cyan', [x, 0.72, 16.92], [0.63, 0.21, 0.11])
  }
  for (const x of [-10.97, 8.84]) {
    k.box('black', [x, 0.21, 13.9], [12.85, 0.42, 1.91])
    for (let i = -10; i <= 10; i++) {
      k.box('steel', [x + i * 0.6, 0.51, 13.9], [0.25, 0.29, 1.75])
    }
  }
}

export function buildColumnarInterior(kit: MetroKit): void {
  const data = blocks(kit)
  const pane = new THREE.MeshBasicMaterial({
    color: 0x33abfc, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false,
  })
  services(kit)
  learner(kit, data, pane)
  columns(kit, data, pane)
  exchange(kit, data, pane)
  reduce(kit, data, pane)
  data.install()
}
