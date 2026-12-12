// SPDX-License-Identifier: Apache-2.0
// TiCity changes Copyright 2026 TiCity contributors.

import { afterEach, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { createTiDBSceneGraph } from '../world/city'
import { createCityPicker } from './picker'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('releases raycast hits on successful and interrupted picks, independently for each picker', () => {
  vi.stubGlobal('document', {
    createElement: () => ({ style: {}, setAttribute() {}, append() {}, remove() {} }),
  })
  const dom = {
    addEventListener() {},
    removeEventListener() {},
    appendChild() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }),
  } as unknown as HTMLElement
  const city = createTiDBSceneGraph()
  city.root.updateMatrixWorld()
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 2_000)
  const target = city.registry.get('tikv.0')!.anchor
  camera.position.copy(target).add(new THREE.Vector3(15, 120, 12))
  camera.lookAt(target)
  camera.updateMatrixWorld()
  const raycast = vi.spyOn(THREE.Raycaster.prototype, 'intersectObjects')
  const first = createCityPicker({ dom, city, camera, container: dom, locale: 'ja' })
  const second = createCityPicker({ dom, city, camera, container: dom, locale: 'ja' })
  try {
    expect(first.pick(50, 50)?.id).toBe('tikv.0')
    const hits = raycast.mock.calls[0][2]
    expect(hits).toHaveLength(0)
    vi.spyOn(city.registry, 'resolve').mockImplementationOnce(() => { throw new Error('interrupted') })
    expect(() => second.pick(50, 50)).toThrow('interrupted')
    expect(raycast.mock.calls[1][2]).not.toBe(hits)
    expect(raycast.mock.calls[1][2]).toHaveLength(0)
  } finally {
    first.dispose()
    second.dispose()
    city.dispose()
  }
})
