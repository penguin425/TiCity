// SPDX-License-Identifier: Apache-2.0

import * as THREE from 'three'
import { METROPOLIS } from '../layout'
import type { MetroKit, XYZ } from './kit'

const TURN = Math.PI * 2

/** Twin gatehouses span the two traffic directions. The carriageway and the
 * check-in arches share the same axis even if a district moves. */
export function buildGateway(kit: MetroKit) {
  const { tidb, tiproxy } = METROPOLIS
  kit.root.rotation.y = Math.atan2(tiproxy[0] - tidb[0], tiproxy[2] - tidb[2])
  for (const side of [-1, 1]) {
    const x = side * 12
    kit.drum('black', [x, 1, 0], 5.1, 3.4, 10, 4.6)
    kit.drum('steel', [x, 3, 0], 4.2, 1.3, 10)
    kit.drum('cyan', [x, 3.8, 0], 3.9, .32, 10)
    kit.box('hull', [x, 10.6, 0], [5.5, 15.2, 11])
    for (const face of [-1, 1]) {
      kit.box('black', [x, 10.4, 5.52 * face], [3.2, 11, .22])
      for (let i = 0; i < 7; i++) {
        kit.box('steel', [x, 5.8 + i * 1.4, 5.78 * face], [2.9, .64, .62])
      }
      kit.box('ice', [x + side * 1.94, 11, 5.57 * face], [.18, 12, .11])
      kit.box('steel', [x, 18.4, 4.9 * face], [6.2, 4.5, 1.8], [0, 0, -side * .5])
      for (let i = 0; i < 5; i++) kit.box('amber', [x + side * 2.31, 15.6 + i * .55, face * 5.88], [.44, .19, .2])
    }
    kit.box('alloy', [side * 10.6, 20.9, 0], [6.7, 4.1, 11.6], [0, 0, -side * .63])
    kit.box('hull', [side * 10.6, 20.9, 0], [6.7, 3.55, 12.3], [0, 0, -side * .63])
    kit.box('cyan', [side * 10.5, 20.9, 0], [4.5, .21, 12.44], [0, 0, -side * .63])
    for (let j = 0; j < 4; j++) kit.box('steel', [side * 13.4, 17.6, j * 2.8 - 4.2], [2.9, 2.8, 1.4], [0, 0, -side * .62])
  }
  for (const z of [-4.6, -2, 2, 4.6]) {
    const center: XYZ = [0, 12.9, z]
    kit.ring('black', center, 9.55, .95, [Math.PI / 2, 0, 0], 52)
    kit.ring('cyan', center, 8.68, .38, [Math.PI / 2, 0, 0], 52)
    kit.ring('ice', [0, 12.9, z + .29], 8.56, .13, [Math.PI / 2, 0, 0], 52)
    for (const s of [-1, 1]) kit.glow([s * 8.1, 12, z], 9, 0x33dfff, .85)
  }
  kit.box('black', [0, 21.62, 0], [19.4, 3.9, 11.9])
  kit.box('steel', [0, 23.8, 0], [18.6, 1.4, 11.6])
  for (let j = -2; j <= 2; j++) {
    kit.box('hull', [j * 3.63, 24.65, 0], [3.52, .41, 10.8])
    kit.box('alloy', [j * 3.63, 24.91, 0], [3.22, .22, 10.46])
    for (const side of [-1, 1]) {
      kit.box('steel', [j * 3.63, 25.06, side * 3.8], [2.9, .14, 2.22])
      for (let row = -2; row <= 2; row++) {
        kit.box('black', [j * 3.63, 25.15, side * 3.8 + row * .33], [1.9, .06, .16])
      }
      kit.box('glass', [j * 3.63, 25.07, side * 1.24], [2.91, .1, 2.16])
    }
  }
  for (const s of [-1, 1]) {
    kit.box('alloy', [0, 20.3, s * 6.03], [19, .36, .28])
    kit.box('glass', [0, 22, s * 6.02], [17, 1.63, .38])
    for (let i = -14; i <= 14; i++) {
      kit.box(i % 4 ? 'cyan' : 'ice', [i * .54, 22, s * 6.25], [.24, i % 3 ? .43 : .76, .08])
    }
    kit.box('cyan', [0, 23.5, s * 5.98], [18, .20, .11])
    kit.glow([0, 21, s * 6.3], 17, 0x21baff, .43)
  }
  kit.glow([0, 25.1, 0], 9, 0x56eaff, 1)
  kit.glow([0, 13, 5.5], 25, 0x42ddff, .86)
  // Segmented outer clearance scanners, with luminaires facing the approach.
  for (const s of [-1, 1]) {
    const x = s * 35
    const rotation: XYZ = [0, 0, Math.PI / 2]
    for (const dx of [-2, 2]) {
      kit.ring('steel', [x + dx, 15, 0], 14, .76, rotation, 68)
      kit.ring('ice', [x + dx, 15, 0], 13.21, .18, rotation, 68)
    }
    kit.ring('glass', [x, 15, 0], 14, 2, rotation, 64)
    kit.ring('cyan', [x, 15, 0], 12, .26, rotation, 64)
    for (let i = 0; i < 36; i++) {
      const a = i * TURN / 36
      const y = Math.cos(a)
      const z = Math.sin(a)
      kit.box(i % 6 ? 'hull' : 'alloy', [x, 15 + y * 15.2, z * 15.2], [4.2, 1.57, 2.43], [a, 0, 0])
      kit.box(i % 6 ? 'cyan' : 'ice', [x + 2.22, 15 + y * 14.48, z * 14.48], [.23, .58, 2.15], [a, 0, 0])
      if (i % 6 === 0) kit.glow([x + 2.7, 15 + y * 14.4, z * 14.4], 7, 0x3fefff, .74)
    }
    // Fork into the two sides of the rim so the aperture remains clear.
    for (const side of [-1, 1]) {
      const pivot: XYZ = [s * 26, 14.5, side * 1.1]
      const shoe: XYZ = [s * 33.6, 14.5, side * 14]
      kit.beam('hull', pivot, shoe, 1.34, 8)
      kit.beam('steel', [s * 26, 15.7, side], [s * 33.6, 15.7, side * 14], .47, 6)
      kit.beam('cyan', [s * 26, 16.15, side], [s * 33.6, 16.15, side * 14], .11)
      kit.box('alloy', shoe, [3.6, 3.3, 3.2])
    }
    kit.box('black', [s * 20, 14, 0], [13, 2.8, 2.8])
    for (let j = 0; j < 5; j++) {
      kit.box('steel', [s * (15 + j * 2.42), 14.05, 0], [.64, 3.2, 3.25], [0, 0, j % 2 ? .56 : -.56])
      kit.box('ice', [s * (15 + j * 2.42), 13.42, 1.48], [.84, .22, .12])
    }
    kit.box('hull', [s * 20, 15, 0], [14, 2.1, 3.3])
    kit.box('cyan', [s * 20, 15.2, 1.69], [14, .18, .12])
    kit.box('steel', [s * 20, 16.21, 0], [14, .42, 3.2])
  }
}
