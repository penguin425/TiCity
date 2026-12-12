// SPDX-License-Identifier: Apache-2.0
// TiCity changes Copyright 2026 TiCity contributors.

import type { TiDBControls } from './types'

export const DEFAULT_TIDB_CONTROLS: Readonly<TiDBControls> = Object.freeze({
  qps: 24,
  writeRatio: 0.3,
  keyDistribution: 'uniform',
  transactionMode: 'pessimistic',
  commitProtocol: 'auto',
  readPolicy: 'leader',
  regionSplitThresholdMiB: 96,
  gcLifetimeSeconds: 600,
  networkLatencyMs: 12,
  tiflashLagSeconds: 1.5,
  playbackSpeed: 1,
  paused: false,
})

type ControlKeys<T> = {
  [K in keyof TiDBControls]: TiDBControls[K] extends T ? K : never
}[keyof TiDBControls]

export const CONTROL_LIMITS = {
  qps: [0, 5_000],
  writeRatio: [0, 1],
  regionSplitThresholdMiB: [8, 512],
  gcLifetimeSeconds: [600, 31_536_000],
  networkLatencyMs: [0, 5_000],
  tiflashLagSeconds: [0, 3_600],
  playbackSpeed: [0.1, 20],
} as const satisfies Record<ControlKeys<number>, readonly [number, number]>

export const CONTROL_CHOICES = {
  keyDistribution: ['uniform', 'sequential'],
  transactionMode: ['pessimistic', 'optimistic'],
  commitProtocol: ['auto', '1pc', 'async_commit', '2pc'],
  readPolicy: ['leader', 'follower'],
} as const satisfies { [K in ControlKeys<string>]: readonly TiDBControls[K][] }

// window.TICITY is also callable from untyped JavaScript.
export function normalizeControl<K extends keyof TiDBControls>(
  key: K,
  value: TiDBControls[K],
): TiDBControls[K] {
  if (Object.hasOwn(CONTROL_LIMITS, key)) {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new RangeError(`${key} must be finite.`)
    }
    const [low, high] = CONTROL_LIMITS[key as ControlKeys<number>]
    return Math.max(low, Math.min(high, value)) as TiDBControls[K]
  }
  if (key === 'paused' && typeof value === 'boolean') return value
  if (Object.hasOwn(CONTROL_CHOICES, key) && typeof value === 'string') {
    const allowed: readonly string[] = CONTROL_CHOICES[key as ControlKeys<string>]
    if (allowed.includes(value)) return value
  }
  throw new RangeError(`Invalid control or value for ${key}.`)
}
