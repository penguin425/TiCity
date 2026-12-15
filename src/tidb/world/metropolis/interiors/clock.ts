// SPDX-License-Identifier: Apache-2.0

import * as THREE from 'three'
import type { Finish, MetroKit, XYZ } from '../kit'

export const clockPins: readonly XYZ[] = [
  [-29, 16.6, -1],
  [-10, 21, -4.5],
  [9.5, 19.5, -4.5],
  [29, 16.6, -1],
]

const TURN = 2 * Math.PI
const LEAN = 0.36
const C = Math.cos(LEAN)
const S = Math.sin(LEAN)

// Local x, y, z on the inclined watch plate.
function plate(x: number, y: number, z = 0): XYZ {
  return [x, 10.5 + C * y + S * z, -2.5 - S * y + C * z]
}

function progress(t: number, start: number, end: number): number {
  return THREE.MathUtils.smoothstep(t, start, end)
}

function indicator(kit: MetroKit, step: number, color: number): THREE.MeshBasicMaterial {
  const light = new THREE.MeshBasicMaterial({ color })
  const base = light.color.clone()
  kit.animate(t => {
    const p = progress(t, step, step + 0.37) * (1 - progress(t, step + 0.7, step + 1))
    light.color.copy(base).multiplyScalar(0.27 + 2.15 * p)
  })
  return light
}

// Open-spoked wheels. The tooth pitch is shared across a train so one
// increment of the escapement moves each driven wheel by one tooth.
function wheel(
  kit: MetroKit, metal: Finish, center: XYZ, teeth: number, pitch: number,
  horizontal: boolean, phase: number,
): THREE.Mesh {
  const radius = teeth * pitch
  const shape = new THREE.Shape()
  const tooth = TURN / teeth
  for (let i = 0; i < teeth; i++) {
    for (const [shift, depth] of [[-0.33, -1.15], [-0.17, 0.95], [0.17, 0.95], [0.33, -1.15]]) {
      const angle = (i + shift) * tooth
      const r = radius + pitch * depth
      if (!i && shift === -0.33) shape.moveTo(r * Math.cos(angle), r * Math.sin(angle))
      else shape.lineTo(r * Math.cos(angle), r * Math.sin(angle))
    }
  }
  shape.closePath()
  const spokes = teeth < 20 ? 4 : 6
  for (let i = 0; i < spokes; i++) {
    const a = TURN * i / spokes
    const b = TURN * (i + 1) / spokes
    const cut = new THREE.Path()
    cut.absarc(0, 0, radius * 0.74, a + 0.09, b - 0.09, false)
    cut.absarc(0, 0, radius * 0.35, b - 0.2, a + 0.2, true)
    cut.closePath()
    shape.holes.push(cut)
  }
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: 0.46, bevelSegments: 1, bevelThickness: 0.055, bevelSize: 0.035, curveSegments: 3,
  })
  g.translate(0, 0, -0.23)
  const mesh = new THREE.Mesh(g, kit.mat(metal))
  mesh.position.set(...center)
  mesh.rotation.set(horizontal ? -Math.PI / 2 : -LEAN, 0, phase)
  kit.root.add(mesh)
  return mesh
}

// The physical millisecond dial has a rotating etched glass globe behind
// the hands. An additive rim leaves the skeleton mechanism visible.
function orrery(kit: MetroKit, light: Finish): void {
  const center = plate(-10, 0)
  const shell = new THREE.Mesh(new THREE.SphereGeometry(5.55, 48, 28),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `
        varying vec2 grid;
        varying float rim;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          rim = 1.0 - max(0.0, dot(normalMatrix * normal, normalize(-mv.xyz)));
          grid = uv * vec2(22.0, 11.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        varying vec2 grid;
        varying float rim;
        void main() {
          vec2 d = abs(fract(grid + 0.5) - 0.5);
          vec2 w = max(vec2(0.008), fwidth(grid));
          vec2 lines = (1.0 - smoothstep(vec2(0.004), w + 0.01, d)) * min(vec2(1.0), 0.18 / w);
          float light = 0.1 + rim * rim + 0.43 * max(lines.x, lines.y);
          gl_FragColor = vec4(0.035, 0.76, 1.0, light);
        }
      `,
    }))
  shell.position.set(...center)
  shell.rotation.z = 0.33
  kit.root.add(shell)
  const orbit = new THREE.Group()
  orbit.position.set(...center)
  orbit.rotation.set(0.87, 0, 0.54, 'ZXY')
  const ring = new THREE.Mesh(new THREE.TorusGeometry(6.46, 0.083, 6, 64), kit.mat('gold'))
  const moon = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 8), kit.mat('ice'))
  moon.position.x = 6.46
  ring.add(moon)
  orbit.add(ring)
  kit.root.add(orbit)
  kit.add(light, new THREE.TorusGeometry(6.3, 0.072, 5, 64).rotateX(1.21).rotateZ(-0.47), center)
  kit.glow(center, 17, 0x009cff, 0.33)

  const hand = (length: number, width: number, angle: number, z: number, finish: Finish) => {
    const pointer = new THREE.CylinderGeometry(0.065, width, length, 6)
    pointer.translate(0, length / 2, 0)
    const mesh = new THREE.Mesh(pointer, kit.mat(finish))
    mesh.position.set(...plate(-10, 0, z))
    mesh.rotation.set(-LEAN, 0, angle)
    kit.root.add(mesh)
    return mesh
  }
  hand(4.32, 0.53, 0.98, 6.73, 'gold')
  hand(6.36, 0.35, -1.09, 6.86, 'white')
  const needle = hand(7.47, 0.18, -2.5, 7, 'ice')
  kit.beam('alloy', plate(-10, 0, 5.55), plate(-10, 0, 7.33), 0.79, 16)
  kit.add('gold', new THREE.SphereGeometry(0.72, 16, 10), plate(-10, 0, 7.27))
  kit.glow(plate(-10, 0, 7.91), 5, 0xffba36, 0.68)
  kit.animate(t => {
    const sweep = progress(t, 1.05, 1.81)
    shell.rotation.y = TURN * (0.06 * t + 0.76 * sweep)
    ring.rotation.z = 0.24 + TURN * (0.09 * t + 0.64 * sweep)
    needle.rotation.z = -2.5 - TURN * sweep
  })
}

function physicalDial(kit: MetroKit, brass: Finish, light: Finish): void {
  const center = plate(-10, 0)
  const ring = (style: Finish, radius: number, tube: number, z: number) =>
    kit.add(style, new THREE.TorusGeometry(radius, tube, 8, 64), plate(-10, 0, z), [-LEAN, 0, 0])
  ring('hull', 8.64, 0.91, -0.2)
  ring(brass, 9.28, 0.43, 0.25)
  ring('alloy', 7.89, 0.24, 0.28)
  ring(light, 9.5, 0.13, 0.71)
  ring('gold', 7.47, 0.09, 0.59)
  for (let i = 0; i < 60; i++) {
    const a = i * TURN / 60
    const major = i % 5 === 0
    const tick = (r: number, z: number) => plate(-10 + r * Math.sin(a), r * Math.cos(a), z)
    kit.box(major ? brass : 'steel', tick(8.38, 0.79), [major ? 0.68 : 0.2, major ? 1.93 : 0.73, 0.25], [-LEAN, 0, -a])
    kit.box(major ? 'white' : 'gold', tick(8.32, 0.97), [major ? 0.32 : 0.11, major ? 1.39 : 0.45, 0.15], [-LEAN, 0, -a])
    if (major) {
      kit.glow(tick(8.45, 1.08), 3.4, 0xffc855, 0.45)
      kit.beam('steel', tick(7.7, -0.32), tick(3.1, -1.97), 0.16, 6)
    }
  }
  for (const side of [-1, 1]) {
    const x = center[0] + side * 8.74
    const hinge = plate(x, 0)
    kit.box('black', [x, 0.5, -5.6], [3, 1, 15.5])
    kit.box('steel', [x, 1.04, -5.6], [2.48, 0.38, 15.3])
    for (const z of [-11.5, 0.7]) {
      kit.beam('alloy', [x, 1.1, z], hinge, 0.62, 8)
      kit.beam(brass, [x + side * 0.63, 1.1, z], [x + side * 0.63, hinge[1], hinge[2]], 0.19, 6)
    }
    kit.beam('steel', hinge, [x + side * 1.2, hinge[1], hinge[2]], 1.26, 16)
  }
  orrery(kit, light)
}

function logicalRatchet(kit: MetroKit, brass: Finish, light: Finish): void {
  // 40, 22 and 14 teeth. Place the second axle on the first wheel's
  // pitch circle and the third directly below it.
  const pitch = 0.14
  const angle = 0.34
  const x = 7.13 + Math.cos(angle) * 62 * pitch
  const y = 1.56 + Math.sin(angle) * 62 * pitch
  const drive = plate(7.13, 1.56)
  const pinion = plate(x, y)
  const escape = plate(x, y - 36 * pitch)
  kit.box('black', [9.7, 0.68, -4.6], [18.1, 1.36, 13.3])
  kit.box('steel', [9.7, 1.46, -4.6], [17.8, 0.3, 12.9])
  for (const [axle, count, phase, direction, surface] of [
    [drive, 40, angle, -1, brass],
    [pinion, 22, angle + Math.PI / 22, 1, 'alloy'],
    [escape, 14, -angle * 22 / 14, -1, brass],
  ] as const) {
    const gear = wheel(kit, surface, axle, count, pitch, false, phase)
    const [cx, cy, cz] = axle
    const depth = (d: number): XYZ => [cx, cy + S * d, cz + C * d]
    kit.beam('hull', [cx, 1.5, -9], depth(-1.52), 0.82, 8)
    kit.beam('steel', depth(-1.8), depth(0.7), count * 0.032, 16)
    kit.beam('alloy', depth(0.72), depth(1.03), count * 0.023, 16)
    kit.add('gold', new THREE.SphereGeometry(count * 0.018, 12, 8), depth(1))
    kit.add(light, new THREE.TorusGeometry(count * pitch * 0.79, 0.085, 5, 48), depth(0.37), [-LEAN, 0, 0])
    kit.glow(depth(1.42), 5.3, 0xffae20, 0.43)
    kit.animate(t => { gear.rotation.z = phase + direction * TURN * progress(t, 2.18, 2.65) / count })
  }
  kit.beam('alloy', drive, pinion, 0.24)
  kit.beam('alloy', pinion, escape, 0.24)
  kit.beam('alloy', escape, drive, 0.24)

  // Eighteen logical bits, most significant on the left. A single carry
  // leaves the millisecond hand stationary while several shutters flip.
  const frame = (finish: Finish, y: number, z: number, w: number, h: number, d: number) =>
    kit.box(finish, [9.7, y, z], [w, h, d], [-LEAN, 0, 0])
  frame('black', 4.96, 3.46, 19.12, 5.16, 2.28)
  frame(brass, 5.23, 4.24, 19.33, 5.24, 0.73)
  frame('glass', 5.39, 4.69, 18.82, 4.73, 0.35)
  const shutters = new THREE.InstancedMesh(new THREE.BoxGeometry(0.69, 1.12, 0.36), kit.mat(light), 18)
  const pose = new THREE.Object3D()
  const bitX = (i: number) => 1.03 + 0.99 * i + 0.26 * Math.floor(i / 6)
  for (let i = 0; i < 18; i++) {
    kit.box('black', [bitX(i), 5.5, 4.94], [0.88, 3.65, 0.31], [-LEAN, 0, 0])
    kit.box('steel', [bitX(i), 5.8, 5.12], [0.147, 3.35, 0.23], [-LEAN, 0, 0])
  }
  for (const x of [1.43, 17.91]) {
    kit.box('steel', [x, 1.93, 3.7], [1.84, 3.85, 2.56])
    kit.box(brass, [x, 0.67, 3.7], [2.34, 0.67, 3.1])
  }
  shutters.frustumCulled = false
  kit.root.add(shutters)
  kit.animate(t => {
    const before = 0b10110111
    for (let i = 0; i < 18; i++) {
      const j = 17 - i
      const bit = (before >> j) & 1
      const next = ((before + 1) >> j) & 1
      const slide = progress(t - j * 0.06, 2.15, 2.47)
      const y = 1.08 * (2 * (bit + (next - bit) * slide) - 1)
      pose.position.set(bitX(i), 5.87 + C * y, 5.42 - S * y)
      pose.rotation.x = -LEAN
      pose.updateMatrix()
      shutters.setMatrixAt(i, pose.matrix)
    }
    shutters.instanceMatrix.needsUpdate = true
  })
}

// The two terminals show a control request and the combined timestamp.
// A single signal descends on the left. A paired signal rises on the right.
function terminal(kit: MetroKit, brass: Finish, light: Finish, reply: boolean): void {
  const x = reply ? 29 : -29
  const beamColor = reply ? 0xffab38 : 0x17cdff
  const lamp = reply ? 'gold' : 'cyan'
  const ring = (finish: Finish, y: number, r: number, w: number) =>
    kit.ring(finish, [x, y, -1], r, w, undefined, 32)
  const tier = (finish: Finish, y: number, r: number, h: number, top = r) =>
    kit.drum(finish, [x, y, -1], r, h, 32, top)
  tier('black', 0.51, 7.55, 1, 7.41)
  tier('steel', 1.3, 7.5, 0.58, 7.1)
  tier('glass', 2.15, 6.9, 1.13, 6.52)
  tier(brass, 2.92, 6.74, 0.44)
  tier('hull', 3.68, 6.56, 1.1, 5.93)
  tier('black', 4.37, 5.83, 0.36)
  tier('alloy', 4.77, 3.48, 0.45, 3.26)
  tier('glass', 5.05, 2.92, 0.35)
  ring(light, 1.73, 6.91, 0.18)
  ring('alloy', 4.29, 5.93, 0.21)
  ring(light, 4.59, 4.18, 0.19)
  ring(lamp, 5.28, 2.52, 0.16)
  for (let i = 0; i < 24; i++) {
    const a = TURN * i / 24
    kit.box(i % 3 === 0 ? lamp : 'steel',
      [x + 5.12 * Math.sin(a), 4.6, -1 + 5.12 * Math.cos(a)], [0.38, 0.15, 0.78], [0, a, 0])
  }
  for (const side of [-1, 1]) {
    const xx = x + side * 5.42
    kit.box('hull', [xx, 8.67, -2.26], [2.19, 10.1, 2.84])
    kit.box('alloy', [xx, 9.09, -0.96], [1.61, 10.3, 0.68])
    kit.box('black', [xx, 9.37, -0.52], [0.88, 8.86, 0.37])
    kit.box(light, [xx, 9.37, -0.3], [0.44, 8.58, 0.2])
    kit.drum(brass, [xx, 13.98, -1.74], 1.62, 1.13, 12, 1.36)
    kit.drum('steel', [xx, 14.88, -1.74], 1.21, 0.72, 12)
    kit.drum(lamp, [xx, 15.32, -1.74], 1.02, 0.23, 12)
    kit.glow([xx, 15.58, -1.74], 5.7, beamColor, 0.67)
    kit.beam('alloy', [xx, 1, -11], [xx, 13.62, -3.02], 0.53, 8)
    kit.pipe(brass, [[xx, 1.11, -14], [xx, 1.11, -9], [xx, 11.48, -2.8]], 0.26)
    kit.box('hull', [xx, 0.47, -10.8], [2.76, 0.92, 7.73])
  }
  ring(brass, 14.24, 4.65, 0.31)
  ring(light, 14.52, 4.35, 0.14)
  kit.glow([x, 5.65, -1], 10, beamColor, 0.74)
  kit.glow([x, 10.27, -1], 12, beamColor, 0.33)

  const glass = new THREE.MeshBasicMaterial({
    color: beamColor, transparent: true, blending: THREE.AdditiveBlending,
    opacity: 0.15, depthWrite: false,
  })
  kit.add(glass, new THREE.CylinderGeometry(4.2, 2.5, 9.18, 32, 1, true), [x, 9.83, -1])
  const scan = new THREE.Mesh(new THREE.TorusGeometry(3.29, 0.17, 6, 40), kit.mat(light))
  scan.rotation.x = Math.PI / 2
  kit.root.add(scan)
  // Chevron tips point down at intake and up at release.
  const sign = reply ? 1 : -1
  for (const side of [-1, 1]) {
    kit.beam('ice', [x + side * 2.27, 9.88, 0.24], [x, 9.88 + sign * 1.76, 0.24], 0.28, 6)
    if (reply) kit.beam('gold', [x + side * 2.27, 7.81, 0.24], [x, 9.57, 0.24], 0.28, 6)
  }
  kit.animate(t => {
    const p = progress(t - (reply ? 3 : 0), 0.08, 0.98)
    const phase = reply ? p : 1 - p
    scan.position.set(x, 5.55 + phase * 8.4, -1)
    scan.scale.setScalar(0.79 + 0.48 * phase)
    glass.opacity = 0.092 + 0.19 * Math.sin(Math.PI * p)
  })
}

function escapement(kit: MetroKit, brass: Finish): void {
  // A second, horizontal train visible through the front cutaway.
  const pitch = 0.14
  const teeth = [18, 26, 16, 28, 18, 24]
  let x = -16.1
  kit.box('black', [0, 0.51, 10.2], [38.5, 1.02, 8.66])
  kit.box('hull', [0, 1.13, 10.2], [38.1, 0.24, 8.29])
  for (let i = 0; i < teeth.length; i++) {
    const n = teeth[i]
    const odd = i % 2 === 1
    const phase = odd ? Math.PI / n : 0
    if (i) x += pitch * (n + teeth[i - 1])
    const gear = wheel(kit, odd ? brass : 'alloy', [x, 1.96, 10.2], n, pitch, true, phase)
    kit.drum('steel', [x, 1.87, 10.2], n * 0.035, 1.25, 12)
    kit.drum('black', [x, 2.54, 10.2], n * 0.027, 0.14, 12)
    kit.drum(odd ? 'gold' : 'ice', [x, 2.68, 10.2], n * 0.016, 0.23, 8)
    kit.animate(t => {
      gear.rotation.z = phase + (odd ? -1 : 1) * TURN * (progress(t, 1, 1.82) * 9 + progress(t, 2.18, 2.65)) / n
    })
  }
}

// Foreground control rail. Before allocation there is just one request
// pulse. The amber logical component joins the blue one at the ratchet.
function controlRail(kit: MetroKit, brass: Finish): void {
  const z = 15.52
  kit.box('hull', [0, 1.06, z], [59.7, 2.12, 2.2])
  kit.box('glass', [0, 2.16, z], [58.62, 0.31, 1.92])
  kit.beam('cyan', [-29, 2.48, z], [29, 2.48, z], 0.092)
  kit.beam('gold', [9.5, 2.49, z - 0.52], [29, 2.49, z - 0.52], 0.1)
  for (const side of [-1, 1]) {
    kit.beam(brass, [-29, 2.27, z + side], [29, 2.27, z + side], 0.19, 8)
    const x = side * 29
    for (let i = -1; i <= 1; i++) {
      const offset = x + i * 1.72
      kit.beam(i ? 'steel' : brass, [offset, 1.95, 5], [offset, 1.95, 15.48], i ? 0.49 : 0.75, 12)
      for (const depth of [6.3, 10.42, 13.2]) {
        kit.beam('alloy', [offset, 1.95, depth], [offset, 1.95, depth + 0.82], i ? 0.62 : 0.9, 12)
      }
    }
    kit.box('black', [x, 0.6, 10.98], [6.54, 1.2, 11.6])
    kit.box('steel', [x, 1.71, z], [6.23, 1.59, 2.45])
    kit.box(side < 0 ? 'cyan' : 'gold', [x, 1.71, z + 1.26], [4.72, 0.48, 0.15])
  }
  for (let i = -12; i <= 12; i++) {
    const x = 2.16 * i
    for (const dy of [-0.38, 0.38]) {
      kit.beam(i % 3 ? 'steel' : 'white', [x, 1.1 + dy, z + 1.17], [x + 0.65, 1.1, z + 1.17], 0.108, 4)
    }
  }
  const signal = new THREE.Mesh(new THREE.SphereGeometry(0.68, 12, 8), kit.mat('ice'))
  const value = new THREE.Mesh(signal.geometry, kit.mat('gold'))
  signal.scale.x = value.scale.x = 1.77
  kit.root.add(signal, value)
  kit.animate(t => {
    const x = -29 + 19 * progress(t, 0.26, 0.96) + 19.5 * progress(t, 1.32, 1.98)
      + 19.5 * progress(t, 2.73, 3.66)
    signal.position.set(x, 3.17, z)
    value.position.set(x, 4.46, z)
    value.scale.setScalar(progress(t, 2.36, 2.59))
    value.scale.x *= 1.77
    signal.visible = t > 0.1 && t < 3.83
    value.visible = t > 2.36 && t < 3.83
  })
}

export function buildClockInterior(kit: MetroKit): void {
  const brass = new THREE.MeshStandardMaterial({
    color: 0xe9a954, metalness: 0.55, roughness: 0.31,
    emissive: 0x713a0d, emissiveIntensity: 0.41,
  })
  terminal(kit, brass, indicator(kit, 0, 0x23d7ff), false)
  physicalDial(kit, brass, indicator(kit, 1, 0x69e6ff))
  logicalRatchet(kit, brass, indicator(kit, 2, 0xffac34))
  terminal(kit, brass, indicator(kit, 3, 0xffbe47), true)
  escapement(kit, brass)
  controlRail(kit, brass)
}
