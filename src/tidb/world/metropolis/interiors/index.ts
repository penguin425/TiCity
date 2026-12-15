// SPDX-License-Identifier: Apache-2.0

import * as THREE from 'three'
import type { District } from '..'
import { createFabricator, type MetroKit, type XYZ } from '../kit'
import { buildProxyInterior, proxyPins } from './gateway'
import { buildSqlInterior, sqlPins } from './sql'
import { buildClockInterior, clockPins } from './clock'
import { buildRaftInterior, raftPins } from './raft'
import { buildColumnarInterior, columnarPins } from './columnar'

const sections = {
  tiproxy: { build: buildProxyInterior, pins: proxyPins, accent: 0x51dcff },
  tidb: { build: buildSqlInterior, pins: sqlPins, accent: 0x64e6ff },
  pd: { build: buildClockInterior, pins: clockPins, accent: 0xffcb73 },
  tikv: { build: buildRaftInterior, pins: raftPins, accent: 0xffb558 },
  tiflash: { build: buildColumnarInterior, pins: columnarPins, accent: 0xb09aff },
}

// A circuit board with cut corners, recessed ventilation slots and a glowing
// edge section. Local coordinates are common to all five machines.
function chassis(k: MetroKit, accent: number) {
  const strip = new THREE.MeshBasicMaterial({ color: new THREE.Color(accent).multiplyScalar(1.75) })
  const panel = new THREE.MeshStandardMaterial({ color: 0x20364d, metalness: .48, roughness: .48 })
  const outline = (w: number, d: number) => [
    [-w + 4, -d], [w - 4, -d], [w, -d + 4], [w, d - 4],
    [w - 4, d], [-w + 4, d], [-w, d - 4], [-w, -d + 4],
  ] as const
  for (const [w, d, y, h, mat] of [
    [36, 16, -4.7, 1.5, 'black'], [38, 18, -3.65, .33, strip],
    [39.6, 19.6, -3.28, 1.9, 'hull'], [40, 20, -1.35, .55, 'steel'],
    [39.65, 19.65, -.79, .72, panel],
  ] as const) {
    const shape = new THREE.Shape(outline(w, d).map(([x, z]) => new THREE.Vector2(x, z)))
    const bevel = Math.min(h / 8, .12)
    k.add(mat, new THREE.ExtrudeGeometry(shape, { depth: h, bevelSegments: 1, bevelSize: bevel, bevelThickness: bevel }), [0, y, 0], [-Math.PI / 2, 0, 0])
  }
  k.pipe(strip, outline(39.1, 19.1).map(([x, z]): XYZ => [x, .09, z]), .07, true)
  for (const side of [-1, 1]) {
    for (let i = -4; i <= 4; i++) {
      const x = i * 7.8
      k.box('black', [x, -2.29, side * 19.63], [7.46, 1.43, .3])
      for (let l = 0; l < 12; l++) {
        k.box('steel', [x + l * .57 - 3.1, -2.3, side * 19.83], [.22, 1.17, .27], [0, 0, .28])
      }
      k.box(i % 2 ? 'alloy' : strip, [x, -1.7, side * 19.99], [5.3, .105, .09])
      if (i % 2 === 0) k.glow([x, -1.5, side * 20], 8, accent, .25)
    }
    for (let i = -16; i <= 16; i++) {
      k.box(i % 4 ? 'steel' : 'ice', [i * 2, .04, side * 18.34], [.1, .07, i % 4 ? .39 : .74])
    }
    for (let i = -3; i <= 3; i++) {
      k.box('black', [side * 39.65, -2.32, i * 4.4], [.31, 1.6, 4.1])
      k.box(strip, [side * 39.86, -2.36, i * 4.4], [.12, .17, 3.5])
    }
    for (const corner of [-1, 1]) {
      k.drum('black', [side * 34, .07, corner * 17], .92, .14, 8)
      k.drum('alloy', [side * 34, .18, corner * 17], .59, .19, 6)
      k.drum('black', [side * 34, .31, corner * 17], .27, .09, 6)
    }
  }
}

// The fine grid is drawn in world space so it stays in perspective on orbit.
function floor(accent: number) {
  const material = new THREE.ShaderMaterial({
    uniforms: { accent: { value: new THREE.Color(accent) } },
    vertexShader: `
      varying vec2 pos;
      void main() {
        vec4 p = modelMatrix * vec4(position, 1.);
        pos = p.xz;
        gl_Position = projectionMatrix * viewMatrix * p;
      }`,
    fragmentShader: `
      uniform vec3 accent;
      varying vec2 pos;
      float grid(vec2 p) {
        vec2 line = abs(fract(p - .5) - .5) / max(fwidth(p), vec2(.0001));
        return 1.-min(min(line.x,line.y),1.);
      }
      void main() {
        float r = length(pos);
        float fade = 1.-smoothstep(33.,146.,r);
        float shadow = smoothstep(.8,1.34,length(pos/vec2(40.,20.)));
        float halo = exp(-abs(r-45.)*.09);
        float dial = 1.-smoothstep(.07,.24,min(abs(r-48.),abs(r-49.)));
        float ticks = step(.88,fract(atan(pos.y,pos.x)*36./3.141593)) * (1.-smoothstep(.38,.78,abs(r-51.)));
        float track = .014*grid(pos/3.)+.018*grid(pos/15.);
        vec3 dark = vec3(.006,.017,.038);
        vec3 c = dark + fade * (.028+track)*vec3(.3,.68,1.);
        c += accent * (.012*halo + .1*dial + .12*ticks + .018*fade);
        gl_FragColor=vec4(c*mix(.42,1.,shadow),1.);
      }`,
  })
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(1800, 1800), material)
  plane.rotation.x = -Math.PI / 2
  plane.position.y = -6.9
  return plane
}

/** This is an illustrative clock in stage units, independent of the trace.
 * Never drive the simulation or its playback cursor from the cutaway. */
export function createInterior(district: District, environment: THREE.Texture | null) {
  const { build, pins, accent } = sections[district]
  const scene = new THREE.Scene()
  const factory = createFabricator()
  try {
    scene.environment = environment
    scene.environmentIntensity = .44
    scene.background = new THREE.Color(.006, .017, .038)
    const key = new THREE.DirectionalLight(0xc6e5ff, 2.15)
    key.position.set(-38, 54, 23)
    const rim = new THREE.DirectionalLight(0x88acff, 2.5)
    rim.position.set(30, 30, -55)
    scene.add(key, rim, new THREE.HemisphereLight(0xe1ecff, 0x35486b, 1.09), floor(accent))
    scene.add(factory.district('cutaway-' + district, [0, 0, 0], k => {
      chassis(k, accent)
      build(k)
    }))
  } catch (error) {
    factory.dispose(scene)
    throw error
  }
  const points = pins.map(pin => new THREE.Vector3(...pin))
  const last = new THREE.Matrix4()
  const projection = new THREE.Matrix4()
  let phase = 0
  let changed = true
  return {
    scene, district, points, accent,
    get phase() { return phase },
    seek(step: number) {
      if (!Number.isInteger(step) || step < 0 || step >= pins.length) return
      phase = step + .55
      changed = true
    },
    update(camera: THREE.PerspectiveCamera, seconds: number) {
      if (seconds > 0) {
        phase = (phase + seconds / 3.6) % points.length
        changed = true
      }
      if (changed) factory.update(phase)
      if (!changed && last.equals(camera.matrixWorld) && projection.equals(camera.projectionMatrix)) return false
      last.copy(camera.matrixWorld)
      projection.copy(camera.projectionMatrix)
      changed = false
      return true
    },
    dispose() {
      scene.environment = null
      factory.dispose(scene)
    },
  }
}

export type Interior = ReturnType<typeof createInterior>
