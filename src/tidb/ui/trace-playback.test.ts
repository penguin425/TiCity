/*
 * Copyright 2026 TiCity contributors.
 * Licensed under the Apache License, Version 2.0.
 */

import { describe, expect, it, vi } from 'vitest'

import { installTestDom } from '../../../test/dom'
import { applyAppearance, applyTheme } from '../page-shell'
import type { TraceFlowPlayback } from '../engine/trace-flows'
import type { TraceEvent, TraceReceipt } from '../model/types'
import { createTracePlaybackDock } from './trace-playback'

const ANALYSIS = {
  status: 'supported',
  kind: 'point_read',
  statementKind: 'point_read',
  table: 'accounts',
  accessPath: 'point_get',
  aggregateShape: null,
  predicateShape: 'none',
  readOnly: true,
  plan: [],
  warnings: [],
  explanation: 'model',
} as const

function traceEvent(
  id: string,
  domain: TraceEvent['domain'],
  status: TraceEvent['status'],
  source: string,
  target: string,
): TraceEvent {
  return {
    id,
    atMs: 12,
    durationMs: 12,
    domain,
    kind: id,
    label: `${id} label`,
    detail: `${id} detail`,
    status,
    source,
    target,
    metadata: {},
  }
}

function receipt(): TraceReceipt {
  const events = [
    traceEvent('submit', 'client', 'success', 'client', 'tiproxy-1'),
    traceEvent('route', 'sql', 'success', 'tiproxy-1', 'tidb-1'),
    traceEvent('timestamp', 'tso', 'warning', 'tidb-1', 'pd-1'),
    traceEvent('return', 'return', 'failed', 'tidb-1', 'client'),
  ]
  return {
    id: 'trace-dock-test',
    scenarioId: 'point-read',
    analysis: ANALYSIS,
    startTs: 1,
    commitTs: null,
    succeeded: false,
    committed: false,
    outcome: 'failed',
    protocol: null,
    events,
    durationMs: 48,
    replay: {
      modelVersion: 'test',
      readPolicy: 'leader',
      networkLatencyMs: 12,
      seed: 425,
      scenarioId: 'point-read',
      query: {
        kind: 'point_read',
        statementKind: 'point_read',
        table: 'accounts',
        accessPath: 'point_get',
        aggregateShape: null,
        predicateShape: 'none',
      },
      transactionMode: 'pessimistic',
      commitProtocol: null,
    },
    warnings: [],
  }
}

function playback(
  trace: TraceReceipt,
  overrides: Partial<TraceFlowPlayback> = {},
): TraceFlowPlayback {
  const currentIndex = overrides.currentIndex ?? 0
  return {
    phase: overrides.phase ?? 'paused',
    currentIndex,
    total: overrides.total ?? trace.events.length,
    event: overrides.event ??
      (currentIndex >= 0 ? trace.events[currentIndex] ?? null : null),
    eventProgress: overrides.eventProgress ?? 0.4,
    overallProgress: overrides.overallProgress ?? 0.35,
    elapsedMs: overrides.elapsedMs ?? 1_200,
    durationMs: overrides.durationMs ?? 4_000,
    motion: overrides.motion ?? 'full',
    atEnd: overrides.atEnd ?? false,
    looping: overrides.looping ?? true,
    iteration: overrides.iteration ?? 1,
    holdProgress: overrides.holdProgress ?? 0,
  }
}

function noActions() {
  return {
    onPrevious: () => {},
    onTogglePause: () => {},
    onNext: () => {},
    onReplay: () => {},
    onToggleLoop: () => {},
  }
}

describe('trace playback dock', () => {
  it('keeps client and trace-domain accents independent of palette and lighting selection', () => {
    installTestDom()
    const trace = receipt()
    const dock = createTracePlaybackDock('en', noActions())
    const expected = ['var(--domain-client)', 'var(--domain-sql)', 'var(--domain-tso)', 'var(--city-text)']

    for (const appearance of ['classic', 'tidb'] as const) {
      applyAppearance(appearance)
      for (const theme of ['day', 'night'] as const) {
        applyTheme(theme)
        for (let index = 0; index < trace.events.length; index += 1) {
          dock.update(playback(trace, { currentIndex: index }), trace)
          expect(Reflect.get(dock.root.style, '--trace-color')).toBe(expected[index])
        }
        const ticks = dock.root.querySelectorAll<HTMLElement>('[data-event-index]')
        expect([...ticks].map((tick) => Reflect.get(tick.style, '--trace-color'))).toEqual(expected)
      }
    }
    dock.dispose()
  })

  it('shows the current event, direction, progress, and colour-independent rail state', () => {
    const dom = installTestDom()
    const trace = receipt()
    const dock = createTracePlaybackDock('ja', noActions())

    dock.update(playback(trace, {
      currentIndex: 2,
      event: trace.events[2],
      eventProgress: 0.62,
      overallProgress: 0.55,
    }), trace)

    expect(dock.root.dataset.phase).toBe('paused')
    expect(dock.root.dataset.currentDomain).toBe('tso')
    expect(dock.root.dataset.currentStatus).toBe('warning')
    expect(dock.root.querySelector('[data-trace-label]')?.textContent).toBe('タイムスタンプを処理')
    expect(dock.root.querySelector('[data-trace-route]')?.textContent).toContain(
      'TiDB 1→PD / TSO',
    )
    expect(dock.root.querySelector('[data-trace-position]')?.textContent).toBe('3 / 4')
    expect(dock.root.dataset.eventCount).toBe('4')
    expect(dock.root.querySelector('[data-trace-domain]')?.textContent)
      .toBe('TSO / PDメタデータ制御')
    expect(dock.root.querySelector('[data-trace-status]')?.textContent).toBe('注意')
    expect(
      dock.root.querySelector('[data-trace-event-progress]')?.getAttribute('aria-valuenow'),
    ).toBe('62')

    const ticks = dock.root.querySelectorAll<HTMLElement>('[data-event-index]')
    expect(ticks).toHaveLength(4)
    expect([...ticks].map((tick) => tick.dataset.state)).toEqual([
      'complete',
      'complete',
      'current',
      'future',
    ])
    expect(ticks[2].getAttribute('aria-current')).toBe('step')
    expect(ticks[2].getAttribute('aria-label')).toContain('現在')
    expect(ticks[2].getAttribute('aria-label')).toContain('タイムスタンプを処理')
    expect(ticks[2].getAttribute('aria-label')).not.toContain('timestamp label')
    expect(ticks[3].querySelector('.tidb-trace-playback__tick-symbol')?.textContent).toBe('·')
  })

  it('leaves a stable dock untouched and updates progress on the same playback object', () => {
    installTestDom()
    const trace = receipt()
    const dock = createTracePlaybackDock('en', noActions())
    const frame = { ...playback(trace) }
    dock.update(frame, trace)
    const toggle = dock.root.querySelector<HTMLButtonElement>('[data-action="trace-toggle"]')!
    const progress = dock.root.querySelector('[data-trace-overall-progress]')!
    const setRoot = vi.spyOn(dock.root, 'setAttribute')
    const setToggle = vi.spyOn(toggle, 'setAttribute')
    const setProgress = vi.spyOn(progress, 'setAttribute')
    for (let i = 0; i < 5; i++) dock.update(frame, trace)
    expect(setProgress).not.toHaveBeenCalled()
    frame.overallProgress = 0.56
    frame.eventProgress = 0.78
    frame.elapsedMs = 2100
    dock.update(frame, trace)
    expect(progress.getAttribute('value')).toBe('0.56')
    expect(dock.root.querySelector('[data-trace-event-progress]')?.getAttribute('aria-valuenow')).toBe('78')
    expect(dock.root.dataset.elapsedMs).toBe('2100')
    expect(setRoot).not.toHaveBeenCalled()
    expect(setToggle).not.toHaveBeenCalled()
    frame.phase = 'playing'
    dock.update(frame, trace)
    expect(toggle.textContent).toBe('Pause')
    dock.dispose()
  })

  it('refreshes event labels and routes for reused receipt and event IDs', () => {
    installTestDom()
    const first = receipt()
    const next = {
      ...first,
      events: [{ ...first.events[0], kind: 'route', source: 'tiproxy-1', target: 'tidb-1' },
        ...first.events.slice(1)],
    }
    const dock = createTracePlaybackDock('en', noActions())
    dock.update(playback(first), first)
    dock.update(playback(next), next)
    expect(dock.root.querySelector('[data-trace-label]')?.textContent).toBe('TiProxy routed the session')
    expect(dock.root.querySelector('[data-trace-route]')?.textContent).toContain('TiProxy 1→TiDB 1')
  })

  it('wires all five controls and removes their listeners on dispose', () => {
    const dom = installTestDom()
    const trace = receipt()
    const calls: string[] = []
    const dock = createTracePlaybackDock('en', {
      onPrevious: () => calls.push('previous'),
      onTogglePause: () => calls.push('toggle'),
      onNext: () => calls.push('next'),
      onReplay: () => calls.push('replay'),
      onToggleLoop: () => calls.push('loop'),
    })
    dock.update(playback(trace, { currentIndex: 1, event: trace.events[1] }), trace)

    const previous = dock.root.querySelector<HTMLButtonElement>('[data-action="trace-previous"]')!
    const toggle = dock.root.querySelector<HTMLButtonElement>('[data-action="trace-toggle"]')!
    const next = dock.root.querySelector<HTMLButtonElement>('[data-action="trace-next"]')!
    const replay = dock.root.querySelector<HTMLButtonElement>('[data-action="trace-replay"]')!
    const loop = dock.root.querySelector<HTMLButtonElement>('[data-action="trace-loop"]')!
    previous.click()
    toggle.click()
    next.click()
    replay.click()
    loop.click()
    expect(calls).toEqual(['previous', 'toggle', 'next', 'replay', 'loop'])
    expect(toggle.textContent).toBe('Resume')
    expect(loop.textContent).toBe('↻ Loop on')
    expect(loop.getAttribute('aria-pressed')).toBe('true')
    expect(loop.getAttribute('aria-label')).toBe('Loop the same trace')

    dock.dispose()
    previous.click()
    toggle.click()
    next.click()
    replay.click()
    loop.click()
    expect(calls).toEqual(['previous', 'toggle', 'next', 'replay', 'loop'])
    expect(dock.root.childNodes).toHaveLength(0)
  })

  it.each(['focusin', 'pointerdown', 'click'])(
    'pauses on Inspector %s without replacing the focused projection, and detaches on dispose',
    (eventType) => {
      const dom = installTestDom()
      const trace = receipt()
      let inspections = 0
      const dock = createTracePlaybackDock('en', {
        ...noActions(),
        onInspect: () => {
          inspections += 1
          dock.update(playback(trace, { phase: 'paused', currentIndex: 1 }), trace)
        },
      })
      dock.update(playback(trace, { phase: 'playing', currentIndex: 1 }), trace)
      const slot = dock.root.querySelector<HTMLElement>('.tidb-trace-playback__inspector')!
      const inspector = slot.querySelector<HTMLElement>('[data-trace-inspector]')!
      const summary = inspector.querySelector<HTMLElement>('summary')!
      summary.focus()
      // The lightweight DOM has no bubbling or native focus events; deliver
      // the event at the parent where the browser's descendant event arrives.
      // Click/pointerdown also cover interaction while focus is already here.
      slot.dispatchEvent(new Event(eventType))

      expect(inspections).toBe(1)
      expect(dock.root.dataset.phase).toBe('paused')
      expect(slot.querySelector('[data-trace-inspector]')).toBe(inspector)
      expect(dom.document.activeElement).toBe(summary)

      dock.dispose()
      dock.dispose()
      slot.dispatchEvent(new Event(eventType))
      expect(inspections).toBe(1)
    },
  )

  it('keeps transport actions and causal seeking separate from Inspector pause intent', () => {
    installTestDom()
    const base = receipt()
    const trace: TraceReceipt = {
      ...base,
      events: base.events.map((event, index) =>
        index === 1 ? { ...event, dependsOn: ['submit'] } : event),
    }
    const calls: string[] = []
    const dock = createTracePlaybackDock('en', {
      ...noActions(),
      onTogglePause: () => calls.push('toggle'),
      onInspect: () => calls.push('inspect'),
      onSelectEvent: (eventId) => calls.push(`select:${eventId}`),
    })
    dock.update(playback(trace, { phase: 'playing', currentIndex: 1 }), trace)
    const slot = dock.root.querySelector<HTMLElement>('.tidb-trace-playback__inspector')!
    dock.root.querySelector<HTMLButtonElement>('[data-action="trace-toggle"]')!.click()
    slot.dispatchEvent(new Event('pointermove'))
    expect(calls).toEqual(['toggle'])

    slot.querySelector<HTMLButtonElement>('[data-inspector-relation="parent"]')!.click()
    // FakeDOM does not bubble this button click; send the corresponding
    // delegated click independently to preserve the native event order.
    slot.dispatchEvent(new Event('click'))
    expect(calls).toEqual(['toggle', 'select:submit', 'inspect'])
    dock.dispose()
  })

  it('updates all chrome and rail descriptions when the locale changes', () => {
    const dom = installTestDom()
    const trace = receipt()
    const dock = createTracePlaybackDock('ja', noActions())
    dock.update(playback(trace, {
      phase: 'playing',
      currentIndex: 1,
      event: trace.events[1],
    }), trace)

    dock.setLocale('en')

    expect(dock.root.getAttribute('aria-label')).toBe('Trace playback')
    expect(dock.root.querySelector('[data-trace-phase]')?.textContent).toBe(
      'Loop 1 · Playing',
    )
    expect(dock.root.querySelector('[data-action="trace-toggle"]')?.textContent).toBe('Pause')
    expect(dock.root.querySelector('[data-action="trace-replay"]')?.textContent).toBe('Replay')
    expect(
      dock.root.querySelector('[data-event-index="1"]')?.getAttribute('aria-label'),
    ).toContain('2 / 4: TiProxy routed the session')
  })

  it('normalizes independent Lock Lab client endpoints', () => {
    installTestDom()
    const base = receipt()
    const branch = traceEvent(
      'client-branch',
      'client',
      'success',
      'client-a',
      'client-b',
    )
    const trace: TraceReceipt = {
      ...base,
      events: [branch],
      durationMs: branch.durationMs,
    }
    const dock = createTracePlaybackDock('en', noActions())

    dock.update(playback(trace, {
      currentIndex: 0,
      total: 1,
      event: branch,
    }), trace)

    expect(dock.root.querySelector('[data-trace-route]')?.textContent)
      .toContain('CLIENT A→CLIENT B')
    expect(dock.root.querySelector('[data-trace-route]')?.getAttribute('aria-label'))
      .toBe('Route: CLIENT A → CLIENT B')
  })

  it('marks every event complete while retaining a replay action', () => {
    const dom = installTestDom()
    const trace = receipt()
    const dock = createTracePlaybackDock('en', noActions())
    dock.update(playback(trace, {
      phase: 'complete',
      currentIndex: 3,
      event: trace.events[3],
      eventProgress: 1,
      overallProgress: 1,
      atEnd: true,
      looping: false,
    }), trace)

    const ticks = dock.root.querySelectorAll<HTMLElement>('[data-event-index]')
    expect([...ticks].every((tick) => tick.dataset.state === 'complete')).toBe(true)
    expect([...ticks].every((tick) => tick.getAttribute('aria-current') === null)).toBe(true)
    expect(
      dock.root.querySelector<HTMLButtonElement>('[data-action="trace-toggle"]')!.disabled,
    ).toBe(true)
    expect(
      dock.root.querySelector<HTMLButtonElement>('[data-action="trace-replay"]')!.disabled,
    ).toBe(false)
    expect(dock.root.querySelector('[data-trace-phase]')?.textContent).toBe('Complete')
    expect(ticks[3].querySelector('.tidb-trace-playback__tick-symbol')?.textContent).toBe('×')
  })

  it('shows the final hold and repeated iteration without repeating live announcements', () => {
    const dom = installTestDom()
    const trace = receipt()
    const dock = createTracePlaybackDock('ja', noActions())
    dock.update(playback(trace, {
      phase: 'holding',
      currentIndex: 3,
      event: trace.events[3],
      eventProgress: 1,
      overallProgress: 1,
      atEnd: true,
      looping: true,
      iteration: 2,
      holdProgress: 0.5,
    }), trace)

    expect(dock.root.dataset.phase).toBe('holding')
    expect(dock.root.dataset.atEnd).toBe('true')
    expect(dock.root.dataset.looping).toBe('true')
    expect(dock.root.dataset.iteration).toBe('2')
    expect(dock.root.dataset.holdProgress).toBe('0.5')
    expect(dock.root.querySelector('[data-trace-phase]')?.textContent).toBe(
      '2周目 · 完了 · ループ待機',
    )
    expect(
      dock.root.querySelector('.tidb-trace-playback__current')?.getAttribute('aria-live'),
    ).toBe('off')
    expect(
      dock.root.querySelector<HTMLButtonElement>('[data-action="trace-toggle"]')?.disabled,
    ).toBe(false)
    expect(
      dock.root.querySelector<HTMLButtonElement>('[data-action="trace-toggle"]')?.textContent,
    ).toBe('一時停止')
    expect(
      dock.root.querySelector<HTMLButtonElement>('[data-action="trace-loop"]')
        ?.getAttribute('aria-pressed'),
    ).toBe('true')
    expect(
      [...dock.root.querySelectorAll<HTMLElement>('[data-event-index]')]
        .every((tick) => tick.dataset.state === 'complete'),
    ).toBe(true)
  })

  it('renders an inert empty state without inventing a current event', () => {
    const dom = installTestDom()
    const dock = createTracePlaybackDock('ja', noActions())

    expect(dock.root.dataset.hasTrace).toBe('false')
    expect(dock.root.querySelector('[data-trace-position]')?.textContent).toBe('0 / 0')
    expect(dock.root.querySelector('[data-trace-label]')?.textContent).toContain('ありません')
    expect(dock.root.querySelectorAll('[data-event-index]')).toHaveLength(0)
    for (const control of dock.root.querySelectorAll<HTMLButtonElement>('[data-action]')) {
      expect(control.disabled).toBe(true)
    }
  })
})
