/*
 * Copyright 2026 TiCity contributors.
 * Licensed under the Apache License, Version 2.0.
 */

import type { TraceFlowPlayback, TracePlaybackPhase } from '../engine/trace-flows'
import type {
  TraceEvent,
  TraceEventStatus,
  TraceReceipt,
} from '../model/types'
import type { Locale } from './catalog'
import { element } from './dom'
import { buildTraceInspectionIndex, createTraceInspector } from './trace-inspector'
import type { TraceInspectionIndex } from './trace-inspector'
import {
  traceDomainLabel,
  traceEndpointLabel,
  traceEventCopy,
} from './event-copy'

interface TracePlaybackCopy {
  readonly region: string
  readonly eyebrow: string
  readonly progress: string
  readonly eventProgress: string
  readonly route: string
  readonly empty: string
  readonly ready: string
  readonly previous: string
  readonly play: string
  readonly pause: string
  readonly resume: string
  readonly next: string
  readonly replay: string
  readonly loopOn: string
  readonly loopOff: string
  readonly loopAction: string
  readonly iteration: (value: number) => string
  readonly phase: Readonly<Record<TracePlaybackPhase, string>>
  readonly status: Readonly<Record<TraceEventStatus, string>>
  readonly railState: Readonly<Record<RailState, string>>
}

type RailState = 'complete' | 'current' | 'future'

const COPY: Readonly<Record<Locale, TracePlaybackCopy>> = {
  ja: {
    region: 'トレース再生',
    eyebrow: 'TRACE REPLAY',
    progress: 'トレース再生位置',
    eventProgress: '現在イベントの進捗',
    route: '経路',
    empty: '再生できるイベントはありません。',
    ready: 'トレースを再生できます。',
    previous: '前のイベント',
    play: '再生',
    pause: '一時停止',
    resume: '再開',
    next: '次のイベント',
    replay: 'もう一度再生',
    loopOn: '↻ ループ ON',
    loopOff: '↻ ループ OFF',
    loopAction: '同じトレースを繰り返す',
    iteration: (value) => `${value}周目`,
    phase: {
      idle: '待機',
      playing: '再生中',
      holding: '完了 · ループ待機',
      paused: '一時停止',
      complete: '完了',
    },
    status: {
      queued: '待機',
      active: '処理中',
      success: '成功',
      warning: '注意',
      failed: '失敗',
    },
    railState: {
      complete: '完了',
      current: '現在',
      future: '未到達',
    },
  },
  en: {
    region: 'Trace playback',
    eyebrow: 'TRACE REPLAY',
    progress: 'Trace replay position',
    eventProgress: 'Current event progress',
    route: 'Route',
    empty: 'There are no events to replay.',
    ready: 'The trace is ready to replay.',
    previous: 'Previous event',
    play: 'Play',
    pause: 'Pause',
    resume: 'Resume',
    next: 'Next event',
    replay: 'Replay',
    loopOn: '↻ Loop on',
    loopOff: '↻ Loop off',
    loopAction: 'Loop the same trace',
    iteration: (value) => `Loop ${value}`,
    phase: {
      idle: 'Ready',
      playing: 'Playing',
      holding: 'Complete · looping',
      paused: 'Paused',
      complete: 'Complete',
    },
    status: {
      queued: 'Queued',
      active: 'Active',
      success: 'Success',
      warning: 'Warning',
      failed: 'Failed',
    },
    railState: {
      complete: 'Complete',
      current: 'Current',
      future: 'Upcoming',
    },
  },
}

const DOMAIN_COLORS: Readonly<Record<TraceEvent['domain'], string>> = {
  client: 'var(--domain-client)',
  sql: 'var(--domain-sql)',
  tso: 'var(--domain-tso)',
  txn2pc: 'var(--domain-txn2pc)',
  raft: 'var(--domain-raft)',
  kv: 'var(--domain-kv)',
  tiflash: 'var(--domain-tiflash)',
  return: 'var(--city-text)',
}

export interface TracePlaybackDockActions {
  readonly onPrevious: () => void
  readonly onTogglePause: () => void
  readonly onNext: () => void
  readonly onReplay: () => void
  readonly onToggleLoop: () => void
  readonly onSelectEvent?: (eventId: string) => void
  readonly onInspect?: () => void
}

export interface TracePlaybackDock {
  readonly root: HTMLElement
  update(playback: TraceFlowPlayback, receipt: TraceReceipt | null): void
  setLocale(locale: Locale): void
  dispose(): void
}

interface RailEntry {
  readonly root: HTMLLIElement
  readonly symbol: HTMLSpanElement
  readonly event: TraceEvent
  readonly index: number
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.max(minimum, Math.min(maximum, value))
}

function integer(value: number, fallback = -1): number {
  return Number.isFinite(value) ? Math.trunc(value) : fallback
}

function railState(
  index: number,
  currentIndex: number,
  phase: TracePlaybackPhase,
  atEnd: boolean,
): RailState {
  if (phase === 'complete' || phase === 'holding' || atEnd) return 'complete'
  if (index < currentIndex) return 'complete'
  if (index === currentIndex) return 'current'
  return 'future'
}

function railSymbol(state: RailState, status: TraceEventStatus): string {
  if (state === 'current') return '▶'
  if (state === 'future') return '·'
  if (status === 'failed') return '×'
  if (status === 'warning') return '!'
  return '✓'
}

function setDisabled(button: HTMLButtonElement, disabled: boolean): void {
  button.disabled = disabled
  if (disabled) button.setAttribute('disabled', '')
  else button.removeAttribute('disabled')
}

function setData(
  node: HTMLElement,
  name: string,
  value: string | null,
): void {
  if (value === null) {
    delete node.dataset[name]
    return
  }
  node.dataset[name] = value
}

export function createTracePlaybackDock(
  initialLocale: Locale,
  actions: TracePlaybackDockActions,
): TracePlaybackDock {
  let locale = initialLocale
  let disposed = false
  let latestPlayback: TraceFlowPlayback | null = null
  let latestReceipt: TraceReceipt | null = null
  let railReceipt: TraceReceipt | null = null
  let railLocale: Locale | null = null
  let railIndex = Number.NaN
  let railPhase: TracePlaybackPhase | null = null
  let railAtEnd = false
  let rendered: TraceFlowPlayback | null = null
  let lastElapsedMs = Number.NaN
  let lastHold = Number.NaN
  let lastOverall = Number.NaN
  let lastEventPercent = Number.NaN
  let inspectorReceipt: TraceReceipt | null = null
  let inspectorIndex: TraceInspectionIndex | undefined
  let inspectorKey = ''
  let entries: RailEntry[] = []

  const eyebrow = element('span', {
    className: 'tidb-trace-playback__eyebrow',
  })
  const phase = element('span', {
    className: 'tidb-trace-playback__phase',
    attrs: { 'data-trace-phase': '' },
  })
  const position = element('span', {
    className: 'tidb-trace-playback__position',
    text: '0 / 0',
    attrs: { 'data-trace-position': '' },
  })
  const domain = element('span', {
    className: 'tidb-trace-playback__domain',
    attrs: { 'data-trace-domain': '' },
  })
  const status = element('span', {
    className: 'tidb-trace-playback__status',
    attrs: { 'data-trace-status': '' },
  })
  const label = element('h2', {
    className: 'tidb-trace-playback__label',
    attrs: { 'data-trace-label': '' },
  })
  const source = element('span', {
    className: 'tidb-trace-playback__endpoint is-source',
    attrs: { 'data-trace-source': '' },
  })
  const arrow = element('span', {
    className: 'tidb-trace-playback__route-arrow',
    text: '→',
    attrs: { 'aria-hidden': 'true' },
  })
  const target = element('span', {
    className: 'tidb-trace-playback__endpoint is-target',
    attrs: { 'data-trace-target': '' },
  })
  const route = element(
    'p',
    {
      className: 'tidb-trace-playback__route',
      attrs: { 'data-trace-route': '' },
    },
    source,
    arrow,
    target,
  )
  const current = element(
    'div',
    {
      className: 'tidb-trace-playback__current',
      attrs: {
        'aria-live': 'polite',
        'aria-atomic': 'true',
      },
    },
    label,
    route,
  )
  const rail = element('ol', {
    className: 'tidb-trace-playback__rail',
    attrs: { 'data-trace-rail': '' },
  })
  const progress = element('progress', {
    className: 'tidb-trace-playback__progress',
    attrs: {
      max: '1',
      value: '0',
      'data-trace-overall-progress': '',
    },
  })
  const eventProgressFill = element('span', {
    className: 'tidb-trace-playback__event-progress-fill',
    attrs: { 'aria-hidden': 'true' },
  })
  const eventProgress = element(
    'span',
    {
      className: 'tidb-trace-playback__event-progress',
      attrs: {
        role: 'progressbar',
        'aria-valuemin': '0',
        'aria-valuemax': '100',
        'aria-valuenow': '0',
        'data-trace-event-progress': '',
      },
    },
    eventProgressFill,
  )

  const previous = element('button', {
    className: 'tidb-trace-playback__control is-previous',
    attrs: { type: 'button', 'data-action': 'trace-previous' },
  })
  const toggle = element('button', {
    className: 'tidb-trace-playback__control is-toggle',
    attrs: {
      type: 'button',
      'data-action': 'trace-toggle',
      'aria-pressed': 'false',
    },
  })
  const next = element('button', {
    className: 'tidb-trace-playback__control is-next',
    attrs: { type: 'button', 'data-action': 'trace-next' },
  })
  const replay = element('button', {
    className: 'tidb-trace-playback__control is-replay',
    attrs: { type: 'button', 'data-action': 'trace-replay' },
  })
  const loop = element('button', {
    className: 'tidb-trace-playback__control is-loop',
    attrs: {
      type: 'button',
      'data-action': 'trace-loop',
      'aria-pressed': 'false',
    },
  })

  const onPrevious = (): void => {
    if (!disposed) actions.onPrevious()
  }
  const onToggle = (): void => {
    if (!disposed) actions.onTogglePause()
  }
  const onNext = (): void => {
    if (!disposed) actions.onNext()
  }
  const onReplay = (): void => {
    if (!disposed) actions.onReplay()
  }
  const onToggleLoop = (): void => {
    if (!disposed) actions.onToggleLoop()
  }
  previous.addEventListener('click', onPrevious)
  toggle.addEventListener('click', onToggle)
  next.addEventListener('click', onNext)
  replay.addEventListener('click', onReplay)
  loop.addEventListener('click', onToggleLoop)

  const controls = element(
    'div',
    {
      className: 'tidb-trace-playback__controls',
      attrs: { role: 'group' },
    },
    previous,
    toggle,
    next,
    replay,
    loop,
  )
  const inspectorSlot = element('div', { className: 'tidb-trace-playback__inspector' })
  const onInspectInteraction = (): void => {
    if (!disposed) actions.onInspect?.()
  }
  // Touch and clicks on an already focused summary need not move focus.
  // Pause on deliberate Inspector interaction as well as keyboard focus,
  // before playback can replace the control the reader is using.
  inspectorSlot.addEventListener('focusin', onInspectInteraction)
  inspectorSlot.addEventListener('pointerdown', onInspectInteraction)
  inspectorSlot.addEventListener('click', onInspectInteraction)
  const root = element(
    'section',
    {
      className: 'tidb-trace-playback',
      attrs: {
        role: 'region',
        'data-phase': 'idle',
        'data-has-trace': 'false',
      },
    },
    element(
      'div',
      { className: 'tidb-trace-playback__heading' },
      eyebrow,
      element(
        'div',
        { className: 'tidb-trace-playback__meta' },
        phase,
        domain,
        status,
        position,
      ),
    ),
    current,
    rail,
    element(
      'div',
      { className: 'tidb-trace-playback__progress-stack' },
      progress,
      eventProgress,
    ),
    controls,
    inspectorSlot,
  )

  function rebuildRail(receipt: TraceReceipt | null): void {
    railReceipt = receipt
    railLocale = locale
    railIndex = Number.NaN
    railPhase = null
    railAtEnd = false
    entries = []
    if (!receipt || receipt.events.length === 0) {
      rail.replaceChildren()
      rail.hidden = true
      return
    }

    const copy = COPY[locale]
    rail.hidden = false
    rail.setAttribute('aria-label', copy.progress)
    entries = receipt.events.map((event, index) => {
      const copy = traceEventCopy(event, locale)
      const symbol = element('span', {
        className: 'tidb-trace-playback__tick-symbol',
        attrs: { 'aria-hidden': 'true' },
      })
      const tick = element(
        'li',
        {
          className: 'tidb-trace-playback__tick',
          attrs: {
            'data-event-index': String(index),
            'data-domain': event.domain,
            'data-status': event.status,
            title: copy.label,
          },
        },
        symbol,
      )
      tick.style.setProperty('--trace-color', DOMAIN_COLORS[event.domain])
      return { root: tick, symbol, event, index }
    })
    rail.replaceChildren(...entries.map((entry) => entry.root))
  }

  function updateRail(
    currentIndex: number,
    playbackPhase: TracePlaybackPhase,
    atEnd: boolean,
  ): void {
    if (
      railIndex === currentIndex &&
      railPhase === playbackPhase &&
      railAtEnd === atEnd
    ) return
    railIndex = currentIndex
    railPhase = playbackPhase
    railAtEnd = atEnd
    const copy = COPY[locale]
    const total = entries.length
    for (const entry of entries) {
      const state = railState(entry.index, currentIndex, playbackPhase, atEnd)
      if (entry.root.dataset.state === state) continue
      const eventCopy = traceEventCopy(entry.event, locale)
      entry.root.className = `tidb-trace-playback__tick is-${state}`
      entry.root.dataset.state = state
      entry.symbol.textContent = railSymbol(state, entry.event.status)
      entry.root.setAttribute(
        'aria-label',
        `${entry.index + 1} / ${total}: ${eventCopy.label}. ` +
        `${traceDomainLabel(locale, entry.event.domain)}. ` +
        `${copy.status[entry.event.status]}. ${copy.railState[state]}.`,
      )
      if (state === 'current') entry.root.setAttribute('aria-current', 'step')
      else entry.root.removeAttribute('aria-current')
    }
  }

  function render(playback: TraceFlowPlayback, receipt: TraceReceipt | null): void {
    const copy = COPY[locale]
    const receiptTotal = receipt?.events.length ?? 0
    const total = Math.max(0, integer(playback.total, receiptTotal) || receiptTotal)
    const rawIndex = integer(playback.currentIndex)
    const currentIndex = total > 0 ? clamp(rawIndex, -1, total - 1) : -1
    const event = playback.event ??
      (currentIndex >= 0 ? receipt?.events[currentIndex] ?? null : null)
    const item = event && currentIndex >= 0 ? currentIndex + 1 : 0
    const overall = clamp(playback.overallProgress, 0, 1)
    const eventValue = clamp(playback.eventProgress, 0, 1)
    const overallPercent = Math.round(overall * 100)
    const eventPercent = Math.round(eventValue * 100)
    // The engine updates its playback object in place. Compare the rendered
    // fields, including receipt identity because each scenario reuses event IDs.
    const eventChanged = railReceipt !== receipt || railLocale !== locale ||
      rendered?.event !== playback.event || rendered?.currentIndex !== playback.currentIndex ||
      rendered?.total !== playback.total
    if (lastElapsedMs !== playback.elapsedMs) {
      lastElapsedMs = playback.elapsedMs
      root.dataset.elapsedMs = String(Math.max(0, lastElapsedMs))
    }
    if (lastHold !== playback.holdProgress) {
      lastHold = playback.holdProgress
      root.dataset.holdProgress = String(clamp(lastHold, 0, 1))
    }
    const percentChanged = Math.round(lastOverall * 100) !== overallPercent
    if (lastOverall !== overall) {
      lastOverall = overall
      progress.setAttribute('value', String(overall))
    }
    if (percentChanged) root.style.setProperty('--trace-overall-progress', `${overallPercent}%`)
    if (percentChanged || eventChanged) {
      progress.setAttribute('aria-valuetext', `${item} / ${total} · ${overallPercent}%`)
    }
    if (lastEventPercent !== eventPercent) {
      lastEventPercent = eventPercent
      root.style.setProperty('--trace-event-progress', `${eventPercent}%`)
      eventProgress.setAttribute('aria-valuenow', String(eventPercent))
    }

    if (!eventChanged && rendered &&
      rendered.phase === playback.phase && rendered.iteration === playback.iteration &&
      rendered.motion === playback.motion && rendered.atEnd === playback.atEnd &&
      rendered.looping === playback.looping && rendered.durationMs === playback.durationMs) return
    rendered = { ...playback }
    const hasTrace = receiptTotal > 0
    const nextInspectorKey = `${locale}:${event?.id ?? ''}`
    if (inspectorReceipt !== receipt || inspectorKey !== nextInspectorKey) {
      const prior = inspectorSlot.querySelector('details')
      const open = prior?.getAttribute('open') != null
      if (inspectorReceipt !== receipt) {
        inspectorReceipt = receipt
        inspectorIndex = receipt ? buildTraceInspectionIndex(receipt.events) : undefined
      }
      inspectorKey = nextInspectorKey
      inspectorSlot.replaceChildren(...(receipt ? [createTraceInspector(
        receipt, event, locale, actions.onSelectEvent, { open, index: inspectorIndex },
      )] : []))
    }

    root.setAttribute('aria-label', copy.region)
    root.dataset.phase = playback.phase
    root.dataset.hasTrace = String(hasTrace)
    root.dataset.currentIndex = String(currentIndex)
    root.dataset.eventIndex = String(currentIndex)
    root.dataset.eventCount = String(total)
    root.dataset.motion = playback.motion
    root.dataset.atEnd = String(playback.atEnd)
    root.dataset.looping = String(playback.looping)
    root.dataset.iteration = String(playback.iteration)
    root.dataset.durationMs = String(Math.max(0, playback.durationMs))
    root.dataset.presentationDurationMs = String(Math.max(0, playback.durationMs))
    setData(root, 'currentDomain', event?.domain ?? null)
    setData(root, 'currentStatus', event?.status ?? null)
    root.style.setProperty(
      '--trace-color',
      event ? DOMAIN_COLORS[event.domain] : 'var(--city-cyan)',
    )

    eyebrow.textContent = copy.eyebrow
    const showIteration =
      playback.iteration > 0 &&
      (playback.looping || playback.iteration > 1)
    phase.textContent = showIteration
      ? `${copy.iteration(playback.iteration)} · ${copy.phase[playback.phase]}`
      : copy.phase[playback.phase]
    phase.dataset.tracePhase = playback.phase
    position.textContent = `${item} / ${total}`
    domain.textContent = event ? traceDomainLabel(locale, event.domain) : '—'
    domain.dataset.traceDomain = event?.domain ?? ''
    status.textContent = event ? copy.status[event.status] : copy.phase[playback.phase]
    status.dataset.traceStatus = event?.status ?? playback.phase

    progress.setAttribute('aria-label', copy.progress)
    eventProgress.setAttribute('aria-label', copy.eventProgress)

    current.setAttribute('aria-live', playback.iteration > 1 ? 'off' : 'polite')
    if (eventChanged) {
      label.textContent = event
        ? traceEventCopy(event, locale).label
        : hasTrace
          ? copy.ready
          : copy.empty
      route.hidden = event === null
      if (event) {
        const rawFrom = event.source || '—'
        const rawTo = event.target || '—'
        const from = traceEndpointLabel(locale, event.source, event)
        const to = traceEndpointLabel(locale, event.target, event)
        source.textContent = from
        target.textContent = to
        route.dataset.local = String(rawFrom === rawTo && rawFrom !== '—')
        route.setAttribute('aria-label', `${copy.route}: ${from} → ${to}`)
      } else {
        source.textContent = ''
        target.textContent = ''
        route.dataset.local = 'false'
        route.removeAttribute('aria-label')
      }
    }

    if (railReceipt !== receipt || railLocale !== locale) rebuildRail(receipt)
    updateRail(currentIndex, playback.phase, playback.atEnd)

    const canNavigate = hasTrace && currentIndex >= 0
    setDisabled(previous, !canNavigate || currentIndex <= 0)
    setDisabled(next, !canNavigate || currentIndex >= total - 1)
    setDisabled(
      toggle,
      !hasTrace || playback.phase === 'idle' || playback.phase === 'complete',
    )
    setDisabled(replay, !hasTrace)
    setDisabled(loop, !hasTrace)

    previous.textContent = copy.previous
    previous.setAttribute('aria-label', copy.previous)
    const toggleCopy =
      playback.phase === 'playing' || playback.phase === 'holding'
      ? copy.pause
      : playback.phase === 'paused'
        ? copy.resume
        : copy.play
    toggle.textContent = toggleCopy
    toggle.setAttribute('aria-label', toggleCopy)
    toggle.setAttribute(
      'aria-pressed',
      String(playback.phase === 'playing' || playback.phase === 'holding'),
    )
    next.textContent = copy.next
    next.setAttribute('aria-label', copy.next)
    replay.textContent = copy.replay
    replay.setAttribute('aria-label', copy.replay)
    loop.textContent = playback.looping ? copy.loopOn : copy.loopOff
    loop.setAttribute('aria-label', copy.loopAction)
    loop.setAttribute('aria-pressed', String(playback.looping))
    controls.setAttribute('aria-label', copy.region)
  }

  const idlePlayback: TraceFlowPlayback = {
    phase: 'idle',
    currentIndex: -1,
    total: 0,
    event: null,
    eventProgress: 0,
    overallProgress: 0,
    elapsedMs: 0,
    durationMs: 0,
    motion: 'full',
    atEnd: false,
    looping: true,
    iteration: 0,
    holdProgress: 0,
  }
  render(idlePlayback, null)

  return {
    root,
    update(playback, receipt): void {
      if (disposed) return
      latestPlayback = playback
      latestReceipt = receipt
      render(playback, receipt)
    },
    setLocale(next): void {
      if (disposed || next === locale) return
      locale = next
      render(latestPlayback ?? idlePlayback, latestReceipt)
    },
    dispose(): void {
      if (disposed) return
      disposed = true
      previous.removeEventListener('click', onPrevious)
      toggle.removeEventListener('click', onToggle)
      next.removeEventListener('click', onNext)
      replay.removeEventListener('click', onReplay)
      loop.removeEventListener('click', onToggleLoop)
      inspectorSlot.removeEventListener('focusin', onInspectInteraction)
      inspectorSlot.removeEventListener('pointerdown', onInspectInteraction)
      inspectorSlot.removeEventListener('click', onInspectInteraction)
      entries = []
      rendered = null
      railReceipt = null
      latestPlayback = null
      latestReceipt = null
      inspectorReceipt = null
      inspectorIndex = undefined
      root.replaceChildren()
      root.remove()
    },
  }
}
