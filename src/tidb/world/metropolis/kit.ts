// SPDX-License-Identifier: Apache-2.0

import * as THREE from 'three'

export type XYZ = readonly [number, number, number]
export type Finish = 'hull' | 'steel' | 'alloy' | 'black' | 'deck' | 'glass' | 'window' | 'white' | 'cyan' | 'ice' | 'amber' | 'gold' | 'red' | THREE.Material
export interface MetroKit {
  root: THREE.Group
  mat(style: Finish): THREE.Material
  // All coordinates LOCAL to kit.root. Euler rotations XYZ radians.
  box(style: Finish, center: XYZ, size: XYZ, rotation?: XYZ): void
  // Vertical cylinder
  drum(style: Finish, center: XYZ, radius: number, height: number, sides?: number, topRadius?: number): void
  // Horizontal ring on XZ plane by default
  ring(style: Finish, center: XYZ, radius: number, tube: number, rotation?: XYZ, segments?: number): void
  // straight round strut, or polyline
  beam(style: Finish, start: XYZ, end: XYZ, radius: number, sides?: number): void
  pipe(style: Finish, points: readonly XYZ[], radius: number, closed?: boolean): void
  // Kit takes ownership and batches transformed triangle geometry (non-indexed OK); no vertex colors
  add(style: Finish, geometry: THREE.BufferGeometry, center?: XYZ, rotation?: XYZ, scale?: XYZ): void
  // Additive billboard, hex color sRGB, full diameter in world units
  glow(center: XYZ, diameter: number, color: number, opacity?: number): void
  // Animate dynamic meshes directly attached to root; absolute time in seconds
  animate(callback: (time: number) => void): void
}

/** One immutable mesh per surface and district, regardless of how many
 * individual mullions, handrails or cable segments make up the architecture. */
interface Piece { shape: THREE.BufferGeometry; transform: THREE.Matrix4 }
const origin: XYZ = [0, 0, 0]
const unit: XYZ = [1, 1, 1]

function bake(parts: Piece[]): THREE.BufferGeometry {
  let n = 0
  let count = 0
  for (const { shape } of parts) {
    n += shape.attributes.position.count
    count += shape.index?.count ?? shape.attributes.position.count
  }
  const p = new THREE.BufferAttribute(new Float32Array(n * 3), 3)
  const normal = new THREE.BufferAttribute(new Float32Array(n * 3), 3)
  const uv = new THREE.BufferAttribute(new Float32Array(n * 2), 2)
  const indices = n > 65535 ? new Uint32Array(count) : new Uint16Array(count)
  const v = new THREE.Vector3()
  const matrix = new THREE.Matrix3()
  let offset = 0
  let index = 0
  for (const { shape, transform } of parts) {
    const a = shape.attributes
    matrix.getNormalMatrix(transform)
    for (let i = 0; i < a.position.count; i++) {
      v.fromBufferAttribute(a.position, i).applyMatrix4(transform)
      p.setXYZ(offset + i, v.x, v.y, v.z)
      if (a.normal) {
        v.fromBufferAttribute(a.normal, i).applyNormalMatrix(matrix)
        normal.setXYZ(offset + i, v.x, v.y, v.z)
      }
      if (a.uv) uv.setXY(offset + i, a.uv.getX(i), a.uv.getY(i))
    }
    if (shape.index) {
      for (let i = 0; i < shape.index.count; i++) indices[index++] = offset + shape.index.getX(i)
    } else {
      for (let i = 0; i < a.position.count; i++) indices[index++] = offset + i
    }
    offset += a.position.count
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', p)
  geometry.setAttribute('normal', normal)
  geometry.setAttribute('uv', uv)
  geometry.setIndex(new THREE.BufferAttribute(indices, 1))
  return geometry
}

function windows(): THREE.DataTexture {
  const size = 128
  const data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const cell = (x >> 4) + (y >> 4) * 8
      const seed = Math.sin(17 * cell + 33) * 4671
      const light = seed - Math.floor(seed)
      const frame = x % 16 < 2 || y % 16 < 5
      const rgb = frame ? [23, 36, 48] : light > 0.80 ? [255, 209, 142] :
        light > 0.68 ? [159, 222, 253] : light > 0.45 ? [76, 99, 123] : [30, 50, 71]
      data.set([...rgb, 255], 4 * (y * size + x))
    }
  }
  const t = new THREE.DataTexture(data, size, size)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipMapLinearFilter
  t.generateMipmaps = true
  t.colorSpace = THREE.SRGBColorSpace
  t.needsUpdate = true
  return t
}

function palette() {
  const metal = (color: number, metalness: number, roughness: number) =>
    new THREE.MeshStandardMaterial({ color, metalness, roughness })
  const lamp = (color: number, power: number) =>
    new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power) })
  const grid = windows()
  return {
    hull: metal(0x354861, 0.59, 0.44),
    steel: metal(0x647788, 0.65, 0.36),
    alloy: metal(0x9fb1c2, 0.6, 0.34),
    black: metal(0x152438, 0.44, 0.48),
    deck: metal(0x374252, 0.26, 0.66),
    glass: metal(0x205373, 0.73, 0.17),
    window: new THREE.MeshStandardMaterial({
      color: 0x8496a5, map: grid, metalness: 0.35, roughness: 0.44,
      emissiveMap: grid, emissive: 0xffffff, emissiveIntensity: 1.25,
    }),
    cyan: lamp(0x32ceff, 1.88), ice: lamp(0x8becff, 2.27), white: lamp(0xffebc6, 2.82),
    amber: lamp(0xff9c45, 1.7), gold: lamp(0xffb54f, 2.36), red: lamp(0xff452a, 2.6),
  }
}

interface Halo { center: XYZ; diameter: number; color: number; opacity: number }
function halos(lights: Halo[]): THREE.Mesh {
  // Billboards share a single additive pass. Their depth follows the emitter
  // rather than the screen, so nearer towers occlude distant lights.
  const p: number[] = [], uv: number[] = [], sizes: number[] = [], colors: number[] = []
  const c = new THREE.Color()
  for (const h of lights) {
    c.setHex(h.color).multiplyScalar(h.opacity)
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
      p.push(...h.center)
      uv.push(x, y)
      sizes.push(h.diameter / 2)
      colors.push(c.r, c.g, c.b)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setAttribute('size', new THREE.Float32BufferAttribute(sizes, 1))
  g.setAttribute('tint', new THREE.Float32BufferAttribute(colors, 3))
  const m = new THREE.ShaderMaterial({
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    vertexShader: `
      attribute float size;
      attribute vec3 tint;
      varying vec2 v;
      varying vec3 hue;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.);
        mv.xy += uv * size;
        mv.z += min(1.4, size * .38);
        v = uv;
        hue = tint * exp(-mv.z * mv.z * .000001);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying vec2 v;
      varying vec3 hue;
      void main() {
        float r = length(v);
        float a = pow(max(0., 1.-r), 3.) + 1.2*exp(-r*19.);
        gl_FragColor = vec4(hue, a);
      }`,
  })
  return new THREE.Mesh(g, m)
}

export function createFabricator() {
  const surfaces = palette()
  const animations: Array<(time: number) => void> = []
  function district(name: string, at: XYZ, build: (k: MetroKit) => void): THREE.Group {
    const root = new THREE.Group()
    root.name = 'metropolis:' + name
    root.position.set(...at)
    const pieces = new Map<THREE.Material, Piece[]>()
    const sources = new Set<THREE.BufferGeometry>()
    const lights: Halo[] = []
    const block = new THREE.BoxGeometry()
    const rods = new Map<number, THREE.CylinderGeometry>()
    const up = new THREE.Vector3(0, 1, 0)
    const delta = new THREE.Vector3()
    const mat = (style: Finish) => typeof style === 'string' ? surfaces[style] : style
    function queue(style: Finish, shape: THREE.BufferGeometry, transform: THREE.Matrix4) {
      const surface = mat(style)
      sources.add(shape)
      let batch = pieces.get(surface)
      if (!batch) pieces.set(surface, batch = [])
      batch.push({ shape, transform })
    }
    function add(style: Finish, shape: THREE.BufferGeometry, center: XYZ = origin, rot: XYZ = origin, scale: XYZ = unit) {
      const matrix = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot))
      matrix.scale(new THREE.Vector3(...scale)).setPosition(...center)
      queue(style, shape, matrix)
    }
    function beam(style: Finish, a: XYZ, b: XYZ, radius: number, sides = 5) {
      delta.set(b[0] - a[0], b[1] - a[1], b[2] - a[2])
      const length = delta.length()
      if (length < 1e-6) return
      let rod = rods.get(sides)
      if (!rod) rods.set(sides, rod = new THREE.CylinderGeometry(1, 1, 1, sides, 1, true))
      const matrix = new THREE.Matrix4().compose(
        new THREE.Vector3(...a).addScaledVector(delta, 0.5),
        new THREE.Quaternion().setFromUnitVectors(up, delta.normalize()),
        new THREE.Vector3(radius, length, radius),
      )
      queue(style, rod, matrix)
    }
    const kit: MetroKit = {
      root, mat, add, beam,
      box(style, center, size, rotation) { add(style, block, center, rotation, size) },
      drum(style, center, radius, height, sides = 24, top = radius) {
        add(style, new THREE.CylinderGeometry(top, radius, height, sides), center)
      },
      ring(style, center, radius, tube, rotation, segments = 48) {
        const geometry = new THREE.TorusGeometry(radius, tube, tube < 0.35 ? 4 : 6, segments)
        add(style, geometry.rotateX(Math.PI / 2), center, rotation)
      },
      pipe(style, points, radius, closed = false) {
        for (let i = 1; i < points.length; i++) beam(style, points[i - 1], points[i], radius)
        if (closed && points.length > 1) beam(style, points[points.length - 1], points[0], radius)
      },
      glow(center, diameter, color, opacity = 0.5) { lights.push({ center, diameter, color, opacity }) },
      animate(fn) { animations.push(fn) },
    }
    build(kit)
    for (const [surface, batch] of pieces) {
      root.add(new THREE.Mesh(bake(batch), surface))
    }
    if (lights.length) root.add(halos(lights))
    for (const shape of sources) shape.dispose()
    pieces.clear()
    lights.length = 0
    sources.clear()
    return root
  }
  return {
    district,
    update(time: number) { for (const fn of animations) fn(time) },
    dispose(scene: THREE.Scene) {
      animations.length = 0
      const materials = new Set<THREE.Material>(Object.values(surfaces))
      const textures = new Set<THREE.Texture>()
      const geometries = new Set<THREE.BufferGeometry>()
      scene.traverse(obj => {
        if (!(obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.Points || obj instanceof THREE.Sprite)) return
        if (obj instanceof THREE.InstancedMesh) obj.dispose()
        geometries.add(obj.geometry)
        if (Array.isArray(obj.material)) obj.material.forEach(m => materials.add(m))
        else materials.add(obj.material)
      })
      for (const material of materials) {
        for (const field of Object.values(material)) if (field instanceof THREE.Texture) textures.add(field)
        if (material instanceof THREE.ShaderMaterial) {
          for (const { value } of Object.values(material.uniforms)) {
            if (value instanceof THREE.Texture && !value.isRenderTargetTexture) textures.add(value)
          }
        }
        material.dispose()
      }
      for (const geometry of geometries) geometry.dispose()
      for (const texture of textures) texture.dispose()
      scene.clear()
    },
  }
}
