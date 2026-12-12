// SPDX-License-Identifier: Apache-2.0

import * as THREE from 'three'
import { METROPOLIS } from '../layout'
import type { Finish, MetroKit, XYZ } from './kit'

const { tidb, pd, tiflash, tikv, tiproxy, ring } = METROPOLIS
const sides = [-1, 1] as const
type Section = readonly (readonly [lateral: number, height: number])[]

// Deck, barriers, piers and vehicles all follow the same arc-length samples.
// Local +Z is forward, +X crosses the lane, and the surface is at local Y=0.
class Road {
  readonly length: number
  private readonly stations
  private readonly transform = new THREE.Matrix4()

  constructor(
    curve: THREE.Curve<THREE.Vector3>,
    readonly width: number,
    readonly light: Finish,
    readonly segments = 1,
  ) {
    this.length = curve.getLength()
    this.stations = curve.getSpacedPoints(segments).map((p, i) => {
      const tangent = curve.getTangentAt(i / segments)
      const horizontal = Math.hypot(tangent.x, tangent.z)
      return { p, x: tangent.z / horizontal, z: -tangent.x / horizontal }
    })
  }

  pose(matrix: THREE.Matrix4, distance: number, lateral: number, sign = 1): THREE.Matrix4 {
    const u = THREE.MathUtils.clamp(distance / this.length, 0, 1) * this.segments
    const index = Math.min(Math.floor(u), this.segments - 1)
    const t = u - index
    const a = this.stations[index], b = this.stations[index + 1]
    const vx = THREE.MathUtils.lerp(a.x, b.x, t)
    const vz = THREE.MathUtils.lerp(a.z, b.z, t)
    const inverse = 1 / Math.sqrt(vx * vx + vz * vz)
    const x = vx * inverse, z = vz * inverse
    const y = (b.p.y - a.p.y) / (this.length / this.segments)
    const h = Math.sqrt(1 - y * y)
    return matrix.set(
      sign * x,  y * z, -sign * z * h, THREE.MathUtils.lerp(a.p.x, b.p.x, t) + x * lateral,
      0,         h,      sign * y,     THREE.MathUtils.lerp(a.p.y, b.p.y, t),
      sign * z, -y * x,  sign * x * h, THREE.MathUtils.lerp(a.p.z, b.p.z, t) + z * lateral,
      0,         0,      0,            1,
    )
  }

  point(distance: number, lateral = 0, height = 0): XYZ {
    const m = this.pose(this.transform, distance, lateral).elements
    return [m[12], m[13] + height, m[14]]
  }

  yaw(distance: number): XYZ {
    const m = this.pose(this.transform, distance, 0).elements
    return [0, Math.atan2(m[8], m[10]), 0]
  }

  // Independent faces keep hard edges across the profile, smooth normals
  // along the highway, and no seams between consecutive spans.
  sweep(kit: MetroKit, finish: Finish, profile: Section): void {
    const vertices: number[] = [], indices: number[] = [], uvs: number[] = []
    const repeats = Math.round(this.length / 6.5)
    for (let j = 1; j < profile.length; j++) {
      for (let i = 0; i <= this.segments; i++) {
        const at = this.length * i / this.segments
        const k = vertices.length / 3
        vertices.push(...this.point(at, ...profile[j - 1]), ...this.point(at, ...profile[j]))
        const v = i * repeats / this.segments
        uvs.push(profile[j - 1][0] / this.width + 0.5, v, profile[j][0] / this.width + 0.5, v)
        if (i) indices.push(k - 2, k, k + 1, k - 2, k + 1, k - 1)
      }
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
    geometry.setIndex(indices)
    geometry.computeVertexNormals()
    kit.add(finish, geometry)
  }
}

function approach(to: XYZ, radius: number, width: number, light: Finish): Road {
  const from = new THREE.Vector3(...tidb)
  const end = new THREE.Vector3(...to)
  const direction = end.clone().sub(from).normalize()
  from.addScaledVector(direction, 49.25)
  end.addScaledVector(direction, 1 - radius)
  return new Road(new THREE.LineCurve3(from, end), width, light)
}

function beltway(crossings: readonly Road[], rail: Finish): Road {
  const controls: THREE.Vector3[] = []
  const n = 160
  for (let i = 0; i < n; i++) {
    const a = Math.PI * 2 * i / n
    let x = ring.x + ring.rx * Math.cos(a)
    let z = ring.z + ring.rz * Math.sin(a)
    // Ease around the outer TiFlash quay and the near-side gate scanner.
    const quay = Math.abs(z - tiflash[2])
    if (x < 0 && quay < 70) x -= 2.4 * (1 + Math.cos(quay * Math.PI / 70))
    const gate = Math.abs(x - (tiproxy[0] + 17))
    if (z > tidb[2] && gate < 61) z += 3.8 * (1 + Math.cos(gate * Math.PI / 61))
    // Grade-separated crossings. The ring returns to its normal elevation
    // with a horizontal tangent at either end of each approach ramp.
    let lift = 0
    if (z > tidb[2]) {
      for (const road of crossings) {
        for (let s = 0; s <= road.length; s += 4) {
          const [px, , pz] = road.point(s)
          const d = Math.hypot(x - px, z - pz)
          if (d < 48) lift = Math.max(lift, 2.1 * (1 + Math.cos(d * Math.PI / 48)))
        }
      }
    }
    controls.push(new THREE.Vector3(x, ring.y + lift, z))
  }
  const loop = new THREE.CatmullRomCurve3(controls, true)
  loop.arcLengthDivisions = 768
  return new Road(loop, 9, rail, 256)
}

// Repeat one dashed lane marking along each road. Mipmaps keep the paint
// legible near the horizon without thousands of coplanar strips.
function asphalt(divided: boolean): THREE.MeshStandardMaterial {
  const size = 128
  const data = new Uint8Array(size * size * 4)
  let state = 425
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = Math.abs((x + 0.5) / size - 0.5)
      const yellow = u > 0.006 && u < 0.029
      const white = (u > 0.406 && u < 0.425) ||
        (divided && u > 0.202 && u < 0.232 && y > 23 && y < 104)
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0
      const shade = (state >>> 28) - 8 + Math.sin(u * Math.PI * (divided ? 18 : 9)) * 3
      const rgb = yellow ? [255, 182, 66] : white ? [226, 234, 239]
        : [78 + shade, 89 + shade, 100 + shade]
      data.set([...rgb, 255], (y * size + x) * 4)
    }
  }
  const map = new THREE.DataTexture(data, size, size)
  map.colorSpace = THREE.SRGBColorSpace
  map.wrapT = THREE.RepeatWrapping
  map.generateMipmaps = true
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.magFilter = THREE.LinearFilter
  map.anisotropy = 4
  map.needsUpdate = true
  return new THREE.MeshStandardMaterial({
    map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.37, roughness: 0.83,
  })
}

function buildDeck(kit: MetroKit, road: Road, pavement: Finish): void {
  const half = road.width / 2
  const edge = half - 0.25
  const end = road.length
  road.sweep(kit, 'hull', [
    [half, 0], [half, -0.77], [half - 1.05, -1.57],
    [1.05 - half, -1.57], [-half, -0.77], [-half, 0],
  ])
  road.sweep(kit, pavement, [[-half, 0], [half, 0]])
  for (const side of sides) {
    const e = side * edge
    road.sweep(kit, 'steel', [[e - 0.23, 0], [e - 0.23, 0.36], [e + 0.23, 0.36], [e + 0.23, 0]])
    road.sweep(kit, road.light, [[e - 0.12, 0.74], [e - 0.12, 0.91], [e + 0.12, 0.91], [e + 0.12, 0.74]])
    const fascia = side * (half + 0.035)
    road.sweep(kit, road.light, [[fascia, -0.35 + side * 0.065], [fascia, -0.35 - side * 0.065]])

    const count = Math.ceil(end / 4)
    for (let i = 0; i < count; i++) {
      const d = (i + 0.5) * end / count
      kit.box('alloy', road.point(d, e, 0.57), [0.18, 0.5, 0.18], road.yaw(d))
    }
  }
}

function pier(kit: MetroKit, road: Road, d: number): void {
  const [x, y, z] = road.point(d)
  const span = road.width * 0.32
  const rotation = road.yaw(d)
  const collar = y - 4.4
  // A submerged footing, navigation band, tapered column and forked cap.
  kit.drum('black', [x, 0.23, z], 2.23, 1.26, 10, 2.06)
  kit.drum('steel', [x, 0.93, z], 1.95, 0.39, 10)
  kit.drum('hull', [x, (collar + 1.1) / 2, z], 1.38, collar - 1.1, 8, 0.91)
  kit.drum('amber', [x, 1.29, z], 1.42, 0.14, 8)
  kit.box('steel', road.point(d, 0, -4.45), [2.35, 0.87, 2.27], rotation)
  kit.box('black', road.point(d, 0, -1.81), [span * 2 + 0.98, 0.61, 2.42], rotation)
  for (const side of sides) {
    kit.beam('steel', road.point(d, side * 0.31, -4.76), road.point(d, side * span, -1.82), 0.69, 8)
    kit.box('alloy', road.point(d, side * span, -2.12), [1.12, 0.33, 2.53], rotation)
    kit.box('steel', road.point(d + side * 4.3, 0, -1.7), [span * 2 + 0.77, 0.37, 0.65], rotation)
    for (const end of sides) {
      kit.beam('alloy', road.point(d, side * 0.78, -5.37),
        road.point(d + end * 4.3, side * span, -1.72), 0.24, 6)
    }
  }
}

function furnish(kit: MetroKit, road: Road, isRing = false): void {
  const spans = Math.round(road.length / 22)
  const step = road.length / spans
  for (let i = 0; i < spans; i++) {
    const d = (i + 0.5) * step
    const [x, y, z] = road.point(d)
    if (Math.hypot(x - tiproxy[0], z - tiproxy[2]) < 16) continue
    if (!isRing || y < ring.y + 3.2) pier(kit, road, d)
    // Swan-neck luminaires alternate banks along the perimeter highway.
    for (const side of sides) {
      if (isRing && (i % 2 === 0) !== (side === 1)) continue
      const rail = road.width / 2 - 0.27
      const foot = road.point(d, side * rail, 0.3)
      const elbow = road.point(d, side * (rail + 0.32), 3.75)
      const bulb = road.point(d, side * (rail - 0.77), 4.05)
      kit.beam('alloy', foot, elbow, 0.105)
      kit.beam('steel', elbow, bulb, 0.14)
      kit.box('white', bulb, [0.86, 0.19, 0.38], road.yaw(d))
      kit.glow(bulb, 5, road.light === 'ice' ? 0x72eaff : 0xffd29b, 0.63)
    }
  }
}

function arch(kit: MetroKit, road: Road): void {
  const spring = 13
  const span = road.length - spring * 2
  const bays = 28
  const rib = (side: number, i: number, offset = 0): XYZ => {
    const t = i / bays
    const rise = 4 * t * (1 - t)
    return road.point(spring + span * t, side * (4.22 - 0.58 * rise), 0.45 + 24 * rise + offset)
  }
  for (const side of sides) {
    for (let i = 0; i < bays; i++) {
      const here = rib(side, i), next = rib(side, i + 1)
      const lower = rib(side, i, -1.84), lowerNext = rib(side, i + 1, -1.84)
      kit.beam('alloy', here, next, 0.61, 10)
      kit.beam('ice', rib(side, i, 0.51), rib(side, i + 1, 0.51), 0.23, 6)
      kit.beam('steel', lower, lowerNext, 0.34, 8)
      kit.beam('cyan', i % 2 === 0 ? lower : here, i % 2 === 0 ? next : lowerNext, 0.13)
      if (i === 0) continue
      const d = spring + span * i / bays
      const foot = road.point(d, side * 4.11, 0.32)
      kit.beam('ice', lower, foot, 0.085)
      kit.box('alloy', foot, [0.66, 1.45, 0.64], road.yaw(d))
      if (side === 1 && i % 2 === 0 && i >= 4 && i <= bays - 4) {
        kit.beam('steel', rib(-1, i), here, 0.29, 6)
        kit.beam('alloy', rib(-1, i - 2), here, 0.12)
        kit.beam('alloy', rib(1, i - 2), rib(-1, i), 0.12)
      }
    }
    const beacon = rib(side, bays / 2, 1)
    kit.drum('red', beacon, 0.26, 0.72, 6)
    kit.glow(beacon, 5.5, 0xff3b2b, 0.68)
  }
  pier(kit, road, spring)
  pier(kit, road, spring + span)
}

interface Vehicle {
  road: Road
  start: number
  lane: number
  heading: number
  speed: number
}

// Build the opaque chassis only once per vehicle type. The instance color
// changes the paint while the dark glass, axles and tyres stay in shadow.
function bodywork(bus: boolean, width: number, length: number): THREE.BufferGeometry {
  const block = new THREE.BoxGeometry()
  const positions: number[] = [], colors: number[] = [], indices: number[] = []
  function panel(color: number, y: number, z: number, w: number, h: number, l: number): void {
    const paint = new THREE.Color(color)
    const p = block.attributes.position
    const start = positions.length / 3
    for (let i = 0; i < p.count; i++) {
      positions.push(p.getX(i) * w, y + p.getY(i) * h, z + p.getZ(i) * l)
      colors.push(paint.r, paint.g, paint.b)
    }
    const faces = block.index!
    for (let i = 0; i < faces.count; i++) indices.push(start + faces.getX(i))
  }
  for (const side of sides) panel(0x101823, 0.18, side * length * 0.31, width + 0.05, 0.32, 0.39)
  panel(0xb5c2cb, 0.3, 0, width, 0.26, length)
  panel(0xffffff, bus ? 0.67 : 0.51, 0, width, bus ? 0.59 : 0.3, length - 0.08)
  if (bus) {
    panel(0x36637b, 1.24, 0, width - 0.05, 0.6, length - 0.12)
    for (let i = -2; i <= 2; i++) panel(0x162c3c, 1.24, i, width, 0.61, 0.12)
    panel(0xffffff, 1.59, 0, width, 0.16, length - 0.14)
    panel(0x748595, 1.72, -0.48, width * 0.68, 0.15, 1.67)
  } else {
    panel(0x27475f, 0.8, -0.12, width * 0.89, 0.35, length * 0.6)
    panel(0xf3f8fc, 0.99, -0.18, width * 0.84, 0.09, length * 0.42)
  }
  block.dispose()
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

// Paired light lenses and tapered, additive pools on the asphalt. Vertex
// alpha gives each lamp a short falloff without a rendered light per car.
function lamps(width: number, length: number): THREE.BufferGeometry {
  const positions: number[] = [], colors: number[] = [], indices: number[] = []
  for (const end of sides) {
    const color = end > 0 ? [2.55, 2.86, 3.1] : [3.6, 0.09, 0.035]
    for (const side of sides) {
      const x = side * width * 0.32
      const z = end * (length / 2 + 0.025)
      const reach = end > 0 ? 5.5 : -6.2
      const flare = end > 0 ? 0.45 : 0.19
      const start = positions.length / 3
      positions.push(
        x - 0.17, 0.38, z, x + 0.17, 0.38, z,
        x - 0.17, 0.63, z, x + 0.17, 0.63, z,
        x - 0.18, 0.29, z, x + 0.18, 0.29, z,
        x - flare, 0.14, z + reach, x + flare, 0.14, z + reach,
      )
      for (const alpha of [1, 1, 1, 1, 0.75, 0.75, 0, 0]) colors.push(...color, alpha)
      for (const k of [start, start + 4]) indices.push(k, k + 1, k + 2, k + 1, k + 2, k + 3)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4))
  geometry.setIndex(indices)
  return geometry
}

function fleet(kit: MetroKit, vehicles: Vehicle[], bus: boolean): void {
  const width = bus ? 1.54 : 1.18
  const length = bus ? 5.65 : 2.75
  const bodies = new THREE.InstancedMesh(bodywork(bus, width, length),
    new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.27, roughness: 0.4 }),
    vehicles.length)
  const lights = new THREE.InstancedMesh(lamps(width, length), new THREE.MeshBasicMaterial({
    transparent: true, depthWrite: false, vertexColors: true, blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide, forceSinglePass: true,
  }), vehicles.length)
  bodies.name = bus ? 'Express buses' : 'Cars'
  lights.name = bodies.name + ' · headlamps and taillights'
  bodies.frustumCulled = lights.frustumCulled = false
  bodies.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  lights.instanceMatrix = bodies.instanceMatrix
  const paint = bus ? [0xffc25d, 0x7feaff, 0xecfaff]
    : [0xb2c6d6, 0xe9fcff, 0x456385, 0xac3751, 0x407588, 0xf4ebda, 0xffb956]
  for (let i = 0; i < vehicles.length; i++) bodies.setColorAt(i, new THREE.Color(paint[i % paint.length]))
  kit.root.add(bodies, lights)

  const matrix = new THREE.Matrix4()
  let previous = -1
  function update(time: number): void {
    if (time === previous) return
    previous = time
    for (let i = 0; i < vehicles.length; i++) {
      const { road, start, lane, heading, speed } = vehicles[i]
      const progress = (start + time * speed) % road.length
      const at = heading === 1 ? progress : road.length - progress
      bodies.setMatrixAt(i, road.pose(matrix, at, lane, heading))
    }
    bodies.instanceMatrix.needsUpdate = true
  }
  update(0)
  kit.animate(update)
}

function traffic(kit: MetroKit, roads: readonly Road[]): void {
  const cars: Vehicle[] = [], buses: Vehicle[] = []
  let seed = 0
  for (const road of roads) {
    const lanes = road.width >= 9 ? 2 : 1
    for (const heading of sides) {
      for (let j = 0; j < lanes; j++) {
        // All vehicles in a lane share its speed so gaps can never close.
        const speed = 9.8 + heading * 0.65 - j * 1.94
        const lane = heading * (road.width / 2 - 0.65) * (j + 0.5) / lanes
        const gap = road.width === 9 ? 43 : 24
        const count = Math.max(3, Math.round(road.length / (gap + j * 4)))
        for (let i = 0; i < count; i++) {
          const jitter = Math.sin(++seed * 7.53) * 0.29
          const start = (i + 0.5 + jitter) * road.length / count
          const group = j === lanes - 1 && seed % 9 === 0 ? buses : cars
          group.push({ road, start, lane, heading, speed })
        }
      }
    }
  }
  fleet(kit, cars, false)
  fleet(kit, buses, true)
}

// Service bridges are city scenery. Only the separate overhead beams
// illustrate the placement and timestamp service.
function serviceBridge(kit: MetroKit, island: XYZ, radius: number, west: boolean): void {
  const from = new THREE.Vector3(...pd)
  const to = new THREE.Vector3(...island)
  const direction = to.clone().sub(from).normalize()
  from.addScaledVector(direction, 52)
  to.addScaledVector(direction, -radius)
  const edge = west ? 'cyan' : 'gold'
  const bridge = new Road(new THREE.LineCurve3(from, to), 5, edge)
  buildDeck(kit, bridge, 'steel')
  const spans = Math.ceil(bridge.length / 29)
  for (let i = 1; i < spans; i++) pier(kit, bridge, bridge.length * i / spans)
  for (const side of sides) {
    const x = side * 2.44
    for (let i = 0; i < 28; i++) {
      const a = i / 28, b = (i + 1) / 28
      const crown = (t: number) => bridge.point(t * bridge.length, x,
        1 + (west ? 10 : 6) * Math.max(0, 1 - ((t - 0.5) * 3.5) ** 2))
      kit.beam(edge, crown(a), crown(b), 0.17)
      kit.beam('alloy', crown(a), bridge.point(a * bridge.length, x), 0.12)
      if (i % 4 === 0) kit.glow(bridge.point(a * bridge.length, x, 0.8), 8,
        west ? 0x51daff : 0xffbc60, 0.5)
    }
  }
}

export function buildBridges(kit: MetroKit): void {
  const scale = (285 - tidb[2]) / (tiproxy[2] - tidb[2])
  const gateway: XYZ = [tidb[0] + (tiproxy[0] - tidb[0]) * scale, tidb[1], 285]
  const ivory = new THREE.MeshBasicMaterial({ color: 0xffdfae })
  const causeway = approach(gateway, 1, 14, ivory)
  const east = new Road(new THREE.CatmullRomCurve3([
    new THREE.Vector3(14, 9, 51), new THREE.Vector3(49, 9, 76),
    new THREE.Vector3(72, 9, 101), new THREE.Vector3(81, 9, 141),
    new THREE.Vector3(100, 9, 191), new THREE.Vector3(142, 9, 247),
    new THREE.Vector3(157, 9, 285),
  ]), 7, ivory, 48)
  const perimeter = beltway([causeway, east], ivory)
  const analytical = approach(tiflash, 46, 8, 'ice')
  const roads = [perimeter, causeway, east, analytical, approach(pd, 28, 12, ivory), approach(tikv, 28, 8, 'gold')]
  const express = asphalt(true), local = asphalt(false)
  for (const road of roads) {
    buildDeck(kit, road, road.width >= 9 ? express : local)
    if (road === analytical) arch(kit, road)
    else furnish(kit, road, road === perimeter)
  }
  serviceBridge(kit, tiflash, 60, true)
  serviceBridge(kit, tikv, 82, false)
  traffic(kit, roads)
}
