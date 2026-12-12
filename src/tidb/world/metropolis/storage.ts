// SPDX-License-Identifier: Apache-2.0

import * as THREE from 'three'
import { METROPOLIS } from '../layout'
import type { Finish, MetroKit, XYZ } from './kit'

const TURN = Math.PI / 3
const PITCH = 37.3
const ROW = PITCH * Math.sqrt(3) / 2
const HUB: XYZ = [0, 11, 0]
const { tidb, tikv, camera } = METROPOLIS
const APPROACH = Math.atan2(tidb[2] - tikv[2], tidb[0] - tikv[0])
const LINK_HEIGHT = 4.25

function site(column: number, row: number, height: number): XYZ {
  return [column * PITCH / 2, height, row * ROW]
}

// Clockwise from east. Keep two low quays clear for the incoming viaduct.
const INNER = [
  site(2, 0, 9), site(1, 1, 9), site(-1, 1, 8.5),
  site(-2, 0, 7.8), site(-1, -1, 11), site(1, -1, 10),
]
const OUTER = [
  site(4, 0, 10), site(3, 1, 7.5), site(2, 2, 8.5), site(0, 2, 7),
  site(-2, 2, 8), site(-3, 1, 7.8), site(-4, 0, 10), site(-3, -1, 8.5),
  site(-2, -2, 11.5), site(0, -2, 9), site(2, -2, 12), site(3, -1, 11),
]

// Each island depicts three voting peers of a representative Region.
// Their positions are local to the district, at the upper deck surface.
export const STORAGE_DECKS: readonly XYZ[] = [
  OUTER[0], OUTER[2], OUTER[4], OUTER[6], OUTER[8], OUTER[10], OUTER[11], INNER[1], INNER[4],
]

/** Position relative to a deck, with optional offset along a hexagon edge. */
function radial([x, y, z]: XYZ, angle: number, distance: number, dy = 0, side = 0): XYZ {
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  return [x + c * distance - s * side, y + dy, z + s * distance + c * side]
}

function island(kit: MetroKit, deck: XYZ, lit: boolean): void {
  const [x, y, z] = deck
  // A flared waterline, recessed curtain wall and a projecting armoured lip.
  kit.drum('black', [x, 0.2, z], 20, 2.6, 6, 19.5)
  kit.drum('steel', [x, 1.8, z], 19.6, 0.6, 6)
  kit.drum('hull', [x, y / 2, z], 18.4, y - 1, 6)
  kit.drum('steel', [x, y - 1.92, z], 18.8, 1.36, 6, 20)
  kit.drum(lit ? 'amber' : 'glass', [x, y - 1.06, z], 19.9, 0.36, 6)
  kit.drum('hull', [x, y - 0.6, z], 20, 0.58, 6)
  kit.drum('deck', [x, y - 0.18, z], 19.6, 0.36, 6, 19.2)
  for (let i = 0; i < 6; i++) {
    const a = i * TURN
    const rotation: XYZ = [0, -a, 0]
    kit.box('window', radial(deck, a, 16, -y / 2 - 0.2), [0.4, y - 4.6, 14.6], rotation)
    kit.box('steel', radial(deck, a, 16.3, -2.75), [0.6, 0.42, 15.1], rotation)
    kit.box('black', radial(deck, a, 16.4, 2.22 - y), [0.9, 0.44, 15.1], rotation)
    for (const offset of [-4.9, 0, 4.9]) {
      kit.box('steel', radial(deck, a, 16.28, -y / 2, offset), [0.56, y - 4.4, 0.33], rotation)
    }
    kit.box('hull', radial(deck, a, 16.38, -y / 2, 8.22), [1.65, y - 2.3, 2.48], rotation)
    kit.box('alloy', radial(deck, a, 17.22, -y / 2, 8.22), [0.22, y - 3.4, 0.68], rotation)
    // Leave the middle of each edge free for the inter-island bridges.
    for (const sign of [-1, 1]) {
      const offset = sign * 6.22
      kit.box('steel', radial(deck, a, 16.16, 0.16, offset), [1.1, 0.44, 5.46], rotation)
      kit.box(lit ? 'amber' : 'cyan', radial(deck, a, 16.2, 0.42, offset), [0.32, 0.1, 3.2], rotation)
    }
  }
}

/** Align the beams and road surface to the slope between two deck levels. */
function bridge(kit: MetroKit, a: XYZ, b: XYZ, width: number): void {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const dz = b[2] - a[2]
  const bearing = Math.atan2(dz, dx)
  const length = Math.hypot(dx, dy, dz)
  const rotation: XYZ = [0, -bearing, Math.atan2(dy, Math.hypot(dx, dz))]
  const center: XYZ = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]
  const strip = (finish: Finish, side: number, height: number, w: number, h: number) =>
    kit.box(finish, radial(center, bearing, 0, height, side), [length, h, w], rotation)
  strip('black', 0, -0.75, width, 1.4)
  strip('steel', 0, -0.15, width, 0.32)
  for (const sign of [-1, 1]) {
    strip('hull', sign * (width / 2 - 0.22), 0.19, 0.48, 0.64)
    strip(width > 6 ? 'gold' : 'amber', sign * (width / 2 - 0.25), 0.54, 0.35, 0.22)
  }
}

function causeways(kit: MetroKit): void {
  function link(a: XYZ, b: XYZ) {
    const angle = Math.atan2(b[2] - a[2], b[0] - a[0])
    bridge(kit, radial(a, angle, 13.4, 0.58), radial(b, angle, -13.4, 0.58), 4.6)
    // Run a continuous, level-looking conductor above the service road.
    // Interpolate the mounts along the actual grade of this span.
    for (const t of [0.41, 0.59]) {
      const mount = radial(a, angle, PITCH * t, (b[1] - a[1]) * t)
      kit.box('steel', radial(mount, angle, 0, 3.38), [0.82, 0.52, 5.2], [0, -angle, 0])
      for (const side of [-2.2, 2.2]) {
        kit.box('hull', radial(mount, angle, 0, 1.7, side), [0.92, 3.34, 0.55], [0, -angle, 0])
        kit.box('alloy', radial(mount, angle, 0, 3.28, side), [1.22, 0.8, 0.84], [0, -angle, 0])
      }
    }
    kit.beam('black', radial(a, angle, 0, 3.78), radial(b, angle, 0, 3.78), 0.58, 6)
    kit.beam('gold', radial(a, angle, 0, LINK_HEIGHT), radial(b, angle, 0, LINK_HEIGHT), 0.48, 8)
    kit.beam('white', radial(a, angle, 0, LINK_HEIGHT + 0.4), radial(b, angle, 0, LINK_HEIGHT + 0.4), 0.2)
    kit.glow(radial(a, angle, PITCH * 0.5, LINK_HEIGHT + 0.25), 12, 0xffbf67, 0.64)
  }
  // The inbound viaduct replaces one spoke and cuts across both rings.
  for (let i = 0; i < 6; i++) {
    if (i !== 2) link(INNER[i], INNER[(i + 1) % 6])
    link(INNER[i], OUTER[i * 2])
    if (i !== 3) link(HUB, INNER[i])
  }
  for (let i = 0; i < 12; i++) {
    if (i !== 5) link(OUTER[i], OUTER[(i + 1) % 12])
  }
  bridge(kit, radial(HUB, APPROACH, 28, tikv[1] - HUB[1]), radial(HUB, APPROACH, 11, 2.25), 8)
}

function peer(kit: MetroKit, base: XYZ, blue: Finish, height: number, leader: boolean): void {
  const [x, y, z] = base
  const sleeve = (finish: Finish, dy: number, radius: number, h: number, top = radius) =>
    kit.drum(finish, [x, y + dy, z], radius, h, 18, top)
  sleeve('black', 0.56, 3.87, 1.15, 3.5)
  sleeve('alloy', 1.08, 3.54, 0.47, 3.25)
  sleeve(blue, height / 2, 3.08, height - 1.4)
  // Recessed gold seams between the dark blue armoured sleeves.
  for (const band of [1.83, height * 0.52, height - 1.78]) {
    sleeve('black', band, 3.4, 1.15)
    sleeve('amber', band, 3.44, 0.63)
    sleeve('white', band + 0.07, 3.46, 0.34)
  }
  sleeve('steel', height - 0.79, 3.49, 0.87, 3.35)
  sleeve('alloy', height - 0.28, 3.34, 0.32, 3.07)
  sleeve('hull', height - 0.12, 2.67, 0.24)
  sleeve(leader ? 'gold' : 'cyan', height, 2.06, 0.14)
  sleeve(blue, height + 0.08, 1.65, 0.24)
  for (let i = 0; i < 3; i++) {
    const a = i * 2 * TURN + Math.PI / 2
    const rotation: XYZ = [0, -a, 0]
    kit.box('steel', radial(base, a, 3.2, height / 2), [0.67, height - 1.36, 1.2], rotation)
    kit.box('black', radial(base, a, 3.55, height * 0.49), [0.11, height * 0.58, 0.8], rotation)
    for (let j = 0; j < 3; j++) {
      kit.box(j === 2 ? 'white' : 'cyan', radial(base, a, 3.63, height * 0.61 - j * 0.86),
        [0.14, 0.42, 0.44], rotation)
    }
    kit.box('black', radial(base, a, 2.78, height - 0.06), [0.36, 0.27, 0.96], rotation)
  }
  if (leader) {
    sleeve('white', height + 0.26, 0.66, 0.25)
    kit.glow([x, y + height + 0.4, z], 8, 0xffbd52, 0.55)
  }
}

function junction(kit: MetroKit, [x, y, z]: XYZ): void {
  kit.drum('steel', [x, y + 1.92, z], 2.6, 3.85, 8, 2.1)
  kit.drum('amber', [x, y + LINK_HEIGHT, z], 2.02, 0.84, 8)
  kit.drum('alloy', [x, y + 4.84, z], 2.24, 0.42, 8, 1.77)
  kit.drum('glass', [x, y + 5.12, z], 1.4, 0.22, 8)
}

function trio(kit: MetroKit, deck: XYZ, blue: Finish): void {
  const [x, y, z] = deck
  kit.drum('black', [x, y + 0.18, z], 16.84, 0.47, 6)
  kit.drum('steel', [x, y + 0.51, z], 16.55, 0.25, 6)
  junction(kit, deck)
  kit.ring('gold', [x, y + 0.79, z], 6.9, 0.21, undefined, 24)
  kit.glow([x, y + 6, z], 25, 0xffb452, 1.05)
  // A fixed fan facing the original overlook keeps the group legible in
  // perspective. Its orientation stays put when the viewer orbits the city.
  const bearing = Math.atan2(z + tikv[2] - camera[2], x + tikv[0] - camera[0])
  for (const side of [-1, 0, 1]) {
    const leader = side === 0
    const base = radial(deck, bearing, leader ? 8.75 : -3.2, 0.62, leader ? -0.36 : side * 9.7)
    peer(kit, base, blue, leader ? 11.9 : 9.6, leader)
    const a = Math.atan2(base[2] - z, base[0] - x)
    kit.box('black', radial(deck, a, 4.1, 0.88), [5.7, 0.62, 2.1], [0, -a, 0])
    for (const offset of [-0.5, 0.5]) {
      kit.box('amber', radial(deck, a, 4.1, 1.23, offset), [5.4, 0.2, 0.3], [0, -a, 0])
    }
  }
}

function machinery(kit: MetroKit, deck: XYZ, angle: number, quay: boolean): void {
  // Cable trenches and louvred cooling units bordering each service court.
  const rotation: XYZ = [0, -angle, 0]
  const offsetFromRoad = deck[2] * Math.cos(angle) - deck[0] * Math.sin(angle)
  for (const side of [-1, 1]) {
    if (quay && Math.abs(offsetFromRoad + side * 8) < 7) continue
    const at = (r: number, dy: number, offset = 0) => radial(deck, angle, r, dy, side * 8 + offset)
    kit.box('black', at(0, 0.25), [15, 0.52, 5.4], rotation)
    kit.box('hull', at(0, 1.18), [14, 1.48, 5], rotation)
    kit.box('window', at(0, 1.36, side * 2.5), [12.7, 0.95, 0.16], rotation)
    kit.box('steel', at(0, 2.09), [14.4, 0.4, 5.1], rotation)
    kit.box('black', at(-2, 2.35), [8.6, 0.22, 3.92], rotation)
    for (let i = 0; i < 7; i++) {
      kit.box('alloy', at(-5.56 + 1.18 * i, 2.55), [0.6, 0.38, 3.7], rotation)
    }
    kit.box('glass', at(4.5, 2.46), [3.6, 0.34, 3.92], rotation)
    kit.box('amber', at(4.5, 2.7), [2.75, 0.21, 0.55], rotation)
    kit.box('gold', at(0, 0.17, -side * 3.3), [18, 0.22, 0.44], rotation)
  }
  junction(kit, deck)
  if (quay) return
  const [x, y, z] = deck
  kit.drum('steel', [x, y + 1.1, z], 5.2, 2.25, 12, 4.75)
  kit.drum('black', [x, y + 2.28, z], 4.03, 0.33, 12)
  for (let i = 0; i < 12; i++) {
    const a = i * TURN / 2
    kit.box('alloy', radial(deck, a, 2.24, 2.56), [2.78, 0.22, 0.64], [0, -a + 0.28, 0])
  }
}

function beacon(kit: MetroKit): void {
  const core = (finish: Finish, y: number, r: number, h: number, sides = 24, top = r) =>
    kit.drum(finish, [0, y, 0], r, h, sides, top)
  core('hull', 12, 13.4, 2, 6, 12.1)
  core('gold', 13.15, 12, 0.55, 6)
  core('steel', 14.1, 11.8, 1.44, 6, 10.5)
  core('black', 14.95, 6.6, 0.55)
  core('amber', 15.4, 5.7, 0.63)
  core('alloy', 16.1, 5.9, 0.88, 24, 4.36)
  core('gold', 16.8, 4.46, 0.54)
  core('white', 19.87, 2.74, 5.74, 24, 2.1)
  core('alloy', 22.94, 3.28, 0.68, 24, 2.6)
  core('cyan', 23.42, 2.12, 0.32)
  for (let i = 0; i < 6; i++) {
    const a = i * TURN + TURN / 2
    kit.beam('steel', radial(HUB, a, 3.82, 5.52), radial(HUB, a, 2.89, 12.09), 0.38, 6)
    if (i === 2) continue // Leave the west entrance open.
    const rotation: XYZ = [0, -a, 0]
    kit.box('hull', radial(HUB, a, 12.1, 2.2), [4.7, 4.4, 3.24], rotation)
    kit.box('window', radial(HUB, a, 14.48, 2.36), [0.17, 2.82, 2.68], rotation)
    kit.box('alloy', radial(HUB, a, 12.1, 4.55), [4.9, 0.44, 3.47], rotation)
    kit.box('cyan', radial(HUB, a, 12.1, 4.81), [3.42, 0.16, 0.67], rotation)
  }
  kit.glow([0, 20, 0], 23, 0x349fff, 0.62)
  kit.glow([0, 23.78, 0], 14, 0x45bcff, 0.78)
  const halo = new THREE.Mesh(
    new THREE.TorusGeometry(5.27, 0.32, 6, 48, Math.PI * 1.84),
    kit.mat('cyan'),
  )
  halo.rotation.x = Math.PI / 2
  halo.position.y = 19.87
  kit.root.add(halo)
  kit.animate(time => {
    halo.rotation.z = time * 0.6
    halo.position.y = 19.87 + 2.08 * Math.sin(time * 1.36)
  })
}

export function buildStorage(kit: MetroKit): void {
  const blue = new THREE.MeshStandardMaterial({
    color: 0x195188, emissive: 0x082343, metalness: 0.46, roughness: 0.35,
  })
  island(kit, HUB, true)
  for (const [i, deck] of [...INNER, ...OUTER].entries()) {
    const storage = STORAGE_DECKS.includes(deck)
    island(kit, deck, storage)
    if (storage) trio(kit, deck, blue)
    else {
      const quay = deck === INNER[3] || deck === OUTER[5]
      machinery(kit, deck, quay ? APPROACH : i * TURN, quay)
    }
  }
  causeways(kit)
  beacon(kit)
}
