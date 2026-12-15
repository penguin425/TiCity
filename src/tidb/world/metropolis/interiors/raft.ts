// SPDX-License-Identifier: Apache-2.0

import * as THREE from 'three'
import type { Finish, MetroKit, XYZ } from '../kit'

const LEADER: XYZ = [0, 1.1, -6.3]
const LEFT: XYZ = [-26, 0, -5]
const RIGHT: XYZ = [26, 0, -5]
const SLOT = 14.1
const PITCH = 2.26
const TAU = Math.PI * 2

export const raftPins: readonly XYZ[] = [
  [0, 20.5, -6.3], [26, 19, -5], [-13.6, 9.1, 11.5], [14.5, 9.1, 11.5],
]

/** The shell is open towards +Z. The indexing rails and drives inside are
 * separate from the outer armour, including when viewed from above. */
function cabinet(kit: MetroKit, peer: XYZ, bronze: Finish): void {
  const [x, h, z] = peer
  const leader = peer === LEADER
  const accent = leader ? 'gold' : 'cyan'
  const at = (dx: number, y: number, dz: number): XYZ => [x + dx, h + y, z + dz]
  const layer = (style: Finish, y: number, r: number, height: number, top = r, sides = 36) =>
    kit.drum(style, at(0, y, 0), r, height, sides, top)
  if (leader) kit.drum('steel', [x, h / 2, z], 10.65, h, 6, 10.25)
  layer('black', 0.57, 10.4, 1.14, 9.95, 6)
  layer('amber', 1.17, 9.91, 0.23, 9.91, 6)
  layer('steel', 1.49, 10, 0.47, 9.62, 6)
  layer('hull', 1.95, 8.56, 0.56, 8.09)
  layer(bronze, 2.52, 8, 0.63)
  layer('gold', 2.89, 7.85, 0.24)
  layer('black', 3.23, 7.98, 0.57, 7.56)

  const cut = 0.9
  const arc = (finish: Finish, y: number, r: number, height: number) => {
    const profile = [
      new THREE.Vector2(r - 0.68, 0), new THREE.Vector2(r, 0),
      new THREE.Vector2(r, height), new THREE.Vector2(r - 0.68, height),
      new THREE.Vector2(r - 0.68, 0),
    ]
    kit.add(finish, new THREE.LatheGeometry(profile, 40, cut, TAU - 2 * cut), at(0, y, 0))
  }
  arc('glass', 3.42, 7.28, 12.72)
  for (const y of [3.62, 7.78, 12.02, 15.54]) {
    arc(bronze, y - 0.42, 7.52, 0.98)
    arc('gold', y, 7.59, 0.25)
  }
  for (let i = 0; i < 10; i++) {
    const a = cut + i * (TAU - 2 * cut) / 9
    const along = (r: number, y: number): XYZ => at(r * Math.sin(a), y, r * Math.cos(a))
    const rotation: XYZ = [0, a, 0]
    kit.box('steel', along(7.23, 9.7), [0.84, 12.84, 1.29], rotation)
    kit.box('black', along(7.92, 9.7), [0.57, 11.9, 0.18], rotation)
    for (let j = 0; j < 6; j++) {
      kit.box(j < 2 ? accent : 'alloy', along(8.04, 4.75 + j * 1.98), [0.3, 1.33, 0.15], rotation)
    }
  }

  // Five log positions. The moving cartridge fits the empty upper bay.
  kit.box('black', at(0, 9.72, 2.78), [11.6, 12.65, 3.42])
  for (const side of [-1, 1]) {
    kit.box(bronze, at(side * 5.2, 9.74, 5.14), [0.73, 12.55, 1.12])
    kit.box('alloy', at(side * 4.66, 9.74, 5.4), [0.28, 12.55, 0.6])
    for (const y of [4.1, 15.4]) {
      kit.beam('black', at(side * 5.2, y, 5.62), at(side * 5.2, y, 5.85), 0.23, 6)
    }
  }
  for (let i = 0; i < 5; i++) {
    const y = SLOT - i * PITCH
    kit.box('steel', at(0, y - 0.98, 5.02), [9.25, 0.19, 1.52])
    kit.box('black', at(0, y, 4.58), [8.96, 1.9, 0.36])
    if (i === 0) continue
    kit.box('hull', at(0, y, 5.18), [8.53, 1.49, 1])
    kit.box('steel', at(0, y, 5.72), [7.98, 1.17, 0.17])
    kit.box('glass', at(-0.92, y, 5.86), [5.46, 0.79, 0.18])
    kit.box('cyan', at(-3.26, y, 5.98), [0.34, 0.39, 0.11])
    for (let j = 0; j < 8; j++) {
      kit.box('black', at(-2.57 + j * 0.52, y, 5.98), [0.23, 0.58, 0.12])
    }
    kit.box('alloy', at(2.86, y, 5.97), [1.5, 0.32, 0.44])
  }

  layer('hull', 16.27, 7.86, 0.63)
  layer(accent, 16.71, 7.66, 0.26)
  layer('alloy', 17.11, 7.82, 0.57, 7.32)
  layer('deck', 17.53, 6.87, 0.36)
  layer('black', 17.83, 4.58, 0.37)
  layer(leader ? bronze : 'steel', 18.15, 3.55, 0.67, 3.22)
  layer(accent, 18.55, 2.67, 0.21)
  layer('glass', 18.72, 2.24, 0.23)
  if (leader) layer('white', 18.93, 1.28, 0.28, 0.93, 6)
  for (let i = 0; i < 32; i++) {
    const a = i * TAU / 32
    kit.box(i % 4 === 0 ? bronze : 'alloy', at(5.57 * Math.sin(a), 17.85, 5.57 * Math.cos(a)),
      [0.61, 0.32, 1.71], [0, a + 0.32, 0])
  }
  kit.glow(at(0, 19.05, 0), leader ? 10 : 7, leader ? 0xffaf3c : 0x36ceff, 0.48)
}

// Outbound AppendEntries travel on two separate overhead rails. Only the
// left follower returns an acknowledgement in the illustrated quorum.
const ACK: readonly XYZ[] = [
  [-24.2, 5.3, 2.3], [-21.35, 5.3, 10.8], [-6.9, 5.3, 10.8], [-3.8, 5.3, 0.7],
]
const APPLY: readonly XYZ[] = [
  [5.2, 15.2, -0.28], [5.2, 5.3, -0.28], [7.8, 5.3, 10.8], [11.25, 5.3, 10.8],
]

function links(kit: MetroKit, bronze: Finish): void {
  for (const side of [-1, 1]) {
    const x = side * 13
    kit.box('hull', [x, 13.8, -5.3], [13.5, 2.38, 2.62])
    kit.box(bronze, [x, 14.96, -5.3], [13.7, 0.44, 2.97])
    kit.box('black', [x, 13.91, -3.95], [13.41, 1.65, 0.35])
    kit.box('amber', [x, 13.92, -3.69], [13.4, 0.17, 0.21])
    for (const dx of [-4.55, 4.55]) {
      kit.box('steel', [x + dx, 13.84, -5.24], [0.73, 3.02, 3.41])
      kit.box('gold', [x + dx, 15.38, -5.24], [0.33, 0.15, 2.82])
    }
    // Looped cable harnesses underneath the two bridge housings.
    for (let j = 0; j < 3; j++) {
      const wire: XYZ[] = []
      for (let i = -6; i <= 6; i++) {
        wire.push([x + i, 9.2 + j * 0.63 + 0.073 * i * i, -5 + j * 0.57])
      }
      kit.pipe(j === 1 ? bronze : 'steel', wire, 0.22)
    }
    for (const dx of [-3, 3]) {
      kit.box('black', [x + dx, 10.57, -4.4], [0.58, 2.04, 1.87])
      kit.box('alloy', [x + dx, 10.52, -3.36], [0.32, 1.54, 0.22])
    }
    // Bundles of coolant pipes disappear into the peer bases.
    for (let i = 0; i < 5; i++) {
      const z = -8.9 + i * 1.36
      kit.beam(i % 2 ? bronze : 'steel', [x - 5.6, 1.42, z], [x + 5.6, 1.42, z], 0.48, 10)
    }
    for (const dx of [-2.4, 2.4]) kit.box('hull', [x + dx, 1.28, -6.2], [1.03, 1.81, 7.08])
  }
  for (const path of [ACK, APPLY]) {
    const finish = path === ACK ? 'glass' : bronze
    kit.pipe(finish, path, 0.61)
    for (const [x, y, z] of path) {
      if (z < 8) continue
      kit.drum('black', [x, y / 2, z], 0.81, y, 8, 0.58)
      kit.drum('alloy', [x, y, z], 0.78, 0.88, 8)
    }
  }
}

function consoles(kit: MetroKit, bronze: Finish): void {
  for (const x of [-13.6, 14.5]) {
    kit.box('black', [x, 0.63, 11.6], [18.72, 1.26, 10.72])
    kit.box('steel', [x, 1.28, 11.6], [18.46, 0.26, 10.47])
    kit.box('hull', [x, 2.17, 11.6], [17.82, 1.6, 9.93])
    kit.box('black', [x, 2.27, 16.64], [16.7, 1.08, 0.19])
    for (let i = 0; i < 28; i++) {
      kit.box(i % 7 === 0 ? 'amber' : 'steel', [x - 7.83 + 0.58 * i, 2.27, 16.82], [0.22, 0.73, 0.24])
    }
    // Rear cooling fins, visible over the instrument panels.
    for (let i = 0; i < 20; i++) {
      kit.box('alloy', [x - 7.6 + 0.8 * i, 3.31, 8.1], [0.37, 0.81, 2.4])
    }
  }
  // One recessed indicator per voter, in the same order as the cabinets.
  for (let i = -1; i <= 1; i++) {
    const x = -13.6 + 5.14 * i
    kit.box(i === 0 ? bronze : 'steel', [x, 4.09, 13.88], [4.85, 3.24, 3.71])
    kit.box('black', [x, 4.3, 15.8], [4.23, 2.38, 0.32])
    kit.box('glass', [x, 4.3, 16], [3.65, 2, 0.12])
    kit.box(i === 0 ? 'gold' : 'cyan', [x, 5.76, 14.86], [2.07, 0.17, 0.36])
  }
  // The leader's local state machine is a wide, low matrix of cells.
  kit.box(bronze, [15.54, 4.51, 12], [13.4, 3.32, 7.41])
  kit.box('black', [15.54, 6.15, 12], [12.78, 0.4, 6.82])
  for (let i = 0; i < 8; i++) {
    const x = 10.29 + i * 1.5
    for (let j = 0; j < 4; j++) {
      const z = 9.8 + j * 1.48
      kit.box('glass', [x, 6.38, z], [1.22, 0.33, 1.12])
      if (j !== 2 && (i + j * 3) % 5 < 2) kit.box('cyan', [x, 6.58, z], [0.75, 0.1, 0.64])
    }
    kit.box('black', [x, 4.6, 15.79], [1.19, 2.27, 0.17])
    kit.box('steel', [x, 4.3, 15.92], [0.85, 0.84, 0.19])
  }
}

function cooling(kit: MetroKit, bronze: Finish): void {
  for (const side of [-1, 1]) {
    const x = 30.5 * side
    kit.box('black', [x, 0.56, 10.8], [10.44, 1.12, 10.44])
    kit.box('steel', [x, 1.2, 10.8], [10, 0.36, 10])
    kit.drum('black', [x, 1.41, 10.8], 4.5, 0.28, 28)
    kit.ring(bronze, [x, 1.7, 10.8], 4.36, 0.21, undefined, 32)
    for (let i = 0; i < 12; i++) {
      const a = i * TAU / 12
      kit.box('alloy', [x + 2.39 * Math.sin(a), 1.73, 10.8 + 2.39 * Math.cos(a)],
        [0.86, 0.25, 3.04], [0, a + 0.28, 0])
    }
    kit.drum('hull', [x, 1.93, 10.8], 1.35, 0.55, 16, 1.14)
    kit.drum(bronze, [x, 2.28, 10.8], 0.75, 0.26, 8)
    for (const dx of [-4.36, 4.36]) {
      for (const z of [6.44, 15.16]) kit.drum('black', [x + dx, 1.43, z], 0.34, 0.26, 6)
    }
  }
}

/** One instance buffer per finish. Seeking to a step fully reconstructs
 * its pose, including when playback is paused or moves backwards. */
class Signals {
  private readonly pose = new THREE.Object3D()
  private readonly mesh: THREE.InstancedMesh

  constructor(kit: MetroKit, finish: Finish) {
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(), kit.mat(finish), 64)
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this.mesh.frustumCulled = false
    kit.root.add(this.mesh)
  }

  reset(): void {
    this.mesh.count = 0
  }

  box(x: number, y: number, z: number, width: number, height: number, depth: number,
      roll = 0, yaw = 0): void {
    const pose = this.pose
    pose.position.set(x, y, z)
    pose.scale.set(width, height, depth)
    pose.rotation.set(0, yaw, roll)
    pose.updateMatrix()
    this.mesh.setMatrixAt(this.mesh.count++, pose.matrix)
  }

  chevron(x: number, y: number, z: number, sign: number): void {
    this.box(x, y + 0.44, z, 1.87, 0.42, 0.42, -sign * 0.62)
    this.box(x, y - 0.44, z, 1.87, 0.42, 0.42, sign * 0.62)
  }

  check(x: number): void {
    this.box(x - 0.75, 4.2, 16.24, 1.31, 0.49, 0.34, -0.79)
    this.box(x + 0.42, 4.44, 16.24, 2.16, 0.49, 0.34, 0.81)
  }

  trace(path: readonly XYZ[], progress: number, tip: Signals): void {
    for (let i = 1; i < path.length; i++) {
      const t = Math.min(1, progress * (path.length - 1) - i + 1)
      if (t <= 0) break
      const a = path[i - 1], b = path[i]
      const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2]
      const front = dy ? 0.67 : 0.38
      const lift = dy ? 0 : 0.58
      this.box(a[0] + dx * t / 2, a[1] + dy * t / 2 + lift, a[2] + dz * t / 2 + front,
        Math.hypot(dx, dy, dz) * t, 0.49, 0.49, Math.atan2(dy, Math.hypot(dx, dz)), -Math.atan2(dz, dx))
      if (t < 1) tip.box(a[0] + dx * t, a[1] + dy * t + lift, a[2] + dz * t + front, 1.32, 1.32, 1.32)
    }
  }

  upload(): void {
    this.mesh.instanceMatrix.needsUpdate = true
  }
}

function animateLog(kit: MetroKit, bronze: Finish): void {
  const casework = new Signals(kit, bronze)
  const amber = new Signals(kit, 'gold')
  const cyan = new Signals(kit, 'cyan')
  const white = new Signals(kit, 'white')
  const banks = [casework, amber, cyan, white]
  const ramp = (t: number, start: number, end: number) => THREE.MathUtils.smoothstep(t, start, end)
  function insert(peer: XYZ, progress: number, committed: boolean) {
    if (progress <= 0) return
    const x = peer[0], y = peer[1] + SLOT, z = peer[2] + 5.36 + 4.8 * (1 - progress)
    const travel = z - peer[2] - 5
    for (let side = -1; side <= 1; side += 2) {
      casework.box(x + side * 3.6, y - 0.84, z - travel / 2, 0.51, 0.23, travel)
    }
    casework.box(x, y, z, 8.64, 1.59, 1.14)
    const light = committed ? cyan : amber
    light.box(x, y, z + 0.62, 8.14, 1.12, 0.27)
    for (let i = 0; i < 5; i++) casework.box(x - 3.35 + i * 0.55, y, z + 0.81, 0.26, 0.66, 0.13)
    white.box(x + 2.77, y, z + 0.81, 1.69, 0.38, 0.16)
  }

  function update(time: number) {
    const t = time % 4
    for (let i = 0; i < banks.length; i++) banks[i].reset()
    const commit = ramp(t, 3.02, 3.18)
    insert(LEADER, ramp(t, 0, 0.53), commit === 1)
    // A solid cursor on the leader's left rail tracks the commit index.
    white.chevron(-5.36, LEADER[1] + SLOT - PITCH * (1 - commit), LEADER[2] + 6.32, 1)
    if (t >= 0.53) amber.check(-13.6)
    if (t >= 1) {
      const flight = ramp(t, 1.02, 1.69)
      if (t < 2) {
        for (let side = -1; side <= 1; side += 2) {
          amber.box(13 * side, 13.92, -3.48, 11.41, 0.48, 0.42)
          const x = side * (9.4 + 7.95 * flight)
          white.chevron(x, 13.92, -3.08, side)
          white.chevron(x - side * 2.12, 13.92, -3.08, side)
        }
      }
      insert(LEFT, ramp(t, 1.45, 1.85), false)
      insert(RIGHT, ramp(t, 1.49, 1.92), false)
    }
    if (t >= 2 && t < 3) {
      cyan.trace(ACK, ramp(t, 2, 2.51), white)
      white.chevron(-18.3 + 9.1 * ramp(t, 2.07, 2.91), 6.19, 11.61, 1)
    }
    // Only two lights: the local append plus one confirmed follower.
    if (t >= 2.51) {
      cyan.check(-18.74)
      white.box(-16.17, 1.25, 16.85, 9.86, 0.32, 0.26)
    }
    if (commit === 1) {
      amber.trace(APPLY, ramp(t, 3.18, 3.51), white)
      for (let i = 0; i < 8; i++) {
        if (t < 3.43 + i * 0.026) break
        const x = 10.29 + i * 1.5
        amber.box(x, 6.69, 12.76, 1.22, 0.4, 1.12)
        amber.box(x, 5.36, 16, 0.79, 0.38, 0.18)
      }
    }
    for (let i = 0; i < banks.length; i++) banks[i].upload()
  }
  update(0)
  kit.animate(update)
}

export function buildRaftInterior(kit: MetroKit): void {
  const bronze = new THREE.MeshStandardMaterial({
    color: 0xad682a, emissive: 0x341704, metalness: 0.62, roughness: 0.32,
  })
  for (const peer of [LEFT, LEADER, RIGHT]) cabinet(kit, peer, bronze)
  links(kit, bronze)
  consoles(kit, bronze)
  cooling(kit, bronze)
  animateLog(kit, bronze)
}
