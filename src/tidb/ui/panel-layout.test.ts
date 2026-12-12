// SPDX-License-Identifier: Apache-2.0

import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  PANEL_IDS,
  PANEL_STORAGE_KEY,
  clampRect,
  clearPanelLayout,
  loadPanelLayout,
  resizeRect,
  savePanelLayout,
} from './panel-layout'

const bounds = { x: 10, y: 20, width: 800, height: 600 }
const minimum = { width: 150, height: 100 }
const rect = { x: 200, y: 300, width: 250, height: 160 }

describe('City panel geometry', () => {
  it('moves the panel inside all four edges and restores its minimum size', () => {
    expect(clampRect({ ...rect, x: -100, y: 900 }, bounds, minimum))
      .toEqual({ ...rect, x: 10, y: 460 })
    expect(clampRect({ x: 900, y: -20, width: 2, height: 5 }, bounds, minimum))
      .toEqual({ x: 660, y: 20, ...minimum })
    expect(clampRect(rect, bounds, minimum)).toEqual(rect)
  })

  it('keeps the top left fixed during resize, limiting growth to the remaining space', () => {
    expect(resizeRect(rect, 2_000, 2_000, bounds, minimum))
      .toEqual({ ...rect, width: 610, height: 320 })
    expect(resizeRect(rect, -400, -400, bounds, minimum))
      .toEqual({ ...rect, ...minimum })
    expect(resizeRect(rect, 8.7, -5.8, bounds, minimum))
      .toEqual({ ...rect, width: 259, height: 154 })
  })

  it('gives visibility priority over the minimum on tiny or collapsed viewports', () => {
    const small = { x: 8, y: 3, width: 47, height: 42 }
    expect(clampRect(rect, small, minimum)).toEqual(small)
    expect(resizeRect(rect, 5, 5, small, minimum)).toEqual(small)
    expect(clampRect(rect, { ...small, width: 0 }, minimum)).toEqual({ ...small, width: 0 })
  })

  it('rounds fractional bounds inward and ignores nonfinite input', () => {
    const viewport = { x: 5.1, y: 7.3, width: 180.8, height: 110.9 }
    expect(clampRect(rect, viewport, minimum)).toEqual({ x: 6, y: 8, width: 179, height: 110 })
    expect(resizeRect(rect, NaN, Infinity, bounds, minimum)).toEqual(rect)
    expect(clampRect({ x: NaN, y: Infinity, width: -Infinity, height: NaN }, bounds, minimum))
      .toEqual({ x: 10, y: 20, ...minimum })
  })
})

function installStorage() {
  const values = new Map<string, string>()
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    },
  })
  return values
}

describe('City panel preferences', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('round-trips the six panel preferences under a single key and clears only that key', () => {
    const values = installStorage()
    values.set('ticity:lang', 'ja')
    expect(loadPanelLayout()).toEqual({})
    expect(PANEL_IDS).toEqual(['navigation', 'dashboard', 'controls', 'lab', 'trace', 'movement'])
    const layout = Object.fromEntries(PANEL_IDS.map((id, index) =>
      [id, { rect, minimized: index % 2 === 0 }]))
    savePanelLayout(layout)
    expect([...values.keys()]).toEqual(['ticity:lang', 'ticity:panel-layout:v1'])
    expect(loadPanelLayout()).toEqual(layout)
    clearPanelLayout()
    expect(loadPanelLayout()).toEqual({})
    expect([...values]).toEqual([['ticity:lang', 'ja']])
  })

  it('rebuilds only known geometry and booleans before writing or after reading', () => {
    const values = installStorage()
    const input = {
      controls: { minimized: false, sql: 'private', rect: { ...rect, label: 'private' } },
      lab: { minimized: true },
      trace: { rect },
      other: { rect, minimized: true },
      viewport: bounds,
    }
    const allowed = { controls: { minimized: false, rect }, lab: { minimized: true }, trace: { rect } }
    savePanelLayout(input)
    expect(JSON.parse(values.get(PANEL_STORAGE_KEY)!)).toEqual(allowed)
    values.set(PANEL_STORAGE_KEY, JSON.stringify(input))
    expect(loadPanelLayout()).toEqual(allowed)
  })

  it('ignores invalid fields without discarding independent valid preferences', () => {
    const values = installStorage()
    values.set(PANEL_STORAGE_KEY, JSON.stringify({
      controls: { minimized: 'true', rect },
      dashboard: { minimized: true, rect: { ...rect, height: -10 } },
      navigation: { rect: { ...rect, x: '100' } },
      trace: { rect: { ...rect, width: 0 } },
      movement: { rect: [1, 2, 3, 4] },
      lab: { rect: { y: 3, width: 4, height: 5 } },
    }))
    expect(loadPanelLayout()).toEqual({ controls: { rect }, dashboard: { minimized: true } })
    savePanelLayout({
      movement: { rect: { ...rect, width: Infinity } },
      trace: { minimized: false, rect: { ...rect, y: NaN } },
    })
    expect(JSON.parse(values.get(PANEL_STORAGE_KEY)!)).toEqual({ trace: { minimized: false } })
  })

  it('ignores malformed preferences, overflowed JSON numbers and inherited fields', () => {
    const values = installStorage()
    for (const input of [
      '{', 'null', '[]', '"x"', 'true', '{"__proto__":{"lab":{"minimized":true}}}',
      '{"trace":{"rect":{"x":1e999,"y":0,"width":120,"height":140}}}',
    ]) {
      values.set(PANEL_STORAGE_KEY, input)
      expect(loadPanelLayout()).toEqual({})
    }
    savePanelLayout(Object.create({ lab: { rect } }))
    expect(loadPanelLayout()).toEqual({})
  })

  it('leaves in-memory state usable when storage access, reads, writes or removal fail', () => {
    const denied = () => { throw new Error('Storage denied') }
    const layout = { controls: { rect, minimized: true } }
    for (const host of [
      { get localStorage() { return denied() } },
      { localStorage: { getItem: denied, setItem: denied, removeItem: denied } },
    ]) {
      vi.stubGlobal('window', host)
      expect(loadPanelLayout()).toEqual({})
      expect(() => savePanelLayout(layout)).not.toThrow()
      expect(() => clearPanelLayout()).not.toThrow()
      expect(layout).toEqual({ controls: { rect, minimized: true } })
    }
  })
})
