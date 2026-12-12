// SPDX-License-Identifier: Apache-2.0

import { CONTROL_CHOICES, CONTROL_LIMITS, DEFAULT_TIDB_CONTROLS } from '../model/controls'
import { TIDB_SCENARIOS } from '../model/scenarios'
import type {
  PlaybackMode,
  ScenarioId,
  TiDBControls,
} from '../model/types'
import type { Locale } from './catalog'
import { element } from './dom'
import { createModelBadge } from './legal'

export const SCENARIOS: readonly ScenarioId[] = TIDB_SCENARIOS.map(({ id }) => id)

type ChoiceKey = keyof typeof CONTROL_CHOICES
const CHOICE_KEYS = Object.keys(CONTROL_CHOICES) as ChoiceKey[]

interface ControlCopy {
  title: string
  scenarios: string
  controls: string
  qps: string
  writeRatio: string
  keyDistribution: string
  transactionMode: string
  commitProtocol: string
  readPolicy: string
  regionSplitThresholdMiB: string
  gcLifetimeSeconds: string
  networkLatencyMs: string
  tiflashLagSeconds: string
  playbackSpeed: string
  paused: string
  playback: string
  choices: {
    [K in ChoiceKey]: Readonly<Record<TiDBControls[K], string>>
  } & { playback: Readonly<Record<PlaybackMode, string>> }
  running: string
  scenarioNames: Readonly<Record<ScenarioId, string>>
}

export const CONTROL_COPY: Record<Locale, ControlCopy> = {
  ja: {
    title: 'シミュレーション操作',
    scenarios: 'ガイドシナリオ',
    controls: '負荷と分散設定',
    qps: 'QPS',
    writeRatio: '書き込み比率',
    keyDistribution: 'キー分布',
    transactionMode: 'トランザクションモード',
    commitProtocol: 'コミットプロトコル',
    readPolicy: '読み取りポリシー',
    regionSplitThresholdMiB: 'Region分割閾値',
    gcLifetimeSeconds: 'GC保持期間',
    networkLatencyMs: 'ネットワーク遅延',
    tiflashLagSeconds: 'TiFlash遅延',
    playbackSpeed: '再生速度',
    paused: '一時停止',
    playback: '再生モード',
    running: '選択中',
    scenarioNames: {
      'point-read': 'Point read',
      'cross-region-transaction': 'Cross-Region transaction',
      'optimistic-conflict': 'Optimistic conflict',
      'lock-deadlock': 'Lock wait / deadlock',
      'commit-protocols': '1PC / Async / 2PC',
      'hotspot-split': 'Hotspot → split',
      'tikv-failover': 'TiKV failover',
      'gc-safe-point': 'GC safe point',
      'tiflash-mpp': 'TiFlash MPP',
    },
    choices: {
      keyDistribution: { uniform: '均一', sequential: '連続' },
      transactionMode: { pessimistic: '悲観的', optimistic: '楽観的' },
      commitProtocol: {
        auto: '自動',
        '1pc': '1PC',
        async_commit: 'Async Commit',
        '2pc': '2PC',
      },
      readPolicy: { leader: 'Leader', follower: 'Follower' },
      playback: { step: 'ステップ', slow: '低速再生', live: 'ライブ' },
    },
  },
  en: {
    title: 'Simulation controls',
    scenarios: 'Guided scenarios',
    controls: 'Workload and distribution',
    qps: 'QPS',
    writeRatio: 'Write ratio',
    keyDistribution: 'Key distribution',
    transactionMode: 'Transaction mode',
    commitProtocol: 'Commit protocol',
    readPolicy: 'Read policy',
    regionSplitThresholdMiB: 'Region split threshold',
    gcLifetimeSeconds: 'GC lifetime',
    networkLatencyMs: 'Network latency',
    tiflashLagSeconds: 'TiFlash lag',
    playbackSpeed: 'Playback speed',
    paused: 'Paused',
    playback: 'Playback mode',
    running: 'Selected',
    scenarioNames: {
      'point-read': 'Point read',
      'cross-region-transaction': 'Cross-Region transaction',
      'optimistic-conflict': 'Optimistic conflict',
      'lock-deadlock': 'Lock wait / deadlock',
      'commit-protocols': '1PC / Async / 2PC',
      'hotspot-split': 'Hotspot → split',
      'tikv-failover': 'TiKV failover',
      'gc-safe-point': 'GC safe point',
      'tiflash-mpp': 'TiFlash MPP',
    },
    choices: {
      keyDistribution: { uniform: 'Uniform', sequential: 'Sequential' },
      transactionMode: { pessimistic: 'Pessimistic', optimistic: 'Optimistic' },
      commitProtocol: {
        auto: 'Automatic',
        '1pc': '1PC',
        async_commit: 'Async Commit',
        '2pc': '2PC',
      },
      readPolicy: { leader: 'Leader', follower: 'Follower' },
      playback: { step: 'Step', slow: 'Slow', live: 'Live' },
    },
  },
}

export const DEFAULT_CITY_CONTROLS = DEFAULT_TIDB_CONTROLS

export interface CityControlState {
  readonly controls?: Partial<TiDBControls>
  readonly playback?: PlaybackMode
  readonly scenario?: ScenarioId | null
}

export interface CityControlBridge extends CityControlState {
  runScenario?: (id: ScenarioId) => unknown
  setControl?: (key: keyof TiDBControls, value: TiDBControls[keyof TiDBControls]) => void
  setPlayback?: (mode: PlaybackMode) => void
  onReceipt?: (receipt: unknown) => void
}

interface NumberSpec {
  key: keyof typeof CONTROL_LIMITS
  step: number
  format(value: number): string
}

const NUMBER_SPECS: readonly NumberSpec[] = [
  { key: 'qps', step: 1, format: String },
  { key: 'writeRatio', step: 0.01, format: (v) => `${Number((v * 100).toFixed(8))}%` },
  { key: 'regionSplitThresholdMiB', step: 1, format: (v) => `${v} MiB` },
  { key: 'gcLifetimeSeconds', step: 1, format: (v) => `${v} s` },
  { key: 'networkLatencyMs', step: 1, format: (v) => `${v} ms` },
  { key: 'tiflashLagSeconds', step: 0.1, format: (v) => `${v} s` },
  { key: 'playbackSpeed', step: 0.05, format: (v) => `${v}×` },
]

export function createControlPanel(
  locale: Locale,
  bridge: CityControlBridge = {},
): HTMLElement {
  return createControlPanelHandle(locale, bridge).root
}

export interface ControlPanelHandle {
  readonly root: HTMLElement
  sync(state: CityControlState): void
}

/** Update the existing controls in place, preserving keyboard focus and slider drags. */
export function createControlPanelHandle(locale: Locale, bridge: CityControlBridge): ControlPanelHandle {
  const copy = CONTROL_COPY[locale]
  const bindings: ((values: Readonly<TiDBControls>) => void)[] = []
  const scenarioStatus = element('p', { className: 'tidb-control-status', attrs: { 'aria-live': 'polite' } })
  const scenarioGrid = element('div', { className: 'tidb-scenario-grid' })

  function selectScenario(id: ScenarioId | null): void {
    if (panel.dataset.activeScenario === (id ?? '')) return
    panel.dataset.activeScenario = id ?? ''
    for (const candidate of scenarioGrid.querySelectorAll<HTMLElement>('[data-scenario]')) {
      candidate.setAttribute('aria-pressed', String(candidate.dataset.scenario === id))
    }
    scenarioStatus.textContent = id ? `${copy.running}: ${copy.scenarioNames[id]}` : ''
  }

  for (const id of SCENARIOS) {
    const button = element('button', {
      className: 'tidb-scenario',
      text: copy.scenarioNames[id],
      attrs: {
        type: 'button',
        'data-scenario': id,
        'aria-pressed': 'false',
      },
    })
    button.addEventListener('click', () => {
      selectScenario(id)
      const receipt = bridge.runScenario?.(id)
      if (receipt !== undefined) bridge.onReceipt?.(receipt)
    })
    scenarioGrid.append(button)
  }

  const controls = element('div', { className: 'tidb-control-grid' })
  for (const spec of NUMBER_SPECS) {
    const [min, max] = CONTROL_LIMITS[spec.key]
    const output = element('output')
    const input = element('input', {
      className: 'tidb-control-input',
      attrs: {
        type: 'range',
        min: String(min),
        max: String(max),
        'data-control': spec.key,
        'aria-label': copy[spec.key],
      },
    })
    const show = (value: number): void => {
      // The API also accepts off-grid fractions. Native range controls would
      // round these values silently if the ordinary keyboard step stayed set.
      const steps = (value - min) / spec.step
      const step = Math.abs(steps - Math.round(steps)) < 1e-9 ? String(spec.step) : 'any'
      if (input.step !== step) input.step = step
      if (input.value !== String(value)) input.value = String(value)
      const display = spec.format(value)
      if (output.textContent !== display) {
        output.textContent = display
        input.setAttribute('aria-valuetext', display)
      }
    }
    bindings.push((values) => show(values[spec.key]))
    input.addEventListener('input', () => {
      const next = Number(input.value)
      show(next)
      bridge.setControl?.(spec.key, next)
    })
    controls.append(
      element('label', { className: 'tidb-control' },
        element('span', { text: copy[spec.key] }),
        input,
        output,
      ),
    )
  }

  for (const key of CHOICE_KEYS) {
    const labels: Readonly<Record<string, string>> = copy.choices[key]
    const select = element('select', {
      className: 'tidb-control-select',
      attrs: { 'data-control': key, 'aria-label': copy[key] },
    })
    for (const choice of CONTROL_CHOICES[key]) {
      select.append(element('option', {
        text: labels[choice],
        attrs: { value: choice },
      }))
    }
    bindings.push((values) => { select.value = values[key] })
    select.addEventListener('change', () => {
      const next = select.value as TiDBControls[typeof key]
      bridge.setControl?.(key, next)
    })
    controls.append(
      element('label', { className: 'tidb-control' },
        element('span', { text: copy[key] }),
        select,
      ),
    )
  }

  const paused = element('button', {
    className: 'tidb-button tidb-control-toggle',
    text: copy.paused,
    attrs: {
      type: 'button',
      'data-control': 'paused',
    },
  })
  paused.addEventListener('click', () => {
    const next = paused.getAttribute('aria-pressed') !== 'true'
    paused.setAttribute('aria-pressed', String(next))
    bridge.setControl?.('paused', next)
  })
  controls.append(element('div', { className: 'tidb-control' }, paused))

  const playback = element('select', {
    className: 'tidb-control-select',
    attrs: { 'data-control': 'playback', 'aria-label': copy.playback },
  })
  for (const mode of ['step', 'slow', 'live'] as const) {
    playback.append(element('option', {
      text: copy.choices.playback[mode],
      attrs: { value: mode },
    }))
  }
  playback.addEventListener('change', () => {
    bridge.setPlayback?.(playback.value as PlaybackMode)
  })
  controls.append(
    element('label', { className: 'tidb-control' },
      element('span', { text: copy.playback }),
      playback,
    ),
  )

  const panel = element(
    'section',
    { className: 'tidb-card tidb-controls', attrs: { 'aria-labelledby': 'tidb-controls-title' } },
    element('div', { className: 'tidb-section-heading' },
      element('h2', { text: copy.title, attrs: { id: 'tidb-controls-title' } }),
      createModelBadge(locale),
    ),
    element('h3', { text: copy.scenarios }),
    scenarioGrid,
    scenarioStatus,
    element('h3', { text: copy.controls }),
    controls,
  )
  const sync = (state: CityControlState): void => {
    const values = { ...DEFAULT_CITY_CONTROLS, ...state.controls }
    for (const bind of bindings) bind(values)
    paused.setAttribute('aria-pressed', String(values.paused))
    playback.value = state.playback ?? 'slow'
    selectScenario(state.scenario ?? null)
  }
  sync(bridge)
  return { root: panel, sync }
}
