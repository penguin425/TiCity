// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest'

import { installTestDom } from '../../../test/dom'
import { CONTROL_LIMITS, createTiDBSimulation, DEFAULT_TIDB_CONTROLS, TIDB_SCENARIOS } from '../model'
import { mountCityUi, SCENARIOS } from './index'

describe('TiCity controls', () => {
  it('wires scenarios, controls, and playback through the simulation bridge', () => {
    const dom = installTestDom()
    const root = dom.mount('city') as unknown as HTMLElement
    const calls: string[] = []
    const controls = {
      qps: 500,
      writeRatio: 0.25,
      keyDistribution: 'uniform',
      transactionMode: 'pessimistic',
      commitProtocol: 'auto',
      readPolicy: 'leader',
      regionSplitThresholdMiB: 96,
      gcLifetimeSeconds: 120,
      networkLatencyMs: 10,
      tiflashLagSeconds: 2,
      playbackSpeed: 1,
      paused: false,
    } as const
    const simulation = {
      state: { controls, playback: 'slow' as const },
      submitSql: () => ({
        analysis: {
          status: 'invalid' as const,
          kind: 'unknown' as const,
          statementKind: 'unknown' as const,
          table: null,
          accessPath: 'none' as const,
          aggregateShape: null,
  predicateShape: 'none' as const,
          readOnly: true,
          plan: [],
          warnings: [],
          explanation: '',
        },
        receipt: null,
      }),
      runScenario(id: string) {
        calls.push(`scenario:${id}`)
        return { id, events: [] }
      },
      setControl(key: string, value: unknown) {
        calls.push(`control:${key}:${String(value)}`)
      },
      setPlayback(mode: string) {
        calls.push(`playback:${mode}`)
      },
    }

    mountCityUi(root, { simulation })
    root.querySelector<HTMLButtonElement>('[data-scenario="point-read"]')!.click()
    const qps = root.querySelector<HTMLInputElement>('[data-control="qps"]')!
    qps.value = '900'
    qps.dispatchEvent(new Event('input'))
    const playback = root.querySelector<HTMLSelectElement>('[data-control="playback"]')!
    playback.value = 'step'
    playback.dispatchEvent(new Event('change'))

    expect(calls).toContain('scenario:point-read')
    expect(calls).toContain('control:qps:900')
    expect(calls).toContain('playback:step')
    expect(root.querySelectorAll('[data-scenario]')).toHaveLength(9)
    root.querySelector<HTMLButtonElement>('[data-scenario="lock-deadlock"]')!.click()
    expect(calls).toContain('scenario:lock-deadlock')
  })

  it('reflects model resets, scenario presets, playback, and external controls in place', () => {
    const dom = installTestDom()
    const root = dom.mount('city') as unknown as HTMLElement
    const simulation = createTiDBSimulation({ seed: 425 })
    simulation.runScenario('point-read')
    const ui = mountCityUi(root, { locale: 'en', simulation })
    const input = (key: string) => root.querySelector<HTMLInputElement>(`[data-control="${key}"]`)!
    const scenario = (id: string) => root.querySelector<HTMLButtonElement>(`[data-scenario="${id}"]`)!
    const qps = input('qps')
    expect(SCENARIOS).toEqual(TIDB_SCENARIOS.map(({ id }) => id))
    expect(scenario('point-read').getAttribute('aria-pressed')).toBe('true')
    for (const key of Object.keys(CONTROL_LIMITS) as (keyof typeof CONTROL_LIMITS)[]) {
      const range = input(key)
      const [min, max] = CONTROL_LIMITS[key]
      expect(range.getAttribute('min')).toBe(String(min))
      expect(range.getAttribute('max')).toBe(String(max))
      expect(Number(range.value)).toBe(DEFAULT_TIDB_CONTROLS[key])
      const steps = (Number(range.value) - min) / Number(range.step)
      expect(steps).toBeCloseTo(Math.round(steps))
    }
    qps.value = '2000'
    qps.dispatchEvent(new Event('input'))
    input('paused').click()
    expect(simulation.state.controls.paused).toBe(true)
    scenario('optimistic-conflict').click()
    expect(input('qps')).toBe(qps)
    expect(qps.value).toBe('24')
    expect(qps.parentElement!.querySelector('output')!.textContent).toBe('24')
    expect(input('paused').getAttribute('aria-pressed')).toBe('false')
    expect(input('transactionMode').value).toBe('optimistic')
    expect(input('commitProtocol').value).toBe('2pc')
    expect(scenario('point-read').getAttribute('aria-pressed')).toBe('false')
    expect(scenario('optimistic-conflict').getAttribute('aria-pressed')).toBe('true')
    input('playback').value = 'live'
    input('playback').dispatchEvent(new Event('change'))
    expect(input('playbackSpeed').value).toBe('4')
    expect(input('playbackSpeed').getAttribute('aria-valuetext')).toBe('4×')
    simulation.setPlayback('step')
    simulation.setControl('networkLatencyMs', 22.5)
    ui.syncControls()
    expect(input('networkLatencyMs').value).toBe('22.5')
    expect(input('networkLatencyMs').step).toBe('any')
    expect(input('paused').getAttribute('aria-pressed')).toBe('true')
    expect(input('playback').value).toBe('step')
    simulation.reset()
    ui.syncControls()
    expect(input('networkLatencyMs').value).toBe('12')
    expect(input('networkLatencyMs').step).toBe('1')
    expect(input('paused').getAttribute('aria-pressed')).toBe('false')
    expect(input('playback').value).toBe('slow')
    expect(scenario('optimistic-conflict').getAttribute('aria-pressed')).toBe('false')
  })

  it('provides Machine, Diagnose, and source navigation', () => {
    const dom = installTestDom()
    const root = dom.mount('city') as unknown as HTMLElement
    mountCityUi(root, {})

    expect(root.querySelector('[data-nav="machine"]')?.getAttribute('href')).toBe('machine/')
    expect(root.querySelector('[data-nav="diagnose"]')?.getAttribute('href')).toBe('diagnose/')
    expect(root.querySelector('[data-nav="github"]')?.getAttribute('href')).toContain('github.com')
  })

  it('localizes choice labels while preserving model values as option values', () => {
    const dom = installTestDom()
    const root = dom.mount('city') as unknown as HTMLElement

    mountCityUi(root, { locale: 'ja', showControls: true })

    const distribution = root.querySelector<HTMLSelectElement>(
      '[data-control="keyDistribution"]',
    )!
    expect(distribution.querySelector<HTMLOptionElement>('[value="uniform"]')?.textContent)
      .toBe('均一')
    expect(distribution.querySelector<HTMLOptionElement>('[value="sequential"]')?.textContent)
      .toBe('連続')

    const protocol = root.querySelector<HTMLSelectElement>(
      '[data-control="commitProtocol"]',
    )!
    expect(protocol.querySelector<HTMLOptionElement>('[value="async_commit"]')?.textContent)
      .toBe('Async Commit')
    expect(protocol.value).toBe('auto')
  })
})
