// SPDX-License-Identifier: Apache-2.0

import * as THREE from 'three'
import { METROPOLIS } from '../layout'
import type { Finish, MetroKit, XYZ } from './kit'

const TAU = Math.PI * 2
const HEIGHT = 119
const GLOBE_RADIUS = 24
const { tidb, pd, camera } = METROPOLIS
const ROAD = Math.atan2(tidb[0] - pd[0], tidb[2] - pd[2])
const FACE = Math.atan2(camera[0] - pd[0], camera[2] - pd[2])

function polar(angle: number, r: number, y: number, offset = 0): XYZ {
  return [
    Math.sin(angle) * r + Math.cos(angle) * offset,
    y,
    Math.cos(angle) * r - Math.sin(angle) * offset,
  ]
}

// Analytic lines on a single sphere keep the angular grid readable across
// camera distances. The surface rotates independently of the clock bezel.
function globeSurface(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vView;
      varying vec2 vUv;
      void main() {
        vNormal = normalMatrix * normal;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vView = -mv.xyz;
        vUv = uv;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying vec3 vNormal;
      varying vec3 vView;
      varying vec2 vUv;
      float line(float u) {
        float width = max(fwidth(u), 0.0001);
        float d = abs(fract(u + 0.5) - 0.5);
        return (1.0 - smoothstep(0.005, 0.012 + width, d)) * min(1.0, 0.21 / width);
      }
      void main() {
        float rim = 1.0 - max(dot(normalize(vNormal), normalize(vView)), 0.0);
        vec2 grid = vUv * vec2(28.0, 14.0);
        float lat = line(grid.y);
        float meridian = line(grid.x);
        float nodes = lat * meridian;
        float major = max(line(grid.y * 0.5), line(grid.x * 0.5));
        float net = max(lat, meridian) * 0.45 + major * 0.55;
        float facing = clamp(1.0 - rim * rim, 0., 1.);
        float halo = pow(rim, 2.4);
        float edge = pow(rim, 6.0);
        float band = 0.13 * line(vUv.y * 84.0);
        vec3 blue = vec3(0.003, 0.071, 0.145);
        vec3 light = vec3(0.13, 0.86, 1.0);
        vec3 color = blue + vec3(0.0, 0.49, 0.78) * rim;
        color += light * (net * 0.78 + band + halo * 0.85);
        color += vec3(0.84, 0.96, 1.0) * (nodes + edge * 1.75);
        gl_FragColor = vec4(color, min(1.0, 0.64 + halo + 0.32 * net * facing));
        #include <colorspace_fragment>
      }
    `,
  })
}

// Two coaxial cones share one draw call. Fade towards the tip and along
// the silhouette to keep the beacon soft from any viewing direction.
function buildBeacon(kit: MetroKit): void {
  const beam = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      varying float intensity;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float facing = max(dot(normalMatrix * normal, normalize(-mv.xyz)), 0.0);
        intensity = facing * facing * (1.0 - uv.y);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying float intensity;
      void main() {
        gl_FragColor = vec4(0.21, 0.81, 1.0, 0.58 * intensity);
      }
    `,
  })
  const y = HEIGHT + GLOBE_RADIUS
  for (const [radius, length] of [[0.79, 42], [2.8, 22]]) {
    kit.add(beam, new THREE.CylinderGeometry(0.08, radius, length, 24, 1, true),
      [0, y + length / 2, 0])
  }
  kit.glow([0, y + 7, 0], 13, 0x18e5ff, 0.28)
}

function buildOrrery(kit: MetroKit): void {
  const center = new THREE.Group()
  center.name = 'PD · timestamp orrery'
  center.position.y = HEIGHT
  kit.root.add(center)
  const shell = new THREE.Mesh(
    new THREE.SphereGeometry(GLOBE_RADIUS, 64, 40),
    globeSurface(),
  )
  shell.rotation.z = 0.16
  shell.renderOrder = 2
  center.add(shell)

  // A light, open mechanical chapter ring surrounds the projection. The
  // hands hover just clear of the sphere on the approach side.
  const face = new THREE.Group()
  face.rotation.y = FACE
  center.add(face)
  const radius = 26.6
  const facePoint = (x: number, y: number, z: number): XYZ =>
    polar(face.rotation.y, z, y + HEIGHT, x)
  for (const [r, width, finish] of [
    [radius + 0.72, 0.65, 'alloy'],
    [radius + 0.87, 0.22, 'gold'],
    [radius - 0.75, 0.19, 'ice'],
  ] as const) {
    kit.add(finish, new THREE.TorusGeometry(r, width, 6, 96),
      [0, HEIGHT, 0], [0, face.rotation.y, 0])
  }
  for (let i = 0; i < 60; i++) {
    const angle = TAU * i / 60
    const major = i % 5 === 0
    const radial = (r: number) => facePoint(Math.sin(angle) * r, Math.cos(angle) * r, 0.55)
    kit.beam(major ? 'gold' : 'ice', radial(radius - 0.4),
      radial(radius + (major ? 3.15 : 1.25)), major ? 0.54 : 0.17, 6)
    if (!major) continue
    kit.beam('white', radial(radius + 1.5), radial(radius + 3.2), 0.24, 6)
    kit.glow(radial(radius + 2.7), 5.5, 0xffc24d, 0.5)
  }
  // Three brass wheels mesh behind the clock hands. Equal pitch makes
  // the smaller wheels turn faster and adjacent teeth move together.
  const wheel = (x: number, y: number, teeth: number) => {
    const outline = new THREE.Shape()
    const radius = teeth * 0.29
    for (let i = 0; i < teeth * 4; i++) {
      const angle = i / (teeth * 4) * TAU
      const r = radius + ((i + 1) % 4 < 2 ? 0.38 : -0.37)
      const px = Math.cos(angle) * r, py = Math.sin(angle) * r
      if (i === 0) outline.moveTo(px, py)
      else outline.lineTo(px, py)
    }
    outline.closePath()
    const bore = new THREE.Path()
    bore.absarc(0, 0, radius - 1.16, 0, TAU, true)
    outline.holes.push(bore)
    const mesh = new THREE.Mesh(new THREE.ExtrudeGeometry(outline, {
      depth: 0.28, bevelEnabled: false, curveSegments: 18,
    }), kit.mat('gold'))
    mesh.position.set(x, y, 22.1)
    face.add(mesh)
    kit.add('white', new THREE.TorusGeometry(radius * 0.27, 0.16, 5, 28),
      facePoint(x, y, 22.2), [0, FACE, 0])
    return mesh
  }
  const large = wheel(10.4, 14, 18)
  const small = wheel(17.35, 8.84, 12)
  const pinion = wheel(18.24, 2.52, 10)
  const hand = (length: number, width: number, rotation: number, z: number) => {
    const needle = new THREE.Mesh(
      new THREE.CylinderGeometry(width * 0.15, width, length, 6),
      kit.mat('gold'),
    )
    needle.geometry.translate(0, length * 0.5, 0)
    needle.position.z = z
    needle.rotation.z = rotation
    face.add(needle)
    return needle
  }
  const hour = hand(11.4, 1.15, 1.02, 24.35)
  const minute = hand(16.3, 0.87, -0.96, 24.6)
  const second = hand(18.5, 0.28, -2.92, 24.95)
  kit.beam('alloy', facePoint(0, 0, 23.6), facePoint(0, 0, 25.3), 2.15, 16)
  kit.beam('white', facePoint(0, 0, 25.3), facePoint(0, 0, 25.68), 1.3, 16)
  kit.glow(facePoint(0, 0, 26.3), 12, 0xffcc66, 0.86)

  // The orbital planes stay fixed while the satellites follow their rails.
  function orbit(r: number, tilt: number, bank: number, style: Finish, width: number) {
    const axis = new THREE.Group()
    axis.rotation.set(tilt, 0, bank, 'ZXY')
    center.add(axis)
    const rail = new THREE.Mesh(new THREE.TorusGeometry(r, width, 6, 112), kit.mat(style))
    const runner = new THREE.Mesh(new THREE.SphereGeometry(1.05, 12, 8), kit.mat('white'))
    const carriage = new THREE.Group()
    runner.position.x = r
    carriage.add(runner)
    axis.add(rail, carriage)
    return carriage
  }
  const upper = orbit(35, 1.16, 0.48, 'gold', 0.52)
  const lower = orbit(32, -1.23, -0.43, 'amber', 0.36)
  const inner = orbit(33.8, 1.16, 0.48, 'ice', 0.14)

  const stars = new Float32Array(216 * 3)
  for (let i = 0; i < stars.length / 3; i++) {
    const phi = i * 2.399963
    const v = (i / 216 - 0.5) * 1.94
    const r = 25.4 + 7.5 * Math.sin(4.8 * phi) ** 2
    const planar = r * Math.sqrt(1 - v * v)
    stars.set(polar(phi, planar, v * r), i * 3)
  }
  const points = new THREE.Points(
    new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(stars, 3)),
    new THREE.PointsMaterial({
      color: 0xbeffff, size: 0.93, transparent: true, opacity: 0.84,
      depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    }),
  )
  points.renderOrder = 3
  center.add(points)
  kit.animate((time) => {
    shell.rotation.y = time * 0.062
    points.rotation.y = -time * 0.102
    large.rotation.z = time * 0.16
    small.rotation.z = 0.11 - time * 0.24
    pinion.rotation.z = 0.19 + time * 0.288
    hour.rotation.z = 1.02 - time * TAU / 43200
    minute.rotation.z = -0.96 - time * TAU / 3600
    second.rotation.z = -2.92 - time * TAU / 60
    upper.rotation.z = time * 0.28 + 0.72
    lower.rotation.z = 1.91 - time * 0.22
    inner.rotation.z = time * 0.28 + 3.86
  })
  kit.glow([0, HEIGHT, 0], 101, 0x00bdff, 0.34)
  kit.glow([0, HEIGHT, 0], 65, 0x00dfff, 0.52)
  kit.glow([0, HEIGHT + GLOBE_RADIUS, 0], 15, 0x80faff, 0.85)
}

// Each pier is a tapered, hollow-sided buttress. Its cladding, recessed
// curtain wall and luminous flutes all use the same swept cross section.
function buildPier(kit: MetroKit, azimuth: number, top: number): void {
  const steps = 30
  const profiles = Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps
    const y = 10 + (top - 10) * t
    const outer = 13.7 + 21 * (1 - t) ** 5 + 7 * t ** 6 + 5 * t ** 12
    const inner = 5.45 + 9.6 * (1 - t) ** 3 + 19 * t ** 5
    const halfWidth = 0.47 + 7.2 * (1 - t) ** 3 + 4.9 * (1 - t ** 6)
    const angle = azimuth + 0.12 * Math.sin(t * Math.PI)
    return (u: number, v: number): XYZ => polar(
      angle, inner + (outer - inner) * v, y, halfWidth * u,
    )
  })
  function strip(style: Finish, x1: number, z1: number, x2: number, z2: number) {
    const position: number[] = []
    const uv: number[] = []
    const indices: number[] = []
    for (let i = 0; i <= steps; i++) {
      const p = profiles[i]
      position.push(...p(x1, z1), ...p(x2, z2))
      uv.push(0, i / steps, 1, i / steps)
      const a = i * 2
      if (i < steps) indices.push(a, a + 1, a + 2, a + 2, a + 1, a + 3)
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    geometry.setIndex(indices)
    geometry.computeVertexNormals()
    kit.add(style, geometry)
  }

  strip('window', -0.64, 1, 0.64, 1)
  strip('gold', -0.095, 1.015, 0.095, 1.015)
  strip('glass', 0.56, 0, -0.56, 0)
  for (const sign of [1, -1]) {
    // Traversing the mirrored half in reverse retains front-face winding.
    const side = (style: Finish, x1: number, z1: number, x2: number, z2: number) => {
      if (sign === 1) strip(style, x1, z1, x2, z2)
      else strip(style, -x2, z2, -x1, z1)
    }
    side('alloy', 0.64, 1, 0.81, 1.08)
    side('steel', 0.81, 1.08, 1, 0.91)
    side('hull', 1, 0.91, 1, 0.42)
    side('window', 1, 0.42, 0.91, 0.18)
    side('alloy', 0.91, 0.18, 0.56, 0)
    side('amber', 0.44, 1.012, 0.51, 1.012)
    side('gold', 1.01, 0.75, 1.01, 0.68)
    side('alloy', 1.005, 0.58, 1.005, 0.52)
    kit.pipe('white', profiles.map((p) => p(sign * 0.81, 1.08)), 0.31)
    kit.pipe('gold', profiles.map((p) => p(sign * 0.55, 0)), 0.29)
    for (let i = 1; i < steps - 1; i++) {
      const p = profiles[i]
      kit.beam('steel', p(sign, 0.9), p(sign, 0.19), 0.115, 4)
    }
  }
  for (let i = 1; i < steps - 2; i++) {
    const p = profiles[i]
    kit.beam('black', p(-0.6, 1), p(0.6, 1), 0.13, 4)
    if (i % 3 === 0) {
      kit.beam('gold', p(-0.57, 1.01), p(0.57, 1.01), 0.086, 4)
    }
  }
  const tip = profiles[steps](0, 0.6)
  kit.drum('white', tip, 0.78, 0.8, 8, 0.3)
  kit.glow(tip, 10, 0xffce78, 0.84)
  kit.glow(profiles[1](0, 1.03), 14, 0xffae42, 0.75)
}

function buildResonator(kit: MetroKit): void {
  const axis: XYZ = [0, 0, 0]
  // Stacked light wells and a slender open bore around the optical axis.
  kit.drum('black', [0, 20, 0], 12, 17, 32, 6.4)
  kit.drum('alloy', [0, 28, 0], 7.8, 2, 32)
  kit.drum('gold', [0, 29.4, 0], 6.3, 0.9, 32)
  kit.drum('glass', [0, 32, 0], 5.7, 5, 32, 3.4)
  kit.drum('ice', [0, 50, 0], 1.8, 38, 20)
  kit.drum('white', [0, 50, 0], 1.1, 38, 16)
  for (let i = 0; i < 12; i++) {
    const a = TAU * i / 12
    kit.beam('alloy', polar(a, 5.7, 29), polar(a, 4, 67), 0.42)
    kit.beam(i % 3 === 0 ? 'gold' : 'ice', polar(a, 5.9, 32), polar(a, 4.4, 65), 0.15)
  }
  for (let i = 0; i < 6; i++) {
    const y = 34.5 + i * 5.4
    kit.ring(i === 0 || i === 5 ? 'gold' : 'alloy', [0, y, 0], 5.95 - i * 0.19, 0.29, axis, 28)
    kit.glow([0, y, 2], 14, 0x1deaff, 0.34)
  }
  kit.drum('alloy', [0, 65.5, 0], 4.7, 5, 32, 8)
  kit.drum('black', [0, 73.7, 0], 8, 11.5, 32, 8.6)
  kit.drum('steel', [0, 80, 0], 8.8, 5, 32, 11)
  for (const y of [69, 72, 75, 78]) {
    kit.ring('gold', [0, y, 0], 8.5, 0.23, axis, 28)
  }
  for (const [radius, y, style] of [
    [12.5, 82, 'alloy'], [11.2, 83.4, 'gold'], [9.8, 84.8, 'hull'],
    [8.2, 86.2, 'ice'], [6.6, 87.6, 'gold'], [5.3, 89, 'white'],
  ] as const) {
    kit.drum(style, [0, y, 0], radius, 1.4, 40, radius - 0.42)
  }
  for (let i = 0; i < 16; i++) {
    const a = TAU * i / 16
    kit.beam('ice', polar(a, 4.6, 89), polar(a, 3, 98), 0.15, 5)
  }
  kit.glow([0, 90, 0], 30, 0x37dfff, 0.95)
  kit.glow([0, 89.7, 5], 13, 0xf0ffff, 0.95)
}

function buildQuay(kit: MetroKit): void {
  // Low stepped waterline, recessed light band, projecting promenade.
  const section = (material: Finish, bottom: number, top: number, r: number, end = r) =>
    kit.drum(material, [0, (bottom + top) * 0.5, 0], r, top - bottom, 80, end)
  section('black', -7, 1, 48, 54)
  section('alloy', 1, 2.2, 55, 54.2)
  section('cyan', 2.2, 2.73, 53.7)
  section('black', 2.73, 6.5, 53.45)
  section('steel', 6.5, 8, 54.5, 55)
  section('deck', 8, 8.84, 55)
  section('black', 8.84, 9.3, 35.2)
  section('steel', 9.3, 10.3, 34.8, 32)
  section('deck', 10.3, 11, 31.8)
  section('hull', 11, 14.2, 21.5, 19.6)
  section('alloy', 14.2, 15.3, 19.8, 19.4)
  section('window', 15.3, 20.4, 18.5, 16.7)
  section('gold', 20.4, 20.94, 17.1)
  section('hull', 20.94, 22.8, 16.7, 14.3)
  section('steel', 22.8, 23.35, 14.4)
  kit.ring('gold', [0, 6.3, 0], 54.1, 0.34, undefined, 88)
  kit.ring('alloy', [0, 9, 0], 53.4, 0.29, undefined, 88)
  kit.ring('amber', [0, 9, 0], 51.6, 0.18, undefined, 88)
  kit.ring('gold', [0, 10.3, 0], 31.9, 0.29, undefined, 72)
  kit.ring('gold', [0, 14.1, 0], 19.64, 0.31, undefined, 64)

  for (let i = 0; i < 48; i++) {
    const a = ROAD + TAU * i / 48
    const turn: XYZ = [0, a, 0]
    kit.box('steel', polar(a, 54, 4.3), [3.2, 4.55, 1.3], turn)
    kit.box('black', polar(a, 54.74, 4.35), [2.2, 3.45, 0.4], turn)
    kit.box('ice', polar(a, 55, 4.35), [0.37, 2.75, 0.24], turn)
    if (i < 2 || i > 46) continue
    kit.box('alloy', polar(a, 52.65, 9.75), [0.56, 1.85, 0.8], turn)
    kit.box('white', polar(a, 52.65, 10.8), [0.66, 0.4, 0.89], turn)
    if (i % 2 === 0) {
      kit.glow(polar(a, 52.65, 11), 7, 0xffd58c, 0.52)
      kit.glow(polar(a, 55.5, 2), 7, 0x27dfff, 0.41)
    }
  }
  for (let i = 0; i < 32; i++) {
    const a = ROAD + TAU * i / 32
    kit.beam('alloy', polar(a, 20, 14.3), polar(a, 16.7, 21.2), 0.37, 6)
    kit.beam('gold', polar(a, 20.4, 14.3), polar(a, 17.1, 21.2), 0.14, 4)
    if (i < 2 || i > 30) continue
    kit.box('alloy', polar(a, 25, 11.18), [0.67, 0.36, 9.6], [0, a, 0])
    kit.box('gold', polar(a, 29.8, 11.2), [0.75, 0.42, 1.4], [0, a, 0])
  }

  // A recessed arrival hall aligns with the incoming bridge.
  for (let i = 0; i < 16; i++) {
    kit.box('alloy', polar(ROAD, 37.2 - i, 9.05 + i * 0.32), [13, 0.52, 1.08], [0, ROAD, 0])
  }
  kit.box('glass', polar(ROAD, 19, 15.7), [13.5, 6.4, 4.8], [0, ROAD, 0])
  kit.box('steel', polar(ROAD, 21.7, 19), [15.2, 1.15, 9.8], [0, ROAD, 0])
  kit.box('gold', polar(ROAD, 26.68, 19), [15.2, 0.57, 0.21], [0, ROAD, 0])
  for (const sign of [-1, 1]) {
    kit.beam('gold', polar(ROAD, 37.6, 9.54, sign * 6.4), polar(ROAD, 21.6, 14.66, sign * 6.4), 0.24)
    kit.beam('alloy', polar(ROAD, 24, 11.1, sign * 7), polar(ROAD, 22, 18.9, sign * 6), 0.73)
    kit.beam('white', polar(ROAD, 21.7, 13, sign * 3.2), polar(ROAD, 21.7, 18.6, sign * 3.2), 0.24)
    kit.glow(polar(ROAD, 22.6, 16.7, sign * 3.2), 7.2, 0xffc165, 0.65)
  }
}

function buildAnnex(kit: MetroKit, a: number, height: number, r: number): void {
  const turn: XYZ = [0, a, 0]
  const block = (style: Finish, y: number, width: number, h: number, depth: number, x = 0, z = 0) =>
    kit.box(style, polar(a, r + z, y, x), [width, h, depth], turn)
  const top = 11 + height
  block('black', 10, 10.8, 2.2, 12.4)
  block('steel', 11.1, 11, 0.8, 12.8)
  block('window', 11 + height * 0.5, 8.9, height, 10.6)
  for (const s of [-1, 1]) {
    block('alloy', 11 + height * 0.5, 1.2, height + 0.7, 11.3, s * 4.51)
    block('gold', 11 + height * 0.5, 0.39, height - 1.1, 0.23, s * 4.56, 5.76)
    block('steel', 11 + height * 0.5, 0.72, height + 0.9, 5, s * 5.36, -2.45)
  }
  for (let y = 14; y < top - 0.55; y += 3.35) {
    block('steel', y, 9.6, 0.43, 11.4)
    block('ice', y, 4.65, 0.17, 0.18, 0, 5.77)
  }
  block('alloy', top, 10.3, 1.23, 11.45)
  block('gold', top + 0.75, 8.6, 0.31, 9.7)
  block('glass', top + 1.4, 8, 1.04, 9)
  block('steel', top + 2.2, 6, 1.22, 7.5, 0, -0.66)
  if (height > 17) {
    kit.drum('alloy', polar(a, r, top + 3), 2.5, 1.7, 10, 1.7)
    kit.beam('alloy', polar(a, r, top + 3), polar(a, r, top + 9), 0.27, 5)
    kit.beam('white', polar(a, r, top + 8.6), polar(a, r, top + 9.5), 0.3, 5)
    kit.glow(polar(a, r, top + 9.5), 5.8, 0xffb648, 0.74)
  } else {
    for (const s of [-1, 1]) {
      const center = polar(a, r - 0.45, top + 3, s * 1.57)
      kit.drum('black', center, 1.26, 1.22, 10)
      kit.drum('steel', [center[0], top + 3.62, center[2]], 0.85, 0.22, 10)
    }
  }
  kit.glow(polar(a, r + 6, top + 0.55), 7.7, 0xffd363, 0.39)
}

export function buildDriver(kit: MetroKit): void {
  buildQuay(kit)
  for (const sign of [-1, 1]) {
    for (const [angle, height, radius] of [
      [0.47, 7, 41], [0.88, 12, 43], [1.32, 21, 41.2], [1.78, 27, 39],
      [2.24, 16, 43], [2.65, 18, 41.6],
    ]) {
      buildAnnex(kit, ROAD + sign * angle, height, radius)
    }
    buildPier(kit, FACE + sign * 0.86, 97.5)
    buildPier(kit, FACE + sign * 2.29, 101)
  }
  buildResonator(kit)
  buildOrrery(kit)
  buildBeacon(kit)
}
