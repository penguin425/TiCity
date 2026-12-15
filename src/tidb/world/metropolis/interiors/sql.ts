// SPDX-License-Identifier: Apache-2.0

import * as THREE from 'three'
import type { Finish, MetroKit, XYZ } from '../kit'

export const sqlPins: readonly XYZ[] = [
  [-27, 20, -4], [-9, 19.5, -4], [9, 20, -4], [27, 20, -4],
]

const colors = [0x31dfff, 0x60ffca, 0xffaa38, 0x5dbbff]
const front: XYZ = [Math.PI / 2, 0, 0]
const tau = Math.PI * 2

function phase(time: number, step: number) {
  return Math.max(0, Math.min(1, time - step))
}

// All travels are sampled from the step clock, including during scrubbing.
// Straight segments share the exact corners of the corresponding light pipes.
function transit(kit: MetroKit) {
  const routes: Array<{
    step: number, path: readonly XYZ[], ends: number[], start: number, duration: number, count: number,
  }> = []
  function send(step: number, path: readonly XYZ[], count = 2, start = 0, duration = 1) {
    const ends = [0]
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i]
      ends.push(ends[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]))
    }
    routes.push({ step, path, ends, start, duration, count })
  }

  function install() {
    const capacity = routes.reduce((sum, r) => sum + r.count, 0)
    const beads = new THREE.InstancedMesh(
      new THREE.SphereGeometry(1, 8, 5), kit.mat('white'), capacity * 2,
    )
    beads.frustumCulled = false
    kit.root.add(beads)
    const head = new THREE.Object3D()
    const along = new THREE.Vector3(), forward = new THREE.Vector3(0, 0, 1)
    const white = new THREE.Color(0xffffff)
    let k = 0
    for (const route of routes) {
      const tint = new THREE.Color(colors[route.step])
      for (let i = 0; i < route.count; i++) {
        beads.setColorAt(k++, tint)
        beads.setColorAt(k++, white)
      }
    }
    kit.animate(time => {
      let index = 0
      for (const { step, path, ends, start, duration, count } of routes) {
        const progress = (time - step - start) / duration
        const size = Math.max(0, Math.min(1, progress * 10, (1 - progress) * 10))
        const total = ends[ends.length - 1]
        for (let i = 0; i < count; i++) {
          const d = ((Math.max(0, progress) * 1.26 + i / count) % 1) * total
          let j = 1
          while (ends[j] < d) j++
          const a = path[j - 1], b = path[j]
          along.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize()
          head.quaternion.setFromUnitVectors(forward, along)
          head.position.set(...a).addScaledVector(along, d - ends[j - 1])
          head.scale.set(.31, .31, .82).multiplyScalar(size)
          head.updateMatrix()
          beads.setMatrixAt(index++, head.matrix)
          head.position.addScaledVector(along, .48 * size)
          head.scale.set(.39, .39, .48).multiplyScalar(size)
          head.updateMatrix()
          beads.setMatrixAt(index++, head.matrix)
        }
      }
      beads.instanceMatrix.needsUpdate = true
    })
  }
  return { send, install }
}

type Send = ReturnType<typeof transit>['send']
interface Station {
  kit: MetroKit
  lamp: THREE.MeshBasicMaterial
  pane: THREE.MeshBasicMaterial
  send: Send
}

function station(kit: MetroKit, step: number, send: Send): Station {
  const [x] = sqlPins[step]
  const color = new THREE.Color(colors[step])
  const lamp = new THREE.MeshBasicMaterial({ color })
  const pane = new THREE.MeshBasicMaterial({
    color, transparent: true, opacity: .12, depthWrite: false, blending: THREE.AdditiveBlending,
  })
  kit.animate(time => {
    const t = phase(time, step)
    const pulse = Math.min(1, t * 9, (1 - t) * 8)
    lamp.color.copy(color).multiplyScalar(.36 + pulse * 2.1)
    pane.opacity = .085 + pulse * .14
  })

  // Two recessed bus channels flank each machine. Their exposed tie bars and
  // access slots give the cutaway a consistent scale across the four stations.
  kit.box('hull', [x, .34, -3.5], [16.4, .68, 21.4])
  kit.box('black', [x, .79, -3.5], [15.9, .26, 20.8])
  kit.box('deck', [x, .98, -3.5], [14.6, .18, 20.4])
  for (const sign of [-1, 1]) {
    const side = x + sign * 7.72
    kit.box('alloy', [side, .94, -3.5], [.35, .36, 20.85])
    kit.box(lamp, [side - sign * .28, 1.08, -3.5], [.19, .1, 20.41])
    for (let i = 0; i < 13; i++) {
      kit.box('steel', [side + sign * .36, .77, i * 1.57 - 13], [.71, .32, .49])
    }
    for (let i = 0; i < 6; i++) {
      const z = -11.9 + i * .57
      kit.box('black', [x + sign * 5.8, 1.09, z], [2.04, .07, .28])
    }
    const conduit = x + sign * 6.75
    kit.pipe('steel', [[conduit, 1.3, -12], [conduit, 1.3, 4], [conduit - sign, 1.3, 5], [x, 1.3, 5]], .23)
    kit.pipe(lamp, [[conduit, 1.52, -12], [conduit, 1.52, 4], [conduit - sign, 1.52, 5], [x, 1.52, 5]], .08)
  }
  kit.box('steel', [x, 1.33, -13.3], [15.7, .74, .78])
  for (let i = 0; i < 10; i++) {
    kit.box(i % 3 ? 'black' : lamp, [x - 6.3 + 1.4 * i, 1.75, -13.3], [1.12, .11, .52])
  }

  // Transfer rail on the near side, with physical chevrons for a paused view.
  if (step < 3) {
    const left = x + (step === 0 ? 4.91 : 3.72)
    const right = x + 14.28
    const path: XYZ[] = [
      [left, 3.18, 11.3], [left, 3.18, 12.97], [left + 1.61, 2.15, 14.6],
      [right - 1.61, 2.15, 14.6], [right, 3.18, 12.97], [right, 3.18, 11.3],
    ]
    for (const socket of [left, right]) {
      kit.box('steel', [socket, 1.57, 11.22], [1.62, 3.14, 1.5])
      kit.box('black', [socket, 3.11, 11.22], [1.45, .52, 1.37])
      kit.box(lamp, [socket, 3.41, 11.22], [1.13, .13, .47])
    }
    for (const dz of [-.85, .85]) {
      kit.beam('alloy', [left + 1.38, 1.51, 14.6 + dz], [right - 1.38, 1.51, 14.6 + dz], .17)
    }
    for (const offset of [7.3, 9.3, 11.3]) {
      kit.box('hull', [x + offset, .7, 14.6], [1.06, 1.4, 2.42])
      kit.pipe('ice', [[x + offset - .46, 2.7, 14], [x + offset + .2, 2.7, 14.6], [x + offset - .46, 2.7, 15.2]], .12)
    }
    kit.pipe('black', path.map(([a, b, c]) => [a, b - .52, c]), .52)
    kit.pipe(lamp, path, .19)
    send(step, path, 2, .36, .64)
  }
  return { kit, lamp, pane, send }
}

function parse({ kit, lamp, pane, send }: Station) {
  const x = -27, z = -4
  // Hologram well, with a glass sector behind the syntax tree.
  kit.drum('steel', [x, 1.62, z], 6.83, 1.1, 36, 6.52)
  kit.drum('black', [x, 2.44, z], 6.37, .58, 36)
  kit.drum('glass', [x, 2.85, z], 5.34, .39, 36)
  for (const r of [2.07, 4.91, 6.37]) kit.ring(lamp, [x, 3, z], r, .13, undefined, 36)
  for (let i = 0; i < 24; i++) {
    const a = i * tau / 24
    kit.box(i % 3 ? 'alloy' : 'ice', [x + 5.68 * Math.sin(a), 2.83, z + 5.68 * Math.cos(a)], [.29, .19, .73], [0, a, 0])
  }
  pane.side = THREE.DoubleSide
  pane.forceSinglePass = true
  kit.add(pane, new THREE.CylinderGeometry(7.24, 7.24, 13.4, 24, 1, true, Math.PI * .63, Math.PI * .74), [x, 10, z])
  const glassEdge = (i: number, y: number): XYZ => {
    const a = Math.PI * (.63 + .74 * i / 24)
    return [x + 7.24 * Math.sin(a), y, z + 7.24 * Math.cos(a)]
  }
  for (const i of [0, 24]) {
    kit.beam('steel', glassEdge(i, 1.11), glassEdge(i, 16.7), .2)
    kit.beam(lamp, glassEdge(i, 16.7), glassEdge(i, 17.09), .23)
  }
  for (let i = 0; i < 24; i++) {
    kit.beam('alloy', glassEdge(i, 16.7), glassEdge(i + 1, 16.7), .11)
    kit.beam(lamp, glassEdge(i, 3.31), glassEdge(i + 1, 3.31), .12)
  }
  const prism = new THREE.OctahedronGeometry(1)
  const node = (point: XYZ, r: number) => {
    kit.ring('steel', point, r + .32, .14, front, 16)
    kit.ring(lamp, point, r + .13, .1, front, 16)
    kit.add(lamp, prism, point, [0, .38, .15], [r, r, r])
    kit.glow(point, r * 6.5, colors[0], .49)
  }
  const root: XYZ = [x, 17, z]
  node(root, 1.49)
  for (const dx of [-4.65, 0, 4.65]) {
    const branch: XYZ = [x + dx, 12, z]
    node(branch, .99)
    kit.beam(lamp, branch, root, .14)
    send(0, [root, branch], 1, .16, .72)
    for (const sign of [-1, 1]) {
      const leaf: XYZ = [x + dx + sign * 1.22, 7.4, z]
      node(leaf, .58)
      kit.beam(lamp, leaf, branch, .12)
      kit.beam(pane, [x + dx * .28, 3.1, z], leaf, .19)
      send(0, [branch, leaf], 1, .3, .7)
    }
  }
  // Token tape crosses a translating scanner before the tree is expanded.
  kit.box('hull', [x, 1.17, 8.91], [8.73, 2.31, 12.53])
  kit.box('black', [x, 2.4, 8.91], [7.94, .34, 12.4])
  for (const sign of [-1, 1]) {
    kit.box('alloy', [x + sign * 3.98, 2.65, 8.91], [.37, .61, 12.63])
    kit.box(lamp, [x + sign * 3.98, 3, 8.91], [.18, .09, 12.63])
  }
  for (let row = 0; row < 8; row++) {
    const width = 1.47 + (row * 3 % 5) * .55
    kit.box(row % 3 ? 'glass' : lamp, [x - 3 + width / 2, 2.67, 4 + row * 1.4], [width, .2, .74])
    kit.box(row % 2 ? 'alloy' : 'gold', [x + width / 2 + .19, 2.67, 4 + row * 1.4], [5.62 - width, .2, .74])
  }
  const scanner = new THREE.Mesh(new THREE.BoxGeometry(8.62, .45, .63), lamp)
  scanner.position.set(x, 3.49, 13.9)
  kit.root.add(scanner)
  kit.animate(time => { scanner.position.z = 13.9 - 10.56 * phase(time, 0) })
  kit.glow([x, 3.26, z], 13, colors[0], .55)
}

// A relation is drawn as a set of columns. The sequence is schematic and
// does not contain data taken from a query or from its result.
function relation({ kit, lamp, pane }: Station, [x, y, z]: XYZ, columns: number, rows: number) {
  const width = columns * 1.24 + .64, height = rows * .88 + .53
  kit.box('black', [x, y, z], [width, height, .47])
  kit.box(pane, [x, y, z + .31], [width, height, .16])
  for (const sign of [-1, 1]) {
    kit.box('alloy', [x + sign * width / 2, y, z], [.2, height, .55])
    kit.box(lamp, [x, y + sign * height / 2, z], [width, .15, .58])
  }
  for (let i = 0; i < columns; i++) {
    for (let j = 0; j < rows; j++) {
      kit.box(j === rows - 1 || i === 0 ? lamp : (i + j) % 2 ? 'glass' : 'steel',
        [x + 1.24 * (i - (columns - 1) / 2), y + .88 * (j - (rows - 1) / 2), z + .41],
        [1.06, .68, .16])
    }
  }
}

function logical(stage: Station) {
  const { kit, lamp, pane, send } = stage
  const x = -9
  // Two scans feed a join. Successive operators narrow the flow into one
  // projection. The vertical carrier lets each operator be read in profile.
  for (const sign of [-1, 1]) {
    const side = x + 6.75 * sign
    kit.box('steel', [side, 9.28, -7], [.68, 16.43, .95])
    kit.box('black', [side, 9.5, -6.47], [.47, 14.76, .24])
    kit.box(lamp, [side, 9.5, -6.28], [.24, 14.14, .13])
    kit.beam('alloy', [side, 1.5, -11], [side, 13.3, -7], .27, 6)
    for (let i = 0; i < 6; i++) kit.box('alloy', [side, 3 + i * 2.62, -7], [1.07, .25, 1.49])
    const slot = x + sign * 3.55
    relation(stage, [slot, 5.01, .43], 4, 4)
    kit.box('steel', [slot, 2.09, 0], [5.98, 2.04, 2.06])
    kit.box('black', [slot, 2.25, 1.03], [5.47, 1.28, .18])
    for (let j = 0; j < 8; j++) {
      kit.box(j % 3 ? lamp : 'amber', [slot + j * .61 - 2.13, 2.28, 1.19], [.25, .5, .14])
    }
    const path: XYZ[] = [[slot, 2.98, 1.13], [slot, 7.36, 1.13], [slot, 8.12, -.15], [x, 10.45, -3]]
    kit.pipe(lamp, path.slice(1), .19)
    send(1, path, 2, 0, .8)
    for (const side of [-1, 1]) {
      kit.beam('steel', [slot + side * 2.65, 7.1, .39], [slot + side * .93, 8.55, -.91], .13)
    }
  }
  kit.box('hull', [x, 10.18, -5.83], [13.87, .86, 2.15])
  kit.box(lamp, [x, 10.27, -4.73], [13.45, .18, .23])
  kit.drum(pane, [x, 10.68, -3], 3.3, 2.16, 8, 2.45)
  kit.ring('steel', [x, 9.65, -3], 3.28, .32, undefined, 16)
  kit.ring(lamp, [x, 9.87, -3], 3.18, .16, undefined, 16)
  kit.ring(lamp, [x, 11.78, -3], 2.51, .17, undefined, 16)
  for (const dx of [-1.61, 0, 1.61]) {
    const path: XYZ[] = [[x + dx, 10.21, -3], [x + dx, 15.2, -4]]
    kit.pipe(lamp, path, .11)
    send(1, path, 1, .27, .73)
  }
  relation(stage, [x, 16.14, -4], 6, 4)
  kit.glow([x, 10.77, -2.24], 10, colors[1], .49)

  // An illuminated channel rises through the operator stack.
  const carrier = new THREE.Mesh(new THREE.BoxGeometry(11.93, .22, 4.44), pane)
  carrier.position.set(x, 3, -3.74)
  kit.root.add(carrier)
  kit.animate(time => { carrier.position.y = 3 + phase(time, 1) * 13.25 })

  kit.box('steel', [x, 1.08, 7.61], [12.96, 2.16, 7.34])
  kit.box('black', [x, 2.24, 7.61], [12.47, .21, 6.96])
  for (let i = 0; i < 9; i++) {
    for (const sign of [-1, 1]) {
      const offset = sign * (i * .61 + .73)
      kit.box(i % 3 === 0 ? lamp : 'steel', [x + offset, 2.44, 7.61], [.29, .26, 5.37 - (i % 3)])
    }
  }
}

function optimize({ kit, lamp, pane, send }: Station) {
  const x = 9, z = -4
  kit.drum('hull', [x, 2.14, z], 6.9, 2.14, 16, 6.56)
  kit.drum('black', [x, 3.39, z], 6.66, .5, 16)
  kit.drum('glass', [x, 3.92, z], 5.42, .64, 16)
  kit.ring(lamp, [x, 3.68, z], 6.25, .18, undefined, 32)
  for (let j = 0; j < 24; j++) {
    const a = tau * j / 24
    kit.box(j % 4 ? 'steel' : lamp, [x + 6.75 * Math.sin(a), 2.1, z + 6.75 * Math.cos(a)], [.73, 1.45, .31], [0, a, 0])
  }
  const center: XYZ = [x, 11.76, z]
  kit.ring('alloy', center, 6.69, .43, front, 48)
  kit.ring(lamp, center, 6.44, .16, front, 48)
  for (let j = 0; j < 36; j++) {
    const a = tau * j / 36
    kit.box(j % 3 ? 'steel' : lamp, [x + 6.72 * Math.cos(a), 11.76 + 6.72 * Math.sin(a), z + .41], [.83, .24, .28], [0, 0, a])
  }
  kit.add(pane, new THREE.IcosahedronGeometry(3.02, 1), center)
  kit.add(lamp, new THREE.IcosahedronGeometry(1.57), center)
  kit.glow([x, 11.76, z + 1.31], 14, colors[2], .83)
  for (let i = 0; i < 3; i++) {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(5.65 - i * .61, .15, 6, 40), i === 1 ? kit.mat('alloy') : lamp)
    hoop.position.set(...center)
    kit.root.add(hoop)
    kit.animate(time => {
      const turn = phase(time, 2) * tau
      hoop.rotation.set(.73 + i * .79, i * .79 + turn, .64 * Math.sin(turn + i))
    })
  }

  // Competing access paths share endpoints. The selected path has a raised
  // triple rail as well as a colour change, so it reads with motion stopped.
  kit.box('hull', [x, .86, 7.13], [15.43, 1.72, 10.06])
  kit.box('black', [x, 1.88, 7.13], [14.9, .38, 9.46])
  const chosen = new THREE.MeshBasicMaterial({ color: 0xffbe43 })
  const candidate = new THREE.MeshBasicMaterial({ color: 0x6495d1 })
  const gold = new THREE.Color(0xffb341), cool = new THREE.Color(0x6495d1)
  kit.animate(time => {
    const t = phase(time, 2)
    const selected = THREE.MathUtils.smoothstep(t, .21, .46)
    candidate.color.copy(cool).multiplyScalar(.53 + 1.39 * Math.sin(Math.PI * Math.min(1, t * 2.3)))
    chosen.color.copy(cool).lerp(gold, selected).multiplyScalar(.83 + 2.3 * selected)
  })
  for (const offset of [-1, 0, 1]) {
    const row = 7.13 + 3.21 * offset
    const path: XYZ[] = [
      [x - 6.91, 2.8, 7.13], [x - 4.7, 2.8, row], [x + 4.7, 2.8, row], [x + 6.91, 2.8, 7.13],
    ]
    kit.pipe(offset ? candidate : chosen, path, .19)
    if (!offset) {
      for (const side of [-1, 1]) {
        kit.beam('alloy', [x - 4.73, 2.8, row + side * .59], [x + 4.73, 2.8, row + side * .59], .13)
      }
    }
    send(2, path, offset ? 1 : 3, offset ? .03 : .24, offset ? .44 : .76)
    for (const i of [-1, 0, 1]) {
      kit.drum('steel', [x + i * 3.5, 2.36, row], .77, .62, 8)
      kit.drum(offset ? candidate : chosen, [x + i * 3.5, 2.75, row], .6, .22, 8)
    }
  }
  for (const sign of [-1, 1]) {
    kit.drum('steel', [x + sign * 6.91, 2.54, 7.13], .93, 1.12, 8)
    kit.drum(lamp, [x + sign * 6.91, 3.24, 7.13], .7, .28, 8)
    kit.beam('steel', [x + sign * 6.91, 3.31, 7.13], [x + sign * 6.4, 10.42, z], .19)
  }
}

function distribute({ kit, lamp, pane, send }: Station) {
  const x = 27
  // An open dispatch switch fans work out over three execution lanes.
  const hub: XYZ = [x, 16.54, -5.12]
  kit.box('steel', [x, 13.33, -7.86], [15.31, .93, 1.87])
  kit.box('black', [x, 13.42, -6.84], [14.66, .71, .26])
  kit.box(lamp, [x, 13.48, -6.65], [14.38, .21, .16])
  for (const sign of [-1, 1]) {
    kit.box('hull', [x + sign * 7.12, 7.32, -7.86], [.64, 12.64, 1.49])
    kit.beam('alloy', [x + sign * 7.12, 2.17, -12.2], [x + sign * 7.12, 12.98, -7.86], .21)
    kit.beam('steel', [x + sign * 6.74, 13.64, -7.86], [x + sign * 2.48, 16.54, -5.12], .34)
  }
  kit.ring('hull', hub, 2.69, .41, front, 6)
  kit.ring(lamp, hub, 2.33, .23, front, 6)
  kit.add(pane, new THREE.IcosahedronGeometry(2.06), hub)
  kit.add(lamp, new THREE.OctahedronGeometry(1.56), hub)
  kit.glow([x, 16.54, -4.21], 14, colors[3], .78)
  for (const lane of [-1, 0, 1]) {
    const center = x + lane * 5.61
    const path: XYZ[] = [
      hub, [center, 13.28, -3.56], [center, 11.47, -1.56], [center, 4.17, -1.56],
      [center, 2.84, -.21], [center, 2.84, 5.27], [center, 4.48, 6.91], [center, 4.48, 8.51],
    ]
    kit.pipe(lamp, path, .18)
    send(3, path, 3, .07 * (lane + 1), .86)
    kit.box('black', [center, 6.37, -4.34], [4.65, 10.6, 3.99])
    for (const side of [-1, 1]) {
      const edge = center + side * 2.15
      kit.box('steel', [edge, 6.37, -4.04], [.49, 10.64, 4.52])
      kit.box('alloy', [edge, 6.37, -1.76], [.23, 10.61, .15])
      kit.box('steel', [center, 6.37 + side * 5.15, -3.94], [4.95, .44, 4.63])
      kit.beam('steel', [center + side * .52, 2.58, 0], [center + side * .52, 2.58, 5.74], .19)
    }
    for (let slot = 0; slot < 8; slot++) {
      const y = 2.14 + slot * 1.19
      kit.box('hull', [center, y, -2.34], [3.86, .97, .74])
      kit.box('black', [center, y, -1.92], [3.54, .69, .14])
      for (const side of [-1, 1]) {
        kit.box(slot % 3 === 0 ? 'amber' : lamp, [center + side * 1.42, y, -1.76], [.26, .3, .14])
        kit.box('steel', [center + side * .81, y, -1.76], [.57, .15, .14])
      }
    }
    // A storage symbol at each endpoint keeps dispatch distinct from
    // execution on the server lanes above.
    const z = 9.24
    kit.drum('steel', [center, .49, z], 2.66, .98, 20)
    for (let i = 0; i < 3; i++) {
      const y = 1.51 + i * 1.11
      kit.drum('black', [center, y, z], 2.47, 1.11, 24)
      kit.drum('glass', [center, y, z], 2.52, .72, 24)
      kit.ring(lamp, [center, y + .42, z], 2.47, .13, undefined, 24)
    }
    kit.drum('steel', [center, 4.42, z], 2.49, .29, 24)
    kit.drum('black', [center, 4.61, z], 1.94, .14, 24)
    kit.ring(lamp, [center, 4.73, z], 1.52, .14, undefined, 24)
    kit.glow([center, 4.82, z], 6.9, colors[3], .51)
  }
}

export function buildSqlInterior(kit: MetroKit): void {
  const packets = transit(kit)
  const builders = [parse, logical, optimize, distribute]
  builders.forEach((build, i) => build(station(kit, i, packets.send)))
  packets.install()
}
