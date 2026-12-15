// SPDX-License-Identifier: Apache-2.0
// TiCity changes Copyright 2026 TiCity contributors.

import * as THREE from 'three'
import type { Finish, MetroKit, XYZ } from '../kit'

export const proxyPins: readonly XYZ[] = [
  [-27.3, 17.5, -1.4], [-10.6, 18.4, -9.5], [6, 14.7, 4.6], [27, 18.5, -8.5],
]

const TAU = Math.PI * 2
const sides = [-1, 1] as const
const servers = [20.4, 27, 33.6]
const selected = 1
const mint = 0x47ffbe
const blue = 0x49dfff
const honey = 0xffb842
const phase = THREE.MathUtils.smoothstep

function lamp(k: MetroKit, color: number, intensity: (t: number) => number) {
  const tint = new THREE.Color(color)
  const material = new THREE.MeshBasicMaterial()
  k.animate(t => material.color.copy(tint).multiplyScalar(intensity(t)))
  return material
}

// Resample each fibre once. Both the glass and the directional packets use
// the resulting polyline, including on bends and when seeking backwards.
function fibre(k: MetroKit, style: Finish, points: XYZ[], radius = 0.18) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)))
  const route = curve.getSpacedPoints(Math.ceil(curve.getLength() / 0.82))
  const path = route.map(p => p.toArray() as XYZ)
  k.pipe('black', path.map(([x, y, z]): XYZ => [x, y - 1.24 * radius, z]), radius * 1.56)
  k.pipe(style, path, radius)
  return route
}

function packets(k: MetroKit) {
  const signals: {
    path: THREE.Vector3[]
    color: THREE.Color
    scale: number
    progress: (t: number) => number
  }[] = []
  // The point leads, with a tapered tail and a soft outer envelope. Use
  // the same geometry in both passes, independent of the number of signals.
  const geometry = new THREE.LatheGeometry([
    new THREE.Vector2(0, -2.5), new THREE.Vector2(0.27, -0.7),
    new THREE.Vector2(0.27, 0.05), new THREE.Vector2(0.64, 0.05),
    new THREE.Vector2(0, 1.18),
  ], 8)
  const cores = new THREE.InstancedMesh(geometry, new THREE.MeshBasicMaterial(), 16)
  const halos = new THREE.InstancedMesh(geometry, new THREE.MeshBasicMaterial({
    transparent: true, opacity: 0.19, depthWrite: false, blending: THREE.AdditiveBlending,
  }), 16)
  cores.name = 'TiProxy · connection and status signals'
  halos.name = 'TiProxy · fibre glow'
  cores.frustumCulled = halos.frustumCulled = false
  cores.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  halos.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  cores.setColorAt(0, new THREE.Color())
  halos.instanceColor = cores.instanceColor
  k.root.add(cores, halos)
  const point = new THREE.Vector3(), axis = new THREE.Vector3(), scale = new THREE.Vector3()
  const up = new THREE.Vector3(0, 1, 0)
  const turn = new THREE.Quaternion(), matrix = new THREE.Matrix4()
  k.animate(t => {
    let count = 0
    for (let i = 0; i < signals.length; i++) {
      const s = signals[i]
      const progress = s.progress(t)
      if (progress < 0 || progress > 1) continue
      const u = progress * (s.path.length - 1)
      const j = Math.min(s.path.length - 2, Math.floor(u))
      const a = s.path[j], b = s.path[j + 1]
      point.lerpVectors(a, b, u - j)
      axis.subVectors(b, a).normalize()
      turn.setFromUnitVectors(up, axis)
      scale.setScalar(s.scale)
      cores.setMatrixAt(count, matrix.compose(point, turn, scale))
      cores.setColorAt(count, s.color)
      scale.set(1.94 * s.scale, 1.22 * s.scale, 1.94 * s.scale)
      halos.setMatrixAt(count, matrix.compose(point, turn, scale))
      count++
    }
    cores.count = halos.count = count
    cores.instanceMatrix.needsUpdate = halos.instanceMatrix.needsUpdate = true
    cores.instanceColor!.needsUpdate = true
  })
  return (path: THREE.Vector3[], tint: number, scale: number, progress: (t: number) => number) =>
    signals.push({ path, color: new THREE.Color(tint).multiplyScalar(3.7), scale, progress })
}

// The two rims stand across the incoming cable. The local longitudinal axis
// passes through the socket and turns into the crossbar at the front.
function inlet(k: MetroKit, light: Finish) {
  const yaw = Math.atan2(4, 3)
  const p = (x: number, y: number, z: number): XYZ =>
    [-27.3 + 0.6 * x + 0.8 * z, 8.25 + y, -1.4 - 0.8 * x + 0.6 * z]
  const turn: XYZ = [0, yaw, 0]
  k.box('black', p(0, -7.69, 0), [15.6, 1.12, 9], turn)
  k.box('steel', p(0, -6.95, 0), [14.8, 0.48, 8.4], turn)
  for (const side of sides) {
    k.box('hull', p(side * 6.45, -4.36, 0), [1.7, 5.16, 5.38], turn)
    k.beam('alloy', p(side * 5.66, -6.6, 3.5), p(side * 6.4, -1.8, 1.65), 0.47, 8)
    k.beam(light, p(side * 5.71, -6.52, 3.95), p(side * 6.45, -1.8, 2.08), 0.12)
    const rim = (style: Finish, radius: number, tube: number, offset: number) =>
      k.add(style, new THREE.TorusGeometry(radius, tube, 7, 56), p(0, 0, side * offset), turn)
    rim('alloy', 6.18, 0.72, 1.94)
    rim('black', 6.12, 0.56, 2.33)
    rim(light, 5.54, 0.18, 2.63)
    rim('ice', 6.61, 0.075, 2.68)
  }
  for (let i = 0; i < 28; i++) {
    const a = TAU * i / 28
    const at = (r: number, z: number) => p(Math.cos(a) * r, Math.sin(a) * r, z)
    const rot: XYZ = [0, yaw, a]
    k.box('hull', at(6.14, 0), [1.61, 1.29, 4.12], rot)
    k.box(i % 4 === 0 ? 'alloy' : 'steel', at(7.02, 0), [0.35, 1.05, 3.8], rot)
    k.box('glass', at(7.24, 0), [0.13, 0.58, 2.7], rot)
    k.box(i % 4 === 0 ? 'white' : light, at(6.09, 2.93), [0.49, 0.77, 0.16], rot)
    k.box(light, at(5.25, 0), [0.12, 0.14, 3.84], rot)
    if (i % 4 === 0) k.glow(at(5.7, 3), 4.8, blue, 0.61)
  }
  const collar = new THREE.Group()
  collar.rotation.y = yaw
  collar.position.set(...p(0, 0, 2.49))
  const iris = new THREE.Group()
  collar.add(iris)
  k.root.add(collar)
  const arc = new THREE.TorusGeometry(4.71, 0.17, 5, 18, 0.34 * Math.PI)
  for (let i = 0; i < 4; i++) {
    const leaf = new THREE.Mesh(arc, k.mat(light))
    leaf.rotation.z = i * TAU / 4
    iris.add(leaf)
  }
  k.animate(t => {
    iris.rotation.z = TAU * phase(t, 0, 1)
    iris.scale.setScalar(1 - 0.14 * Math.sin(Math.PI * Math.min(1, t)))
  })
  // The client-side plug and its two strain-relief rails.
  k.box('black', p(0, -4.52, -9.68), [3.21, 7.42, 2.3], turn)
  k.box('steel', p(0, 0, -9.53), [3.62, 3.7, 2.35], turn)
  for (const h of [-0.78, 0.78]) {
    k.beam('black', p(0, h, -9), p(0, h, -7.3), 0.76, 12)
    k.beam(light, p(0, h, -7.65), p(0, h, -7.45), 0.81, 12)
  }
  k.glow(p(0, 0, 2), 14, blue, 0.35)
}

function availability(k: MetroKit, send: ReturnType<typeof packets>, status: Finish[]) {
  const x = -10.6
  k.box('black', [x, 0.61, -10.7], [17.8, 1.22, 9.4])
  k.box('hull', [x, 7.98, -11.3], [16.7, 13.64, 5.2])
  for (const side of sides) {
    const edge = x + side * 8.22
    k.box('steel', [edge, 7.95, -10.7], [0.67, 14.1, 6.6])
    k.box('alloy', [edge, 8.3, -7.26], [0.43, 12.86, 0.29])
    for (let j = 0; j < 5; j++) k.box('black', [edge, 3.3 + j * 2.4, -7], [0.74, 0.22, 0.5])
  }
  for (let i = 0; i < 3; i++) {
    const bx = x + (i - 1) * 5.23
    const ready = status[i]
    k.box('black', [bx, 8.17, -8.4], [4.84, 12.46, 1.4])
    k.box('glass', [bx, 9.52, -7.58], [4.36, 9.12, 0.29])
    k.box('steel', [bx, 14.95, -10.65], [4.92, 0.62, 6.78])
    k.ring(ready, [bx, 11.54, -7.28], 1.59, 0.13, [Math.PI / 2, 0, 0], 28)
    k.pipe(ready, [[bx - 0.86, 11.53, -7.11], [bx - 0.23, 10.88, -7.11],
      [bx + 0.91, 12.14, -7.11]], 0.18)
    for (let row = 0; row < 5; row++) {
      const y = 5.91 + row * 0.69
      k.box('black', [bx, y, -7.32], [3.77, 0.42, 0.18])
      for (let col = 0; col < 7; col++) {
        const lit = col < 6 - (row + i * 2) % 3
        k.box(lit ? ready : 'steel', [bx - 1.53 + col * 0.51, y, -7.2], [0.4, 0.24, 0.12])
      }
    }
    for (let j = 0; j < 8; j++) {
      k.box('hull', [bx, 3.15 + j * 0.19, -7.36], [3.95, 0.105, 0.81])
    }
    // Backplane reports travel only from the three rack monitors to the
    // eligibility display. They never carry an incoming client packet.
    const high = 15.8 + 0.94 * i
    const z = -13.8 + 1.17 * i
    const path = fibre(k, ready, [[servers[i], 13.5, z], [servers[i] - 1.8, high, z],
      [servers[i] - 5, high, z], [bx + 4, high, z], [bx + 1.1, high, z], [bx, 15.1, -11.7]], 0.125)
    send(path, mint, 0.86, t => (t - 1.01 - i * 0.1) / 0.54)
  }
  const scan = new THREE.Mesh(new THREE.BoxGeometry(15.28, 0.22, 0.25), k.mat('ice'))
  k.root.add(scan)
  k.animate(t => {
    scan.visible = t >= 1 && t < 2
    scan.position.set(x, 14 - 8.7 * phase(t, 1, 2), -6.77)
  })
}

function backplane(k: MetroKit, status: Finish[]) {
  // The three banks report to the eligibility monitor over separate
  // overhead fibres, leaving the lower pair free for the session.
  k.box('black', [7.1, 0.65, -10.6], [16.6, 1.3, 9.9])
  k.box('steel', [7.1, 1.42, -10.6], [16.2, 0.41, 9.4])
  k.box('hull', [7.1, 5.15, -10.8], [15.9, 7.23, 8.2])
  for (const side of sides) {
    const x = 7.1 + 7.29 * side
    k.box('steel', [x, 11.77, -12.63], [0.79, 8.24, 4.43])
    k.box('black', [x, 12.09, -10.36], [0.86, 6.72, 0.31])
    for (let j = 0; j < 4; j++) {
      k.box(j === 3 ? 'ice' : 'alloy', [x, 10.37 + j * 1.36, -10.12], [0.57, 0.42, 0.18])
    }
    for (let j = 0; j < 3; j++) {
      k.box('steel', [x, 15.52 + j * 0.94, -13.8 + j * 1.17], [1.03, 0.35, 1.36])
    }
  }
  k.box('alloy', [7.1, 15.12, -12.64], [15.74, 0.34, 4.71])
  for (let j = 0; j < 3; j++) {
    const x = 2.12 + j * 4.95
    k.box('black', [x, 5.04, -6.43], [4.58, 6.66, 1.15])
    k.box('glass', [x, 5.1, -5.78], [4.17, 6.08, 0.34])
    for (let i = 0; i < 4; i++) {
      const port = x - 1.52 + i
      k.box('steel', [port, 6.91, -5.51], [0.81, 1.46, 0.5])
      k.box(status[j], [port, 7.39, -5.14], [0.39, 0.19, 0.25])
      k.pipe(i % 2 ? 'steel' : 'glass', [[port, 6.61, -5.33], [port, 6.61, -4.3],
        [port, 5.79, -3.45], [port, 2.59, -3.45], [port, 1.55, -2.28],
        [3.35 + j * 2.67 + i * 0.45, 1.55, -0.3]], 0.17)
    }
    k.box('black', [x, 8.89, -10.9], [4.5, 0.31, 7.46])
    for (let i = 0; i < 10; i++) {
      k.box('steel', [x, 9.27, -13.8 + i * 0.65], [3.99, 0.59, 0.35], [0.24, 0, 0])
    }
  }
}

function cableTray(k: MetroKit, inbound: Finish) {
  for (const x of [-17, -9, -2.8, 16.3, 22.3]) {
    const z = x < 0 ? 4.6 : 4.97
    const inlet = x === -17
    k.box('black', [x, 0.55, z], [4.77, 1.1, 6.79])
    k.box('steel', [x, 1.23, z], [4.33, 0.31, 6.07])
    k.box('hull', [x, 3.65, z], [2.27, 4.73, 3.05])
    for (const side of sides) {
      k.beam('alloy', [x, 1.36, z + side * 2.23], [x, 6.78, z + side * 1.63], 0.32, 6)
      k.ring('steel', [x + side * 0.53, 8.25, z], 2.04, 0.3, [0, 0, Math.PI / 2], 24)
    }
    k.ring(inlet ? inbound : 'alloy', [x, 8.25, z], 1.98, 0.19, [0, 0, Math.PI / 2], 24)
    for (let j = 0; j < 5; j++) k.box('steel', [x, 2 + j * 0.69, z + 1.46], [1.8, 0.39, 0.4])
    if (inlet) k.glow([x, 8.25, z], 7.8, blue, 0.43)
  }
  // Exposed cable looms and retaining clips below the active optical path.
  for (let j = 0; j < 6; j++) {
    const z = 13.7 + j * 0.44
    const style = j === 1 ? 'cyan' : j % 2 ? 'steel' : 'glass'
    k.pipe(style, [[-34.3 + j * 0.44, 0.54, 0], [-34.3 + j * 0.44, 0.54, z - 4.4],
      [-29.9 + j * 0.44, 0.54, z], [-3.85, 0.54, z], [0.4, 0.54, z - 4.25],
      [0.4, 0.54, 7]], 0.16)
    k.pipe(style, [[11.3, 0.54, 8.6], [16.4, 0.54, z], [29.61, 0.54, z],
      [34.8 + j * 0.39, 0.54, z - 5.19], [34.8 + j * 0.39, 0.54, -5]], 0.16)
  }
  for (const x of [-27, -20, -13, -6, 18, 23, 28]) {
    k.box('hull', [x, 0.46, 14.8], [0.74, 0.91, 3.72])
    k.box('alloy', [x, 0.99, 14.8], [0.49, 0.16, 3.24])
  }
  for (const x of [-25, -14, -6.5, 17, 26.5]) {
    k.box('hull', [x, 0.86, 10.4], [5.81, 1.72, 3.97])
    k.box('black', [x, 1.82, 10.4], [5.47, 0.41, 3.63])
    for (let j = 0; j < 10; j++) {
      k.box('steel', [x - 2.3 + j * 0.51, 2.16, 10.4], [0.23, 0.38, 3.04])
    }
    k.box('amber', [x - 1.81, 1.06, 12.42], [1.26, 0.12, 0.17])
  }
}

function switchgear(k: MetroKit, lock: Finish) {
  const center = (y: number): XYZ => [6, y, 4.6]
  for (const [style, radius, y, height] of [
    ['black', 7.8, 0.58, 1.16], ['alloy', 7.54, 1.32, 0.35],
    ['glass', 6.63, 2.83, 2.75], ['steel', 7.12, 4.2, 0.58],
    ['black', 6.64, 4.74, 0.56], ['hull', 5.29, 5.34, 0.73],
    [lock, 3.53, 5.76, 0.17], ['steel', 3.27, 6.03, 0.39],
  ] as const) k.drum(style, center(y), radius, height, 40)
  k.ring('cyan', center(1.55), 7.11, 0.09)
  k.ring(lock, center(4.86), 6.67, 0.14)
  for (let i = 0; i < 32; i++) {
    const a = TAU * i / 32
    const at = (r: number, y: number): XYZ => [6 + Math.sin(a) * r, y, 4.6 + Math.cos(a) * r]
    k.box('steel', at(6.73, 2.76), [0.73, 2.31, 0.55], [0, a, 0])
    k.box(i % 4 ? 'alloy' : lock, at(6.12, 5.11), [0.2, 0.2, i % 4 ? 0.54 : 1.02], [0, a, 0])
    if (i % 4 === 0) k.box(lock, at(7.04, 2.77), [0.26, 1.64, 0.2], [0, a, 0])
  }
  // Lift the selected contact vertically. It never sweeps across the two
  // standby outlets or moves an established connection to a different rack.
  for (const side of sides) {
    const z = 4.6 + side * 3.19
    k.box('hull', [6, 8.29, z], [2.22, 5.58, 1.1])
    for (const dx of [-0.74, 0.74]) k.box('alloy', [6 + dx, 8.68, z], [0.22, 5.63, 1.24])
    for (let j = 0; j < 4; j++) k.box(lock, [6, 7.12 + j * 0.78, z + side * 0.59], [0.79, 0.37, 0.11])
  }
  k.box('steel', [6, 11.35, 4.6], [2.82, 0.69, 8.09])
  k.box(lock, [6, 11.81, 4.6], [0.32, 0.29, 7.62])
  const collet = new THREE.Mesh(new THREE.TorusGeometry(1.78, 0.32, 8, 36), k.mat(lock))
  collet.rotation.y = Math.PI / 2
  k.root.add(collet)
  k.animate(t => collet.position.set(6, 6.16 + 2.09 * phase(t, 2, 2.43), 4.6))
}

function rack(k: MetroKit, index: number, status: Finish, lock: Finish) {
  const x = servers[index]
  const accent = index === selected ? lock : 'steel'
  k.box('black', [x, 0.51, -9.53], [6.46, 1.02, 11.13])
  k.box('hull', [x, 7.41, -9.7], [5.76, 13.36, 9.35])
  k.box('black', [x, 7.52, -4.91], [5.52, 12.74, 0.52])
  for (const side of sides) {
    k.box('alloy', [x + side * 2.83, 7.52, -4.81], [0.33, 13.15, 0.83])
    k.box(accent, [x + side * 2.8, 7.52, -4.31], [0.21, 13.03, 0.22])
    for (let n = 0; n < 8; n++) {
      k.box('black', [x + side * 2.91, 7.94, -6.17 - n], [0.17, 10.1, 0.4])
    }
  }
  for (let i = 0; i < 12; i++) {
    if (i === 6 || i === 7) continue
    const y = 1.89 + i
    k.box('steel', [x, y, -4.48], [4.85, 0.82, 0.71])
    k.box('black', [x - 0.52, y, -4.08], [3.23, 0.59, 0.25])
    for (let j = 0; j < 6; j++) {
      k.box('hull', [x - 1.86 + j * 0.53, y, -3.91], [0.34, 0.49, 0.15])
    }
    k.box(i % 3 ? status : 'ice', [x + 1.42, y, -4.04], [0.24, 0.23, 0.23])
    k.box(accent, [x + 1.91, y, -4.04], [0.38, 0.23, 0.23])
  }
  for (const side of sides) {
    k.box('steel', [x + side, 8.25, -4.17], [1.71, 1.73, 0.91])
    k.ring(accent, [x + side, 8.25, -3.65], 0.62, 0.13, [Math.PI / 2, 0, 0], 16)
  }
  k.box('steel', [x, 14.37, -9.7], [6.18, 0.7, 10.12])
  k.box('black', [x, 14.81, -9.7], [5.55, 0.32, 9.53])
  for (let n = 0; n < 13; n++) k.box('hull', [x, 15.05, -12.89 + n * 0.55], [4.67, 0.24, 0.29])
  k.box(status, [x, 14.47, -4.56], [3.16, 0.34, 0.34])
  if (index === selected) {
    for (const side of sides) {
      k.box(lock, [x + side * 2.92, 14.84, -9.7], [0.34, 0.32, 9.86])
    }
    k.box(lock, [x, 15.04, -5.09], [5.93, 0.35, 0.44])
  }
}

export function buildProxyInterior(kit: MetroKit): void {
  const send = packets(kit)
  const inbound = lamp(kit, blue, t => 0.67 + 1.39 * Math.sin(Math.PI * Math.min(1, t)))
  const lock = lamp(kit, honey, t => 0.09 + 1.71 * phase(t, 2.12, 2.52))
  const reply = lamp(kit, blue, t => 0.08 + 1.76 * phase(t, 2.95, 3.18))
  const status = servers.map((_, i) => lamp(kit, mint, t => 0.06 + 1.14 * phase(t, 1.4 + 0.1 * i, 1.55 + 0.1 * i)))
  inlet(kit, inbound)
  availability(kit, send, status)
  backplane(kit, status)
  cableTray(kit, inbound)
  switchgear(kit, lock)
  for (let i = 0; i < servers.length; i++) rack(kit, i, status[i], lock)

  // A single client waits at the inlet while availability is inspected.
  // Only the middle rack has a continuous, two-way optical circuit.
  const entrance: XYZ[] = [[-33.14, 9.03, -5.78], [-27.3, 9.03, -1.4],
    [-21.5, 9.03, 2.95], [-19, 9.03, 4.47], [-16.5, 9.03, 4.6]]
  const request: XYZ[] = [entrance[4], [-3, 9.03, 4.6], [6, 9.03, 4.6],
    [22.5, 9.03, 4.6], [25.6, 8.9, 3.26], [26, 8.43, -0.63], [26, 8.25, -3.87]]
  const response: XYZ[] = [[28, 8.25, -3.87], [28, 7.85, 0.31], [27, 7.47, 4.45],
    [23, 7.47, 5.31], [6, 7.47, 4.6], [-16.5, 7.47, 4.6], [-19, 7.47, 4.47],
    [-21.5, 7.47, 2.95], [-27.3, 7.47, -1.4], [-33.14, 7.47, -5.78]]
  const client = fibre(kit, inbound, entrance, 0.27)
  const upstream = fibre(kit, lock, request, 0.24)
  const downstream = fibre(kit, reply, response, 0.24)
  send(client, 0xecffff, 1.27, t => t < 2 ? Math.min(1, t * 1.11) : -1)
  send(upstream, 0xffed98, 1.25, t => (t - 2) / 0.96)
  const forward = client.concat(upstream.slice(1))
  for (let i = 0; i < 4; i++) {
    send(forward, 0xfff1a5, 1.07, t => t < 3 ? -1 : ((t - 3) * 1.17 + 0.25 * i) % 1)
    send(downstream, 0x94f6ff, 1.01, t => t < 3 ? -1 : ((t - 3) * 1.21 + 0.25 * i + 0.13) % 1)
  }
  fibre(kit, 'steel', [[9, 6.8, 1], [13, 7.43, -0.33], [18.7, 7.97, -0.82], [19.4, 8.25, -3.9]], 0.26)
  fibre(kit, 'steel', [[9, 5.67, 8.4], [14, 4.94, 11], [27, 5.05, 11],
    [33.2, 5.37, 9.68], [34.6, 7.31, 3.07], [34.6, 8.25, -3.9]], 0.26)
}
