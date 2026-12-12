// SPDX-License-Identifier: Apache-2.0

import * as THREE from 'three'
import type { Finish, MetroKit, XYZ } from './kit'

const TAU = Math.PI * 2
const APPROACH = Math.atan2(162, 163)
const WATERLINE: XYZ = [0, 0, 0]

function polar(center: XYZ, a: number, r: number, dy: number, tangent = 0): XYZ {
  const c = Math.cos(a), s = Math.sin(a)
  return [center[0] + r * s + tangent * c, center[1] + dy, center[2] + r * c - tangent * s]
}

// Open sleeves leave the machinery inside a cylinder visible from above.
function sleeve(k: MetroKit, finish: Finish, at: XYZ, radius: number, height: number, n: number) {
  k.add(finish, new THREE.CylinderGeometry(radius, radius, height, n, 1, true), at)
}

function breakwater(k: MetroKit): void {
  k.drum('black', [0, 0, 0], 59, 5, 96, 62)
  k.drum('steel', [0, 2.9, 0], 62, 0.8, 96)
  k.drum('black', [0, 5.4, 0], 60.4, 4.2, 96)
  k.drum('hull', [0, 7.68, 0], 60.5, 1.16, 96, 62)
  k.drum('deck', [0, 8.54, 0], 62, 0.56, 96)
  sleeve(k, 'cyan', [0, 6.76, 0], 60.49, 0.34, 96)
  k.ring('alloy', [0, 7.96, 0], 61.8, 0.31, undefined, 96)

  const point = (a: number, r: number, y: number, dx = 0) => polar(WATERLINE, a, r, y, dx)
  for (let i = 0; i < 48; i++) {
    const a = TAU * i / 48
    const yaw: XYZ = [0, a, 0]
    k.box('hull', point(a, 60.55, 4.77), [6.2, 2.86, 1.1], yaw)
    k.box('steel', point(a, 61.45, 4.95, -3.4), [0.98, 4.96, 1.66], yaw)
    k.box('black', point(a, 61.29, 4.9), [4.87, 1.5, 0.48], yaw)
    for (let j = -2; j <= 2; j++) {
      k.box(i % 6 === 0 ? 'amber' : 'cyan', point(a, 61.56, 5.1, j * 0.90), [0.52, 0.55, 0.14], yaw)
    }
    if (i % 3 === 0) {
      k.box('alloy', point(a, 61, 1.63), [5.3, 2.2, 2.6], yaw)
      k.glow(point(a, 62.2, 5.1), 7, i % 6 === 0 ? 0xff9c55 : 0x2cdfff, 0.52)
    }
  }

  // The radial SQL bridge lands at r=46 and crosses the tracks at grade.
  const gap = 0.113
  const arc = (style: Finish, r0: number, r1: number, y: number) => {
    const g = new THREE.RingGeometry(r0, r1, 128, 1, APPROACH + gap - TAU / 4, TAU - 2 * gap)
    k.add(style, g, [0, y, 0], [-TAU / 4, 0, 0])
  }
  arc('black', 54.9, 59.8, 8.89)
  arc('steel', 59.9, 61.72, 8.9)
  arc('cyan', 54.24, 54.62, 8.94)
  for (let i = 0; i < 144; i++) {
    const a = i * TAU / 144
    if (Math.abs(a - APPROACH) < gap) continue
    k.box('steel', point(a, 57.43, 9), [0.33, 0.15, 4.06], [0, a, 0])
    if (i % 2) continue
    k.box('hull', point(a, 60.91, 9.71), [4.96, 1.54, 1.38], [0, a, 0])
    k.box(i % 6 === 0 ? 'gold' : 'ice', point(a, 61.59, 10), [3.8, 0.29, 0.18], [0, a, 0])
    k.box('alloy', point(a, 60.91, 10.54), [5.04, 0.16, 1.44], [0, a, 0])
  }
  for (const r of [56.24, 58.62]) arc('alloy', r - 0.18, r + 0.18, 9.14)

  // A stopped, articulated tram follows the curve of the outer service line.
  for (let i = 0; i < 4; i++) {
    const a = -0.23 + i * 0.157
    const yaw: XYZ = [0, a, 0]
    k.box('black', point(a, 57.4, 9.46), [8.9, 0.6, 2.77], yaw)
    k.box('alloy', point(a, 57.4, 10.1), [8.55, 0.7, 3.22], yaw)
    k.box('glass', point(a, 57.4, 10.94), [8.51, 1, 3.13], yaw)
    k.box('alloy', point(a, 57.4, 11.63), [8.45, 0.42, 3.22], yaw)
    k.box('steel', point(a, 57.4, 12), [4.84, 0.38, 1.69], yaw)
    for (let j = -2; j <= 2; j++) {
      k.box('ice', point(a, 58.98, 10.94, j * 1.6), [1.13, 0.6, 0.12], yaw)
    }
  }
  // The access road ends in a lit stair up to the main dome's viewing deck.
  const yaw: XYZ = [0, APPROACH, 0]
  k.box('hull', point(APPROACH, 39, 8.89), [8.7, 0.22, 14.05], yaw)
  for (let i = 0; i < 16; i++) {
    const height = 0.28 + (i + 1) * 0.34
    const r = 31.71 - i * 0.82
    k.box('steel', point(APPROACH, r, 8.79 + height / 2), [8.8, height, 0.82], yaw)
    k.box(i % 4 ? 'alloy' : 'ice', point(APPROACH, r + 0.35, 8.8 + height), [8.8, 0.04, 0.12], yaw)
  }
  k.box('glass', point(APPROACH, 18.16, 13.64), [9.21, 5.54, 2.6], yaw)
  k.box('hull', point(APPROACH, 18.9, 17), [10, 1.2, 4], yaw)
  k.box('cyan', point(APPROACH, 20.91, 16.87), [9.74, 0.22, 0.16], yaw)
  for (let j = -2; j <= 2; j++) {
    k.box('ice', point(APPROACH, 19.53, 15.48, j * 2.21), [0.17, 1.84, 0.22], yaw)
    k.box('alloy', point(APPROACH, 38.12, 9.02, j * 1.29), [0.62, 0.06, 2.85], yaw)
  }
  for (const dx of [-4.65, 4.65]) {
    k.beam('alloy', point(APPROACH, 32.85, 10.1, dx), point(APPROACH, 19.6, 15.7, dx), 0.32)
    for (let i = 0; i <= 4; i++) {
      k.box('steel', point(APPROACH, 32.85 - i * 3.31, 9.44 + i * 0.72, dx),
        [0.46, 1.4 + i * 1.4, 0.46], yaw)
    }
    k.box('steel', point(APPROACH, 39.5, 9.43, dx), [0.74, 1.24, 13.3], [0, APPROACH, 0])
    k.box('cyan', point(APPROACH, 39.5, 10.1, dx), [0.32, 0.18, 13.3], [0, APPROACH, 0])
    k.beam('hull', point(APPROACH, 45.4, 8.9, dx), point(APPROACH, 45.4, 15, dx), 0.5)
    k.glow(point(APPROACH, 45.4, 15, dx), 5.4, 0xffb75e, 0.76)
  }
  k.box('alloy', point(APPROACH, 45.4, 15.06), [10.7, 0.8, 1.32], [0, APPROACH, 0])
  k.box('gold', point(APPROACH, 45.4, 15.5), [8.6, 0.24, 0.78], [0, APPROACH, 0])
}

// Inset radial vents and fan wells occupy the wedges between the three domes.
function coolers(k: MetroKit, at: XYZ, r: number, violet: Finish): void {
  const point = (a: number, radius: number, y: number) => polar(at, a, radius, y)
  k.drum('steel', point(0, 0, 0.56), r, 1.2, 32, r - 0.52)
  k.drum('black', point(0, 0, 1.46), r * 0.75, 1.2, 32)
  k.drum('hull', point(0, 0, 1.58), r * 0.39, 1.8, 24)
  sleeve(k, 'cyan', point(0, 0, 1.63), r * 0.751, 0.21, 32)
  k.ring('alloy', point(0, 0, 2.13), r * 0.73, 0.26, undefined, 32)
  k.ring(violet, point(0, 0, 2.39), r * 0.4, 0.28, undefined, 24)
  for (let i = 0; i < 24; i++) {
    const a = i * TAU / 24
    k.box('steel', point(a, r * 0.55, 2.16), [0.51, 0.18, r * 0.29], [0, a + 0.28, 0])
    k.box(i % 3 ? 'hull' : 'alloy', point(a, r * 0.835, 1.32),
      [r * 0.177, 0.32, r * 0.14], [0, a, 0])
    if (i % 3 === 0) {
      const light = point(a, r * 0.835, 1.53)
      k.box(i % 6 ? 'ice' : 'gold', light, [0.84, 0.2, 0.42], [0, a, 0])
      k.glow(light, 4, i % 6 ? 0x27ddff : 0xffaa52, 0.52)
    }
  }
  for (let j = -1; j <= 1; j++) {
    k.box('cyan', [at[0] + j * r * 0.16, at[1] + 2.53, at[2]],
      [r * 0.068, 0.19, r * (j ? 0.37 : 0.58)])
  }
  k.glow(point(0, 0, 2.9), r * 1.8, 0x6132ff, 0.55)
}

function optics() {
  const glazing = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { phase: { value: 0 } },
    vertexShader: `
      varying vec3 surface;
      varying vec3 eye;
      varying float elevation;
      void main() {
        vec4 p = modelViewMatrix * vec4(position, 1.);
        elevation = position.y;
        eye = -p.xyz;
        surface = normalMatrix * normal;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      varying vec3 surface;
      varying vec3 eye;
      varying float elevation;
      uniform float phase;
      void main() {
        vec3 n = normalize(surface);
        vec3 e = normalize(eye);
        float rim = pow(1. - clamp(dot(n,e),0.,1.), 2.);
        vec3 reflected = reflect(-e, n);
        float sheen = pow(max(0.,dot(reflected, normalize(vec3(-.6,.76,.22)))), 16.);
        vec3 tint = mix(vec3(.002,.055,.21),vec3(.002,.65,1.08),rim);
        tint += vec3(.13,.54,.92) * sheen;
        float pulse = max(0.,cos(elevation * .109 - phase));
        tint += vec3(.06,.44,.58) * pow(pulse,42.);
        gl_FragColor = vec4(tint,.39 + .53 * rim + .08 * sheen);
        #include <colorspace_fragment>
      }`,
  })
  const violet = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x6255ef).multiplyScalar(1.57) })
  return { glazing, violet }
}

type Optics = ReturnType<typeof optics>

function geodesic(k: MetroKit, center: XYZ, radius: number, glass: Finish, large: boolean): void {
  // Rotate one icosahedron vertex to the pole. With an even frequency, the
  // equator now follows complete triangle edges, leaving a level spring line.
  const source = new THREE.IcosahedronGeometry(radius, large ? 5 : 3)
  source.rotateZ(Math.atan(2 / (1 + Math.sqrt(5))))
  const p = source.getAttribute('position')
  const panels: number[] = []
  const nodes: XYZ[] = []
  const ids = new Map<string, number>()
  const edges = new Set<number>()
  const joint = new THREE.OctahedronGeometry(large ? 0.36 : 0.29)
  const index = (i: number) => {
    const x = p.getX(i), y = Math.max(0, p.getY(i)), z = p.getZ(i)
    panels.push(x, y, z)
    const key = Math.round(x * 1000) + ':' + Math.round(y * 1000) + ':' + Math.round(z * 1000)
    let id = ids.get(key)
    if (id === undefined) {
      id = nodes.length
      ids.set(key, id)
      const at: XYZ = [x + center[0], y + center[1], z + center[2]]
      nodes.push(at)
      k.add('ice', joint, at)
      if (id % 7 === 0) k.glow(at, large ? 6 : 4, 0x53efff, 0.48)
    }
    return id
  }
  const strut = (a: number, b: number) => {
    const key = Math.min(a, b) * p.count + Math.max(a, b)
    if (edges.has(key)) return
    edges.add(key)
    k.beam('cyan', nodes[a], nodes[b], large ? 0.16 : 0.125, 4)
  }
  for (let i = 0; i < p.count; i += 3) {
    if (Math.min(p.getY(i), p.getY(i + 1), p.getY(i + 2)) < -0.0001) continue
    const a = index(i), b = index(i + 1), c = index(i + 2)
    strut(a, b)
    strut(b, c)
    strut(c, a)
  }
  source.dispose()
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(panels, 3))
  geometry.computeVertexNormals()
  k.add(glass, geometry, center)
}

function observatory(k: MetroKit, optics: Optics, at: XYZ, r: number): void {
  const large = r > 20
  const sides = large ? 64 : 40
  const level = (dy: number): XYZ => [at[0], at[1] + dy, at[2]]
  const base = at[1] - 8.75
  k.drum('steel', level(0.46 - base), r + 1.64, 0.94, sides, r + 1.25)
  k.drum('window', level(-base / 2), r + 0.52, base - 0.5, sides)
  k.drum('black', level(-0.51), r + 1.21, 1.04, sides)
  k.drum('glass', level(0.02), r, 0.14, sides)
  sleeve(k, 'cyan', level(-0.41), r + 1.25, 0.23, sides)
  k.ring('ice', at, r, 0.23, undefined, sides)
  const piers = large ? 30 : 20
  for (let i = 0; i < piers; i++) {
    const a = i * TAU / piers
    k.box('alloy', polar(at, a, r + 0.86, -base / 2), [0.89, base - 0.3, 0.84], [0, a, 0])
    k.box('hull', polar(at, a, r + 0.74, -0.24), [2.72, 0.72, 1.39], [0, a, 0])
    k.box(i % 5 ? 'cyan' : 'gold', polar(at, a, r + 0.74, 0.15), [1.67, 0.11, 0.64], [0, a, 0])
  }

  // A violet core and concentric banks of processing columns remain visible
  // through the near faces, including from a low, street-level camera.
  k.drum('hull', level(0.49), r * 0.62, 0.83, sides)
  k.drum('glass', level(r * 0.39), r * 0.23, r * 0.75, 28, r * 0.16)
  for (let j = 0; j < 8; j++) {
    k.ring(j === 7 ? 'ice' : optics.violet, level(r * (0.24 + j * 0.076)),
      r * (0.28 - j * 0.008), r * 0.019, undefined, 24)
  }
  k.ring('cyan', level(1), r * 0.65, 0.21, undefined, sides)
  k.ring(optics.violet, level(0.46), r * 0.86, 0.32, undefined, sides)
  for (let i = 0; i < 12; i++) {
    const a = i * TAU / 12
    const h = r * (i % 3 ? 0.32 : 0.51)
    k.box('window', polar(at, a, r * 0.51, h / 2), [r * 0.16, h, r * 0.13], [0, a, 0])
    for (const d of [-1, 1]) {
      k.box(i % 3 ? optics.violet : 'cyan', polar(at, a, r * 0.574, h / 2, d * r * 0.067),
        [0.21, h, 0.24], [0, a, 0])
    }
    k.box('ice', polar(at, a, r * 0.51, h), [r * 0.15, 0.19, r * 0.1], [0, a, 0])
    k.glow(polar(at, a, r * 0.51, h), r * 0.72, i % 3 ? 0x8e25ff : 0x03baff, 0.95)
  }
  k.glow(level(r * 0.74), r * 1.65, 0x425cfa, 1.12)
  geodesic(k, at, r, optics.glazing, large)
}

function tower(k: MetroKit, optics: Optics, x: number, z: number, r: number, height: number): void {
  const at = (y: number): XYZ => [x, y, z]
  const foot = 15
  const length = height - foot
  k.drum('hull', at(10.44), r + 2.5, 3.28, 32, r + 1.5)
  k.drum('window', at(13.4), r + 0.76, 3.4, 32)
  k.drum('glass', at(foot + length / 2), r * 0.6, length, 24)
  sleeve(k, optics.glazing, at(foot + length / 2), r, length, 32)
  for (let j = 0; j < 24; j++) {
    const a = TAU * j / 24
    k.box(j % 3 ? 'cyan' : 'ice', polar(at(foot), a, r * 0.67, length / 2),
      [r * 0.106, length, 0.32], [0, a, 0])
    if (j % 4 !== 0) continue
    k.box('steel', polar(at(foot), a, r, length / 2), [0.48, length, 0.54], [0, a, 0])
    k.box('cyan', polar(at(foot), a, r + 0.27, length / 2), [0.16, length, 0.16], [0, a, 0])
    const wire: XYZ[] = []
    for (let i = 0; i <= 24; i++) wire.push(polar(at(foot), a + TAU * i / 24, r * 0.88, length * i / 24))
    k.pipe(j % 8 ? 'ice' : optics.violet, wire, 0.125)
  }
  for (let i = 0; i <= 4; i++) {
    const y = foot + length * i / 4
    const cap = i === 0 || i === 4
    if (cap) k.drum('black', at(y), r + 1.05, 1.8, 32)
    else sleeve(k, 'hull', at(y), r + 0.45, 1.18, 32)
    k.ring('cyan', at(y), r + (cap ? 1.18 : 0.57), 0.26, undefined, 32)
    k.ring('alloy', at(y - (cap ? 0.8 : 0.51)), r + (cap ? 1.07 : 0.49), 0.19, undefined, 32)
    if (i === 4) continue
    for (let j = 0; j < 3; j++) {
      k.glow(polar(at(y + length / 8), j * TAU / 3 + 0.28, r * 0.85, 0), r * 3.7, 0x00bcff, 0.68)
    }
  }
  k.drum('steel', at(height + 1.55), r, 1.6, 32, r * 0.73)
  k.drum('glass', at(height + 2.34), r * 0.69, 0.25, 24)
  k.ring('ice', at(height + 2.5), r * 0.53, 0.27, undefined, 24)
  k.glow(at(height + 3), 16, 0x32eaff, 0.9)
}

function blade(k: MetroKit): void {
  // A deep fin narrowing to a forward-swept crown. The layered metal flanks
  // leave a recessed blue ribbon of glazing between the two silver spines.
  const outline = [[12, 12], [27, 12], [31, 24], [35, 77], [31, 75], [18, 57], [13, 31]]
  const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)))
  k.add('hull', new THREE.ExtrudeGeometry(shape, {
    depth: 10, bevelSize: 0.34, bevelThickness: 0.35, bevelSegments: 1,
  }), [0, 0, -43])
  k.box('steel', [21.5, 11.3, -38], [20, 5, 11.6])
  k.box('glass', [21.5, 14.1, -38], [19, 1.2, 11])
  const left = (y: number) => y < 31 ? 12 + (y - 12) / 19
    : y < 57 ? 13 + (y - 31) * 5 / 26 : 18 + (y - 57) * 13 / 18
  const right = (y: number) => y < 24 ? 27 + (y - 12) / 3 : 31 + (y - 24) * 4 / 53
  for (let i = 0; i < 25; i++) {
    const y = 15.8 + i * 2.28
    const a = left(y), b = right(y)
    const width = b - a - 2.2
    k.box('glass', [(a + b) / 2, y, -32.6], [width, 2.16, 0.51])
    k.box(i % 4 ? 'cyan' : 'ice', [(a + b) / 2, y - 0.88, -32.3], [width, 0.21, 0.16])
    k.box('window', [(a + b) / 2, y, -43.38], [width, 2.16, 0.3])
  }
  for (const z of [-32.28, -43.72]) {
    for (const i of [0, 1]) {
      const profile = i ? right : left
      const ys = i ? [13, 24, 77] : [13, 31, 57, 75, 77]
      const path = ys.map((y): XYZ => [y === 77 ? 35 : profile(y), y, z])
      k.pipe('alloy', path, i ? 0.91 : 1.14)
      const offset = z > -38 ? 1 : -1
      k.pipe('ice', path.map(([x, y, z]): XYZ => [x, y, z + offset]), 0.25)
    }
  }
  for (const z of [-34.4, -38, -41.6]) {
    k.beam('cyan', [31.42, 23.8, z], [35.42, 76.7, z], 0.22)
  }
  k.box('steel', [28, 53.1, -38], [19.7, 0.78, 15.6])
  k.box('window', [28, 54.9, -38], [18.8, 3.14, 14.7])
  k.box('alloy', [28, 56.73, -38], [20.4, 0.6, 16])
  k.box('cyan', [28, 57.08, -30.5], [19.8, 0.18, 0.6])
  k.beam('alloy', [34, 76, -38], [34, 83, -38], 0.35)
  k.drum('red', [34, 83, -38], 0.56, 0.85, 8)
  k.glow([34, 83, -38], 9, 0xff573e, 1.1)
}

export function buildAnalytics(kit: MetroKit): void {
  const lens = optics()
  kit.animate(time => { lens.glazing.uniforms.phase.value = time * 0.81 })
  breakwater(kit)
  coolers(kit, [8, 8.82, 39], 11.3, lens.violet)
  coolers(kit, [-39, 8.82, 12], 8.75, lens.violet)
  coolers(kit, [38, 8.82, -18.7], 8.5, lens.violet)
  observatory(kit, lens, [-3.25, 14.6, -8.6], 25)
  observatory(kit, lens, [-21, 12.7, 31.45], 14.5)
  observatory(kit, lens, [37, 12.7, 7], 14.5)
  tower(kit, lens, -42, -8, 6, 55)
  tower(kit, lens, -35, -27, 7.2, 69)
  tower(kit, lens, -16, -42, 6.3, 58)
  blade(kit)
}
