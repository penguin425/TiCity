// SPDX-License-Identifier: Apache-2.0

import { afterEach, describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'

import { createCityRendering } from './rendering'

afterEach(() => vi.restoreAllMocks())

function pipeline() {
  // Real Three.js targets/materials exercise the pipeline's ownership without
  // requiring a GPU. Only the actual draw and reflection bake are replaced.
  vi.spyOn(THREE.PMREMGenerator.prototype, 'fromEquirectangular')
    .mockImplementation(() => new THREE.WebGLRenderTarget(1, 1))
  vi.spyOn(THREE.PMREMGenerator.prototype, 'dispose').mockImplementation(() => {})
  const info = { autoReset: true, render: { frame: 0 }, reset: vi.fn() }
  let target: THREE.WebGLRenderTarget | null = null
  const renderer = {
    info,
    autoClear: true,
    clear: vi.fn(),
    toneMappingExposure: 1,
    shadowMap: { enabled: false, type: THREE.PCFShadowMap, autoUpdate: true, needsUpdate: false },
    capabilities: { maxSamples: 4 },
    getPixelRatio: () => 1,
    getRenderTarget: () => target,
    setRenderTarget: vi.fn((next: THREE.WebGLRenderTarget | null) => { target = next }),
    getSize: (target: THREE.Vector2) => target.set(1440, 900),
    setPixelRatio: vi.fn(),
    setSize: vi.fn(),
    render: vi.fn((_scene: THREE.Scene, _camera: THREE.Camera) => { info.render.frame += 1 }),
  }
  const composerDraw = vi.spyOn(EffectComposer.prototype, 'render')
    .mockImplementation(() => { info.render.frame += 17 })
  const campus = { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera() }
  const rendering = createCityRendering(renderer as unknown as THREE.WebGLRenderer, campus.scene, campus.camera)
  return { rendering, renderer, composerDraw, campus }
}

function panoramaPipeline() {
  const addPass = vi.spyOn(EffectComposer.prototype, 'addPass')
  const context = pipeline()
  // Exercise RenderPass and the real composer swaps. Only the GPU filters are stubbed.
  context.composerDraw.mockRestore()
  const [scene, ao, bloom, output] = addPass.mock.calls.map(([pass]) => pass)
  if (!(scene instanceof RenderPass && bloom instanceof UnrealBloomPass)) {
    throw new Error('Missing City scene or bloom pass')
  }
  const aoDraw = vi.spyOn(ao, 'render').mockImplementation(() => {})
  const bloomDraw = vi.spyOn(bloom, 'render').mockImplementation(() => {})
  const outputDraw = vi.spyOn(output, 'render').mockImplementation(() => {})
  const panorama = { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera() }
  return { ...context, panorama, scene, ao, bloom, aoDraw, bloomDraw, outputDraw }
}

describe('shared campus and panorama renderer', () => {
  it.each(['day', 'night'] as const)('restores the %s campus pipeline after consecutive panorama frames', theme => {
    const { rendering, renderer, campus, panorama, scene, ao, bloom, aoDraw, bloomDraw, outputDraw } = panoramaPipeline()
    try {
      rendering.resize(1440, 900, 1)
      rendering.setTheme(theme)
      const exposure = renderer.toneMappingExposure
      const { strength, radius, threshold } = bloom
      for (let i = 0; i < 2; i++) {
        bloomDraw.mockImplementationOnce(gl => {
          expect(gl.toneMappingExposure).toBeLessThan(exposure)
          expect(bloom.threshold).toBeLessThan(threshold)
        })
        rendering.render(panorama)
        expect(renderer.render).toHaveBeenLastCalledWith(panorama.scene, panorama.camera)
        expect(renderer.getRenderTarget()).toBeNull()
        expect(renderer.toneMappingExposure).toBe(exposure)
        expect(scene.scene).toBe(campus.scene)
        expect(scene.camera).toBe(campus.camera)
        expect(ao.enabled).toBe(true)
        expect(bloom).toMatchObject({ enabled: theme === 'night', strength, radius, threshold })
      }
      expect(aoDraw).not.toHaveBeenCalled()
      expect(bloomDraw).toHaveBeenCalledTimes(2)
      rendering.render()
      expect(renderer.render).toHaveBeenLastCalledWith(campus.scene, campus.camera)
      expect(aoDraw).toHaveBeenCalledTimes(1)
      expect(bloomDraw).toHaveBeenCalledTimes(theme === 'night' ? 3 : 2)
      // Skipping AO removes one swap. A leaked swap alternates MSAA between frames.
      const source = aoDraw.mock.calls[0][2]
      expect(source.samples).toBe(4)
      expect(outputDraw.mock.calls[0][2]).toBe(source)
      expect(outputDraw.mock.calls[1][2]).toBe(source)
      expect(outputDraw.mock.calls[2][2].samples).toBe(0)
      expect(rendering.renderedFrames).toBe(3)
    } finally {
      rendering.dispose()
    }
  })

  it('keeps panorama postprocessing on compact screens and returns to direct campus rendering', () => {
    const { rendering, renderer, campus, panorama, aoDraw, bloomDraw, outputDraw } = panoramaPipeline()
    try {
      rendering.resize(390, 844, 1.25)
      renderer.shadowMap.needsUpdate = false
      rendering.render(panorama)
      expect(renderer.render).toHaveBeenCalledWith(panorama.scene, panorama.camera)
      expect(renderer.shadowMap.needsUpdate).toBe(false)
      rendering.invalidateShadows()
      rendering.render(panorama)
      expect(renderer.shadowMap.needsUpdate).toBe(true)
      rendering.render()
      expect(renderer.render).toHaveBeenLastCalledWith(campus.scene, campus.camera)
      expect(renderer.getRenderTarget()).toBeNull()
      expect(aoDraw).not.toHaveBeenCalled()
      expect(bloomDraw).toHaveBeenCalledTimes(2)
      expect(outputDraw).toHaveBeenCalledTimes(2)
      expect(rendering.renderedFrames).toBe(3)
    } finally {
      rendering.dispose()
    }
  })

  it('restores the camera, exposure and filters when panorama output is interrupted', () => {
    const { rendering, renderer, campus, panorama, scene, ao, bloom, outputDraw } = panoramaPipeline()
    try {
      renderer.toneMappingExposure = 1.23
      const { strength, radius, threshold } = bloom
      outputDraw.mockImplementationOnce(() => { throw new Error('output interrupted') })
      expect(() => rendering.render(panorama)).toThrow('output interrupted')
      expect(rendering.renderedFrames).toBe(0)
      expect(renderer.toneMappingExposure).toBe(1.23)
      expect(scene.scene).toBe(campus.scene)
      expect(scene.camera).toBe(campus.camera)
      expect(ao.enabled).toBe(true)
      expect(bloom).toMatchObject({ enabled: false, strength, radius, threshold })
      rendering.render()
      expect(renderer.render).toHaveBeenLastCalledWith(campus.scene, campus.camera)
      expect(rendering.renderedFrames).toBe(1)
    } finally {
      rendering.dispose()
    }
  })

  it('restores the caller’s target and clear mode if the panorama scene draw throws', () => {
    const { rendering, renderer, campus, panorama } = panoramaPipeline()
    const target = new THREE.WebGLRenderTarget(8, 8)
    try {
      rendering.resize(390, 844, 1)
      renderer.setRenderTarget(target)
      renderer.render.mockImplementationOnce(() => {
        // Three's RenderPass has already rebound the framebuffer and disabled
        // autoClear. Its own cleanup runs only if the scene draw succeeds.
        expect(renderer.getRenderTarget()).not.toBe(target)
        expect(renderer.autoClear).toBe(false)
        throw new Error('scene interrupted')
      })
      expect(() => rendering.render(panorama)).toThrow('scene interrupted')
      expect(renderer.getRenderTarget()).toBe(target)
      expect(renderer.autoClear).toBe(true)
      expect(rendering.renderedFrames).toBe(0)
      renderer.setRenderTarget(null)
      rendering.render()
      expect(renderer.render).toHaveBeenLastCalledWith(campus.scene, campus.camera)
      expect(rendering.renderedFrames).toBe(1)
    } finally {
      target.dispose()
      rendering.dispose()
    }
  })
})

describe('completed logical City render frames', () => {
  it('retains full scene MSAA without duplicating it on the composite across frames', () => {
    const addPass = vi.spyOn(EffectComposer.prototype, 'addPass')
    const { rendering, renderer, composerDraw } = pipeline()
    try {
      // Keep the real swap chain, replacing only the individual GPU passes.
      composerDraw.mockRestore()
      const draws = addPass.mock.calls.map(([pass]) =>
        vi.spyOn(pass, 'render').mockImplementation(() => {}))
      rendering.resize(1440, 900, 2)
      rendering.resize(1440, 900, 2)
      expect(renderer.setSize).toHaveBeenCalledTimes(1)
      expect(renderer.setPixelRatio).toHaveBeenCalledTimes(1)
      for (const theme of ['day', 'night', 'night', 'day'] as const) {
        rendering.setTheme(theme)
        rendering.render()
      }
      const [scene, ao, bloom, output] = draws
      expect(scene).toHaveBeenCalledTimes(4)
      expect(bloom).toHaveBeenCalledTimes(2)
      for (const [, composite, source] of scene.mock.calls) {
        expect(source.samples).toBe(4)
        expect(source.depthTexture).toBeTruthy()
        expect([source.width, source.height]).toEqual([2880, 1800])
        expect(composite.samples).toBe(0)
      }
      for (const [, composite, source] of ao.mock.calls) {
        expect(source.samples).toBe(4)
        expect(composite.samples).toBe(0)
      }
      for (const [, , input] of output.mock.calls) expect(input.samples).toBe(0)
    } finally {
      rendering.dispose()
    }
  })

  it('counts a completed composer frame once even when it submits many WebGL passes', () => {
    const { rendering, renderer, composerDraw } = pipeline()
    try {
      expect(rendering.renderedFrames).toBe(0)
      composerDraw.mockImplementation(() => {
        expect(rendering.renderedFrames).toBe(0)
        renderer.info.render.frame += 17
      })
      rendering.render()
      expect(renderer.info.render.frame).toBe(17)
      expect(rendering.renderedFrames).toBe(1)
      composerDraw.mockImplementation(() => { renderer.info.render.frame += 17 })
      rendering.render()
      expect(renderer.info.render.frame).toBe(34)
      expect(rendering.renderedFrames).toBe(2)
      expect(Reflect.set(rendering, 'renderedFrames', 999)).toBe(false)
      expect(rendering.renderedFrames).toBe(2)
    } finally {
      rendering.dispose()
    }
  })

  it('uses the same counter for compact direct renders and desktop postprocessing', () => {
    const { rendering, renderer, composerDraw } = pipeline()
    try {
      rendering.resize(390, 844, 1.25)
      rendering.setTheme('night')
      rendering.invalidateShadows()
      expect(rendering.renderedFrames).toBe(0)
      rendering.render()
      expect(renderer.render).toHaveBeenCalledTimes(1)
      expect(composerDraw).not.toHaveBeenCalled()
      expect(rendering.renderedFrames).toBe(1)
      rendering.resize(1440, 900, 2)
      expect(rendering.renderedFrames).toBe(1)
      rendering.render()
      expect(composerDraw).toHaveBeenCalledTimes(1)
      expect(renderer.info.render.frame).toBe(18)
      expect(rendering.renderedFrames).toBe(2)
    } finally {
      rendering.dispose()
    }
  })

  it('does not count partial failed renders or calls after disposal', () => {
    const { rendering, renderer, composerDraw } = pipeline()
    composerDraw.mockImplementationOnce(() => {
      renderer.info.render.frame += 3
      throw new Error('draw interrupted')
    })
    expect(() => rendering.render()).toThrow('draw interrupted')
    expect(renderer.info.render.frame).toBe(3)
    expect(rendering.renderedFrames).toBe(0)
    rendering.render()
    expect(rendering.renderedFrames).toBe(1)
    rendering.dispose()
    rendering.dispose()
    rendering.render()
    expect(rendering.renderedFrames).toBe(1)
    expect(composerDraw).toHaveBeenCalledTimes(2)
  })
})
