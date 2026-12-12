// SPDX-License-Identifier: Apache-2.0
// TiCity changes Copyright 2026 TiCity contributors.

import { afterEach, describe, expect, it, vi } from 'vitest'
import { bindPanelGesture } from './panel-gesture'

afterEach(() => vi.unstubAllGlobals())

function emit(target: EventTarget, type: string, properties: Record<string, unknown> = {}): Event {
  const event = Object.assign(new Event(type, { bubbles: true, cancelable: true }), properties)
  target.dispatchEvent(event)
  return event
}

function setup(pointerType = 'mouse') {
  const frames = new Map<number, FrameRequestCallback>()
  let nextFrame = 0
  const view = Object.assign(new EventTarget(), {
    requestAnimationFrame(callback: FrameRequestCallback) {
      frames.set(nextFrame, callback)
      return nextFrame++
    },
    cancelAnimationFrame(id: number) {
      frames.delete(id)
    },
  })
  vi.stubGlobal('window', view)
  let captured: number | null = null
  const handle = Object.assign(new EventTarget(), {
    setPointerCapture(id: number) { captured = id },
    hasPointerCapture(id: number) { return id === captured },
    releasePointerCapture(id: number) {
      captured = null
      emit(handle, 'lostpointercapture', { pointerId: id })
    },
  })
  const calls: Array<string | number[]> = []
  const dispose = bindPanelGesture(handle as unknown as HTMLButtonElement, {
    start: () => calls.push('start'),
    change: (dx, dy) => calls.push([dx, dy]),
    end: cancelled => calls.push(cancelled ? 'cancel' : 'end'),
  })
  const pointer = (type: string, clientX = 70, clientY = 60, overrides = {}) =>
    emit(handle, type, { pointerType, pointerId: 3, button: 0, isPrimary: true, clientX, clientY, ...overrides })
  const render = () => {
    const pending = [...frames.values()]
    frames.clear()
    for (const callback of pending) callback(0)
  }
  return { calls, handle, pointer, frames, render, dispose, view }
}

describe('City panel gestures', () => {
  it.each(['mouse', 'touch', 'pen'])('coalesces %s deltas from the origin and flushes the final position', type => {
    const { handle, pointer, calls, render, frames, dispose } = setup(type)
    pointer('pointerdown')
    expect(handle.hasPointerCapture(3)).toBe(true)
    pointer('pointermove', 85, 62)
    pointer('pointermove', 90, 54)
    expect(calls).toEqual(['start'])
    expect(frames.size).toBe(1)
    render()
    expect(calls).toEqual(['start', [20, -6]])
    pointer('pointermove', 94, 52)
    pointer('pointerup', 104, 40)
    expect(handle.hasPointerCapture(3)).toBe(false)
    expect(frames.size).toBe(0)
    expect(calls).toEqual(['start', [20, -6], [34, -20], 'end'])
    dispose()
  })

  it('preserves taps and keyboard clicks, suppresses drag clicks and skips duplicate changes', () => {
    const { handle, pointer, calls, render, dispose } = setup()
    const click = vi.fn()
    handle.addEventListener('click', click)
    pointer('pointerdown')
    pointer('pointerup')
    emit(handle, 'click', { detail: 1 })
    expect(click).toHaveBeenCalledOnce()
    expect(calls).toEqual(['start', 'end'])
    pointer('pointerdown')
    pointer('pointermove', 100, 60)
    render()
    pointer('pointerup', 100, 60)
    expect(calls.slice(2)).toEqual(['start', [30, 0], 'end'])
    expect(emit(handle, 'click', { detail: 1 }).defaultPrevented).toBe(true)
    expect(click).toHaveBeenCalledOnce()
    pointer('pointerdown')
    pointer('pointerup', 110, 60)
    emit(handle, 'click', { detail: 0 })
    expect(click).toHaveBeenCalledTimes(2)
    dispose()
  })

  it.each(['pointercancel', 'lostpointercapture', 'blur', 'Escape', 'dispose'])(
    'cancels once on %s and discards pending changes', reason => {
      const { handle, pointer, calls, view, frames, render, dispose } = setup()
      pointer('pointerdown')
      pointer('pointermove', 30, 20)
      render()
      pointer('pointermove', 10, 50)
      if (reason === 'blur') emit(view, 'blur')
      else if (reason === 'Escape') expect(emit(view, 'keydown', { key: reason }).defaultPrevented).toBe(true)
      else if (reason === 'dispose') dispose()
      else pointer(reason)
      expect(frames.size).toBe(0)
      expect(handle.hasPointerCapture(3)).toBe(false)
      pointer('pointerup')
      dispose()
      pointer('pointerdown')
      emit(handle, 'keydown', { key: 'ArrowRight' })
      expect(emit(view, 'keydown', { key: 'ArrowRight' }).defaultPrevented).toBe(false)
      expect(emit(handle, 'click', { detail: 1 }).defaultPrevented).toBe(false)
      expect(calls).toEqual(['start', [-40, -40], 'cancel'])
    },
  )

  it('ignores secondary or unrelated pointers and intercepts shortcuts only during capture', () => {
    const { pointer, calls, view, dispose } = setup()
    pointer('pointerdown', 0, 0, { isPrimary: false })
    pointer('pointerdown', 0, 0, { button: 2 })
    pointer('pointerdown')
    const shortcut = vi.fn()
    view.addEventListener('keydown', shortcut)
    emit(view, 'keydown', { key: 'w' })
    expect(shortcut).not.toHaveBeenCalled()
    pointer('pointermove', 60, 50, { pointerId: 8 })
    pointer('pointercancel', 60, 50, { pointerId: 8 })
    pointer('pointerup', 60, 50, { pointerId: 8 })
    expect(calls).toEqual(['start'])
    pointer('pointerup', 60, 50)
    expect(calls).toEqual(['start', [-10, -10], 'end'])
    emit(view, 'keydown', { key: 'w' })
    expect(shortcut).toHaveBeenCalledOnce()
    dispose()
  })

  it('uses a new origin per arrow keystroke, Shift for fine control, and leaves other keys alone', () => {
    const { handle, calls, dispose } = setup()
    for (const key of ['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown']) {
      const event = emit(handle, 'keydown', { key, shiftKey: key === 'ArrowRight' || key === 'ArrowDown' })
      expect(event.defaultPrevented).toBe(true)
    }
    expect(emit(handle, 'keydown', { key: 'Enter' }).defaultPrevented).toBe(false)
    expect(emit(handle, 'keydown', { key: 'ArrowLeft', altKey: true }).defaultPrevented).toBe(false)
    expect(calls).toEqual([
      'start', [-10, 0], 'end', 'start', [0, -10], 'end',
      'start', [1, 0], 'end', 'start', [0, 1], 'end',
    ])
    dispose()
  })
})
