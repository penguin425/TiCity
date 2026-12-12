// SPDX-License-Identifier: Apache-2.0

export const PANEL_IDS = ['navigation', 'dashboard', 'controls', 'lab', 'trace', 'movement'] as const
export const PANEL_STORAGE_KEY = 'ticity:panel-layout:v1'

export type PanelId = typeof PANEL_IDS[number]
export interface PanelSize { width: number; height: number }
export interface PanelRect extends PanelSize { x: number; y: number }
export type PanelLayout = Partial<Record<PanelId, { rect?: PanelRect; minimized?: boolean }>>

function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function fitAxis(
  position: number,
  size: number,
  origin: number,
  extent: number,
  minimum: number,
  delta?: number,
): [number, number] {
  // Round viewport edges inward, even with fractional browser zoom.
  const start = finite(origin) ? origin : 0
  const low = Math.ceil(start)
  const high = Math.max(low, Math.floor(start + (finite(extent) ? extent : 0)))
  const min = Math.min(high - low, Math.max(1, finite(minimum) ? Math.ceil(minimum) : 1))
  const requested = Math.round((finite(size) ? size : min) + (finite(delta) ? delta : 0))
  const length = Math.min(high - low, Math.max(min, requested))
  // Moving preserves the size. Resizing preserves the anchor wherever the
  // minimum still fits, then stops the dragged edge at the viewport boundary.
  const latest = high - (delta === undefined ? length : min)
  const anchor = Math.max(low, Math.min(latest, finite(position) ? Math.round(position) : low))
  return [anchor, Math.min(length, high - anchor)]
}

export function clampRect(rect: PanelRect, bounds: PanelRect, minimum: PanelSize): PanelRect {
  const [x, width] = fitAxis(rect.x, rect.width, bounds.x, bounds.width, minimum.width)
  const [y, height] = fitAxis(rect.y, rect.height, bounds.y, bounds.height, minimum.height)
  return { x, y, width, height }
}

export function resizeRect(
  rect: PanelRect,
  dx: number,
  dy: number,
  bounds: PanelRect,
  minimum: PanelSize,
): PanelRect {
  const [x, width] = fitAxis(rect.x, rect.width, bounds.x, bounds.width, minimum.width, dx)
  const [y, height] = fitAxis(rect.y, rect.height, bounds.y, bounds.height, minimum.height, dy)
  return { x, y, width, height }
}

function field(value: unknown, name: string): unknown {
  if (!value || typeof value !== 'object' || Array.isArray(value) || !Object.hasOwn(value, name)) {
    return undefined
  }
  return (value as Record<string, unknown>)[name]
}

function readRect(value: unknown): PanelRect | undefined {
  const x = field(value, 'x')
  const y = field(value, 'y')
  const width = field(value, 'width')
  const height = field(value, 'height')
  if (!finite(x) || !finite(y) || !finite(width) || !finite(height) || width <= 0 || height <= 0) {
    return undefined
  }
  return {
    x: Math.round(x),
    y: Math.round(y),
    width: Math.max(1, Math.round(width)),
    height: Math.max(1, Math.round(height)),
  }
}

// Rebuild the same narrow schema on both sides of storage. A caller can
// supply extra fields even on a typed object, including private UI content.
function readLayout(value: unknown): PanelLayout {
  const layout: PanelLayout = {}
  for (const id of PANEL_IDS) {
    const panel = field(value, id)
    const rect = readRect(field(panel, 'rect'))
    const minimized = field(panel, 'minimized')
    if (typeof minimized === 'boolean') {
      layout[id] = rect ? { rect, minimized } : { minimized }
    } else if (rect) {
      layout[id] = { rect }
    }
  }
  return layout
}

export function loadPanelLayout(): PanelLayout {
  try {
    const raw = window.localStorage.getItem(PANEL_STORAGE_KEY)
    return raw ? readLayout(JSON.parse(raw)) : {}
  } catch {
    return {}
  }
}

export function savePanelLayout(layout: PanelLayout): void {
  try {
    window.localStorage.setItem(PANEL_STORAGE_KEY, JSON.stringify(readLayout(layout)))
  } catch {
    // The current in-memory layout remains usable when persistence is blocked.
  }
}

export function clearPanelLayout(): void {
  try {
    window.localStorage.removeItem(PANEL_STORAGE_KEY)
  } catch {
    // The UI can still reset the panels for this session.
  }
}
