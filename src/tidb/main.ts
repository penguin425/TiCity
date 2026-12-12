// SPDX-License-Identifier: Apache-2.0
// TiCity changes Copyright 2026 TiCity contributors.

import './app.css'

import { createTiDBSimulation, TIDB_SCENARIOS } from './model'
import type {
  ScenarioId,
  SqlSubmission,
  TiCityState,
  TiDBControls,
  TiDBSimulationApi,
  TraceReceipt,
  TraceRequest,
} from './model/types'
import {
  applyAppearance,
  applyTheme,
  createNavigation,
  createWordmark,
  prepareDocument,
  type Theme,
} from './page-shell'
import type { CityAppearance } from './appearance'
import {
  CATALOG,
  mountCityUi,
  resolveLocale,
  type Locale,
} from './ui'
import { selectionCopy } from './ui/selection-copy'
import { createLockLabPanel } from './ui/lock-lab'
import { createProtocolLabPanel } from './ui/protocol-lab'
import { createRaftLabPanel } from './ui/raft-lab'
import { createGcStorageLabPanel } from './ui/gc-storage-lab'
import { createTiFlashMppLabPanel } from './ui/tiflash-mpp-lab'
import { createTracePlaybackDock } from './ui/trace-playback'
import { createTransactionLabPanel } from './ui/transaction-lab'
import { createCityDashboard } from './ui/dashboard'
import { mountMetropolis } from './ui/metropolis'
import { mountCityPanels, type CityPanels } from './ui/panels'
import './ui/panel-mobile.css'
import './ui/panels.css'
import { createDashboardMetrics } from './ui/dashboard-metrics'
import { createTiDBWorld, type WorldHandle } from './world'
import type { CityComponent } from './world/city'
import { CITY_ORBIT, type CityMovementInput, type CityViewMode } from './engine/camera'

const NO_ACTIVE_TRACE_EVENTS: readonly string[] = Object.freeze([])
const DASHBOARD_STORAGE_KEY = 'ticity:dashboard-expanded'

function savedDashboardExpansion(): boolean | null {
  try {
    const value = window.localStorage.getItem(DASHBOARD_STORAGE_KEY)
    return value === 'true' ? true : value === 'false' ? false : null
  } catch {
    return null
  }
}

const copy = {
  ja: CATALOG.ja.city,
  en: CATALOG.en.city,
} as const

interface TiCityPublicApi {
  readonly model: TiDBSimulationApi
  readonly world: WorldHandle | null
  readonly trace: TraceReceipt | null
  runScenario(id: ScenarioId): TraceReceipt
  submitSql(sql: string): SqlSubmission
  setControl<K extends keyof TiDBControls>(key: K, value: TiDBControls[K]): void
  setView(mode: CityViewMode): void
  setTheme(theme: Theme): void
  setAppearance(appearance: CityAppearance): void
  setInspect(enabled: boolean): void
  reset(): void
}

declare global {
  interface Window {
    TICITY: TiCityPublicApi
  }
}

function initialScenario(): ScenarioId {
  const value = new URLSearchParams(location.search).get('scenario')
  return TIDB_SCENARIOS.find(({ id }) => id === value)?.id ?? 'point-read'
}

type DetailLab =
  | 'transaction'
  | 'lock'
  | 'raft'
  | 'protocol'
  | 'gc-storage'
  | 'tiflash-mpp'

const DETAIL_LAB_FOCUS = {
  transaction: 'transaction.lab',
  lock: 'lock.lab',
  raft: 'raft.lab',
  protocol: 'protocol.lab',
  'gc-storage': 'gc.lab',
  'tiflash-mpp': 'tiflash.lab',
} as const satisfies Readonly<Record<DetailLab, string>>

function detailLabForTrace(trace: TraceReceipt | null): DetailLab | null {
  const snapshots = (trace?.events ?? [])
    .map((event) => event.snapshot)
    .filter((snapshot) => snapshot !== undefined)
  if (snapshots.some((snapshot) => snapshot.tiflashMppLab !== undefined)) {
    return 'tiflash-mpp'
  }
  if (snapshots.some((snapshot) => snapshot.gcLab !== undefined)) {
    return 'gc-storage'
  }
  if (snapshots.some((snapshot) => snapshot.protocolLab !== undefined)) {
    return 'protocol'
  }
  if (snapshots.some((snapshot) => snapshot.raftLab !== undefined)) return 'raft'
  if (snapshots.some((snapshot) => snapshot.lockLab !== undefined)) return 'lock'
  return snapshots.length > 0 ? 'transaction' : null
}

function surfaceHref(
  surface: 'machine' | 'diagnose',
  scenario: ScenarioId | null,
  eventId: string | null,
  locale: Locale,
): string {
  const params = new URLSearchParams({
    ...(scenario && { scenario }),
    lang: locale,
    theme: document.documentElement.dataset.theme === 'night' ? 'night' : 'day',
    appearance: document.documentElement.dataset.appearance === 'classic' ? 'classic' : 'tidb',
  })
  if (eventId) params.set('event', eventId)
  return `${surface}/?${params.toString()}`
}

function deepFreezeSnapshot<T>(value: T): T {
  if (value === null || typeof value !== 'object' || Object.isFrozen(value)) return value
  for (const nested of Object.values(value as Record<string, unknown>)) {
    deepFreezeSnapshot(nested)
  }
  return Object.freeze(value)
}

function button(
  label: string,
  action: () => void,
  pressed = false,
): HTMLButtonElement {
  const result = document.createElement('button')
  result.type = 'button'
  result.className = 'tidb-icon-button'
  result.textContent = label
  result.setAttribute('aria-pressed', String(pressed))
  result.addEventListener('click', action)
  return result
}

function metric(term: string): { root: HTMLDivElement; name: HTMLElement; value: HTMLElement } {
  const root = document.createElement('div')
  root.className = 'tidb-status'
  const name = document.createElement('dt')
  name.textContent = term
  const value = document.createElement('dd')
  root.append(name, value)
  return { root, name, value }
}

function createLegend(locale: Locale): HTMLElement {
  const root = document.createElement('aside')
  root.className = 'tidb-scene-legend'
  root.setAttribute('aria-label', copy[locale].legendLabel)
  for (const domain of ['sql', 'tso', 'txn2pc', 'raft', 'kv', 'tiflash'] as const) {
    const chip = document.createElement('span')
    chip.className = 'tidb-domain-chip'
    chip.dataset.domain = domain
    chip.textContent = copy[locale].legend[domain]
    root.append(chip)
  }
  return root
}

interface MovementPad {
  readonly root: HTMLDivElement
  setMode(mode: CityViewMode): void
  setLocale(locale: Locale): void
  release(): void
  dispose(): void
}

interface MovementBinding {
  readonly input: CityMovementInput
  readonly button: HTMLButtonElement
  release(): void
  dispose(): void
}

const MOVEMENT_GLYPHS: Readonly<Record<CityMovementInput, string>> = {
  forward: '↑',
  backward: '↓',
  left: '←',
  right: '→',
  ascend: '+',
  descend: '−',
  sprint: '⇧',
}

function createMovementPad(
  initialLocale: Locale,
  onMovement: (input: CityMovementInput, active: boolean) => void,
): MovementPad {
  const root = document.createElement('div')
  root.className = 'tidb-movement-pad'
  root.dataset.mode = 'orbit'
  root.hidden = true
  root.setAttribute('role', 'group')

  let locale = initialLocale
  let mode: CityViewMode = 'orbit'
  const bindings: MovementBinding[] = []

  const movementLabel = (input: CityMovementInput): string => copy[locale].movement[input]

  for (const input of [
    'forward',
    'backward',
    'left',
    'right',
    'ascend',
    'descend',
    'sprint',
  ] as const) {
    const control = document.createElement('button')
    control.type = 'button'
    control.className = 'tidb-movement-pad__button'
    control.dataset.cameraMove = input
    control.textContent = MOVEMENT_GLYPHS[input]
    control.setAttribute('aria-pressed', 'false')

    const pointers = new Set<number>()
    let keyboardActive = false
    let active = false

    const sync = () => {
      const next = pointers.size > 0 || keyboardActive
      if (next === active) return
      active = next
      control.setAttribute('aria-pressed', String(active))
      onMovement(input, active)
    }

    const release = () => {
      for (const pointerId of pointers) {
        if (control.hasPointerCapture?.(pointerId)) {
          try {
            control.releasePointerCapture(pointerId)
          } catch {
            // The pointer may already have been released by the browser.
          }
        }
      }
      pointers.clear()
      keyboardActive = false
      sync()
    }

    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return
      event.preventDefault()
      pointers.add(event.pointerId)
      try {
        control.setPointerCapture(event.pointerId)
      } catch {
        // Capture is an enhancement; window blur still releases the input.
      }
      sync()
    }
    const endPointer = (event: PointerEvent) => {
      if (!pointers.delete(event.pointerId)) return
      if (control.hasPointerCapture?.(event.pointerId)) {
        try {
          control.releasePointerCapture(event.pointerId)
        } catch {
          // Pointer capture can disappear between pointerup and this check.
        }
      }
      sync()
    }
    const onLostPointerCapture = (event: PointerEvent) => {
      if (pointers.delete(event.pointerId)) sync()
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== ' ' && event.key !== 'Enter') return
      event.preventDefault()
      event.stopPropagation()
      keyboardActive = true
      sync()
    }
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.key !== ' ' && event.key !== 'Enter') return
      event.preventDefault()
      event.stopPropagation()
      keyboardActive = false
      sync()
    }
    const onBlur = () => {
      keyboardActive = false
      sync()
    }
    const onClick = (event: MouseEvent) => event.preventDefault()

    control.addEventListener('pointerdown', onPointerDown)
    control.addEventListener('pointerup', endPointer)
    control.addEventListener('pointercancel', endPointer)
    control.addEventListener('lostpointercapture', onLostPointerCapture)
    control.addEventListener('keydown', onKeyDown)
    control.addEventListener('keyup', onKeyUp)
    control.addEventListener('blur', onBlur)
    control.addEventListener('click', onClick)
    root.append(control)

    bindings.push({
      input,
      button: control,
      release,
      dispose(): void {
        release()
        control.removeEventListener('pointerdown', onPointerDown)
        control.removeEventListener('pointerup', endPointer)
        control.removeEventListener('pointercancel', endPointer)
        control.removeEventListener('lostpointercapture', onLostPointerCapture)
        control.removeEventListener('keydown', onKeyDown)
        control.removeEventListener('keyup', onKeyUp)
        control.removeEventListener('blur', onBlur)
        control.removeEventListener('click', onClick)
      },
    })
  }

  const release = () => {
    for (const binding of bindings) binding.release()
  }
  const onWindowBlur = () => release()
  const onVisibilityChange = () => {
    if (document.hidden) release()
  }
  window.addEventListener('blur', onWindowBlur)
  document.addEventListener('visibilitychange', onVisibilityChange)

  const setLocale = (next: Locale) => {
    locale = next
    root.setAttribute(
      'aria-label',
      mode === 'walk'
        ? copy[locale].movement.walkControls
        : copy[locale].movement.flyControls,
    )
    for (const binding of bindings) {
      const label = movementLabel(binding.input)
      binding.button.setAttribute('aria-label', label)
      binding.button.title = label
    }
  }

  const setMode = (next: CityViewMode) => {
    release()
    mode = next
    root.dataset.mode = next
    root.hidden = next === 'orbit'
    const fly = next === 'fly'
    for (const binding of bindings) {
      binding.button.disabled = root.hidden
      if (binding.input === 'ascend' || binding.input === 'descend') {
        binding.button.hidden = !fly
      }
    }
    setLocale(locale)
  }

  setLocale(locale)
  setMode(mode)

  return {
    root,
    setMode,
    setLocale,
    release,
    dispose(): void {
      release()
      window.removeEventListener('blur', onWindowBlur)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      for (const binding of bindings) binding.dispose()
    },
  }
}

function boot(): void {
  const app = document.querySelector<HTMLElement>('#city-app')
  if (!app) throw new Error('Missing #city-app')

  let locale = resolveLocale()
  prepareDocument(locale)
  const simulation = createTiDBSimulation({ seed: 425 })
  const bootScenario = initialScenario()
  let currentTrace: TraceReceipt | null = simulation.runScenario(bootScenario)
  let guidedScenario: ScenarioId | null = bootScenario
  const requestedEventId = new URLSearchParams(location.search).get('event')
  const initialEventId = requestedEventId !== null &&
    currentTrace.events.some((event) => event.id === requestedEventId)
    ? requestedEventId
    : null
  let activeLab = detailLabForTrace(currentTrace)
  let traceRevision = 0
  let world: WorldHandle | null = null
  let disposed = false
  let panels: CityPanels | undefined
  let metropolis: ReturnType<typeof mountMetropolis> | undefined

  const layout = document.createElement('div')
  layout.className = 'tidb-layout'
  let currentView: CityViewMode = 'orbit'
  let panelExpanded =
    new URLSearchParams(location.search).get('panel') === 'open'
  layout.dataset.panel = panelExpanded ? 'open' : 'closed'
  layout.dataset.cameraView = currentView
  layout.dataset.inspect = 'closed'
  layout.dataset.activeLab = activeLab ?? 'none'

  const pageTitle = document.createElement('h1')
  pageTitle.className = 'visually-hidden'
  pageTitle.textContent = 'TiCity'

  const worldHost = document.createElement('div')
  worldHost.className = 'tidb-world'
  worldHost.id = 'tidb-world'

  const selected = document.createElement('aside')
  selected.className = 'tidb-inspector'
  selected.hidden = true
  const selectedTitle = document.createElement('strong')
  const selectedRole = document.createElement('p')
  const selectedDomain = document.createElement('small')
  selected.append(selectedTitle, selectedRole, selectedDomain)

  const hint = document.createElement('p')
  hint.className = 'tidb-scene-hint'
  hint.textContent = copy[locale].hint[currentView]

  const onSelect = (component: CityComponent | null) => {
    selected.hidden = component === null
    if (!component) return
    const projection = selectionCopy(locale, component)
    selected.setAttribute(
      'aria-label',
      `${copy[locale].selected}: ${projection.name} — ${projection.role} (${projection.disclosure})`,
    )
    selectedTitle.textContent = projection.name
    selectedRole.textContent = projection.role
    selectedDomain.textContent = `${projection.disclosure} · ${projection.domain}`
  }

  try {
    world = createTiDBWorld(worldHost, {
      theme: document.documentElement.dataset.theme === 'day' ? 'day' : 'night',
      appearance: document.documentElement.dataset.appearance === 'classic' ? 'classic' : 'tidb',
      mode: currentView,
      locale,
      hudExpanded: panelExpanded,
      autoStart: new URLSearchParams(location.search).get('view') !== 'metropolis',
      onSelect,
    })
    world.update(simulation.state, currentTrace)
    if (initialEventId !== null && world.shell.flows.seek(initialEventId)) {
      world.shell.flows.setPaused(true)
    }
  } catch (error) {
    console.warn('3D world unavailable:', error)
    const fallback = document.createElement('p')
    fallback.className = 'tidb-webgl-fallback'
    fallback.textContent = copy[locale].noWebgl
    worldHost.append(fallback)
  }

  const transactionLabPanel = createTransactionLabPanel(locale)
  const lockLabPanel = createLockLabPanel(locale)
  const raftLabPanel = createRaftLabPanel(locale)
  const protocolLabPanel = createProtocolLabPanel(locale)
  const gcStorageLabPanel = createGcStorageLabPanel(locale)
  const tiflashMppLabPanel = createTiFlashMppLabPanel(locale)
  const labs = [
    transactionLabPanel.root,
    lockLabPanel.root,
    raftLabPanel.root,
    protocolLabPanel.root,
    gcStorageLabPanel.root,
    tiflashMppLabPanel.root,
  ]
  worldHost.append(...labs)

  const traceDock = createTracePlaybackDock(locale, {
    onSelectEvent: (eventId) => {
      const flows = world?.shell.flows
      if (!flows?.seek(eventId)) return
      traceDock.update(flows.playback, currentTrace)
      traceDock.root.querySelector<HTMLElement>('.tidb-trace-inspector summary')?.focus()
    },
    onInspect: () => { world?.shell.flows.setPaused(true) },
    onPrevious: () => {
      world?.shell.flows.step(-1)
    },
    onTogglePause: () => {
      const flows = world?.shell.flows
      if (!flows) return
      const pause =
        flows.playback.phase === 'playing' ||
        flows.playback.phase === 'holding'
      flows.setPaused(pause)
    },
    onNext: () => {
      world?.shell.flows.step(1)
    },
    onReplay: () => {
      world?.shell.flows.replay()
    },
    onToggleLoop: () => {
      const flows = world?.shell.flows
      if (!flows) return
      flows.setLooping(!flows.playback.looping)
    },
  })
  traceDock.root.dataset.traceDock = ''
  if (world) worldHost.append(traceDock.root)

  const movementPad = createMovementPad(locale, (input, active) => {
    world?.shell.controls.setMovement(input, active)
  })
  movementPad.setMode(currentView)
  if (world) worldHost.append(movementPad.root)

  const setPlayback = (mode: TiCityState['playback']): void => {
    updateDashboard()
    simulation.setPlayback(mode)
    cityUi.syncControls()
    world?.shell.flows.setPaused(mode === 'step')
    updateDashboard()
  }

  const setControl = <K extends keyof TiDBControls>(
    key: K,
    value: TiDBControls[K],
  ): void => {
    updateDashboard()
    simulation.setControl(key, value)
    cityUi.syncControls()
    if (key === 'paused') world?.shell.flows.setPaused(Boolean(value))
    updateDashboard()
  }

  const topbar = document.createElement('header')
  topbar.className = 'tidb-topbar'
  const wordmarkHost = document.createElement('div')
  wordmarkHost.className = 'tidb-brand'
  let wordmark = createWordmark(locale)
  wordmarkHost.append(wordmark)
  const navigation = createNavigation('city', locale)
  const topCluster = document.createElement('div')
  topCluster.className = 'tidb-top-cluster'
  const viewActions = document.createElement('div')
  viewActions.className = 'tidb-view-actions'
  const viewButtons = new Map<CityViewMode, HTMLButtonElement>()
  let inspectOpen = false

  const setView = (mode: CityViewMode): void => {
    movementPad.setMode(mode)
    world?.setMode(mode)
    currentView = mode
    layout.dataset.cameraView = mode
    panels?.refresh()
    hint.textContent = copy[locale].hint[mode]
    for (const [candidate, control] of viewButtons) {
      control.setAttribute('aria-pressed', String(candidate === mode))
    }
    world?.shell.renderer.domElement.focus({ preventScroll: true })
  }

  const setInspect = (enabled: boolean, focus = false): void => {
    inspectOpen = enabled
    panels?.refresh()
    if (enabled && focus && activeLab !== null) {
      world?.focus(DETAIL_LAB_FOCUS[activeLab])
    }
  }

  const panelButton = button(copy[locale].panel, () => {
    if (panelExpanded && hud.hasAttribute('data-panel-minimized')) {
      panels?.restore('controls')
    } else {
      panelExpanded = !panelExpanded
      if (panelExpanded) panels?.restore('controls')
      panels?.refresh()
    }
  }, panelExpanded)
  panelButton.dataset.action = 'panel'
  panelButton.setAttribute('aria-controls', 'tidb-control-panel')
  panelButton.setAttribute('aria-expanded', String(panelExpanded))
  panelButton.setAttribute(
    'aria-label',
    panelExpanded ? copy[locale].hidePanel : copy[locale].showPanel,
  )

  for (const mode of ['orbit', 'fly', 'walk'] as const) {
    const control = button(copy[locale][mode], () => setView(mode), mode === currentView)
    control.dataset.view = mode
    control.title = copy[locale].hint[mode]
    viewButtons.set(mode, control)
    viewActions.append(control)
  }

  const inspectButton = button(copy[locale].inspect, () => {
    if (inspectOpen && labs[0].hasAttribute('data-panel-minimized')) {
      panels?.restore('lab')
    } else {
      if (!inspectOpen) panels?.restore('lab')
      setInspect(!inspectOpen, !inspectOpen)
    }
  })
  inspectButton.dataset.action = 'inspect'
  inspectButton.setAttribute('aria-label', copy[locale].showInspect)

  const audioButton = button(copy[locale].sound, async () => {
    if (!world) return
    const enabled = await world.enableAudio()
    audioButton.setAttribute('aria-pressed', String(enabled))
  })
  audioButton.dataset.action = 'audio'
  viewActions.append(inspectButton, panelButton, audioButton)
  const initialDetailedTrace = activeLab !== null
  setInspect(initialDetailedTrace, initialDetailedTrace)
  topCluster.append(navigation.root, viewActions)
  topbar.append(wordmarkHost, topCluster)

  const dashboardMetrics = createDashboardMetrics()
  const compactDashboard = window.matchMedia('(max-width: 700px), (max-height: 700px)')
  const savedExpansion = savedDashboardExpansion()
  let dashboardChosen = savedExpansion !== null
  let applyingDashboardDefault = false
  const dashboard = createCityDashboard(locale, {
    initialExpanded: savedExpansion ?? !compactDashboard.matches,
    onExpandedChange(expanded) {
      layout.dataset.dashboardExpanded = String(expanded)
      if (!applyingDashboardDefault) {
        dashboardChosen = true
        try {
          window.localStorage.setItem(DASHBOARD_STORAGE_KEY, String(expanded))
        } catch {
          // The control remains available with restricted preference storage.
        }
      }
      panels?.refresh()
    },
    onHelpChange(open) {
      layout.dataset.dashboardHelpOpen = String(open)
      panels?.refresh()
    },
  })
  layout.dataset.dashboardExpanded = String(dashboard.expanded)
  function updateDashboard(): void {
    dashboard.update(dashboardMetrics.sample(simulation.state))
  }
  const onCompactDashboardChange = (): void => {
    if (dashboardChosen) return
    applyingDashboardDefault = true
    dashboard.setExpanded(!compactDashboard.matches)
    applyingDashboardDefault = false
  }
  compactDashboard.addEventListener('change', onCompactDashboardChange)

  const hud = document.createElement('aside')
  hud.className = 'tidb-hud'
  const status = document.createElement('dl')
  status.className = 'tidb-status-strip'
  const qps = metric(copy[locale].qps)
  const txn = metric(copy[locale].txn)
  const regions = metric(copy[locale].regions)
  const trace = metric(copy[locale].trace)
  status.append(qps.root, txn.root, regions.root, trace.root)
  let legend = createLegend(locale)

  const uiHost = document.createElement('div')
  uiHost.className = 'tidb-ui-host'
  uiHost.id = 'tidb-control-panel'

  let surfaceLinkKey = ''
  const syncSurfaceLinks = (traceEventId: string | null): void => {
    // Workbench receipts are local and cannot be reconstructed on another page.
    const eventId = guidedScenario ? traceEventId : null
    const nextKey = `${guidedScenario}|${eventId ?? ''}|${locale}`
    if (nextKey === surfaceLinkKey) return
    surfaceLinkKey = nextKey
    navigation.setTraceContext(guidedScenario, eventId)
    for (const surface of ['machine', 'diagnose'] as const) {
      const selector = `[data-nav="${surface}"]`
      const panelLink = uiHost.querySelector<HTMLAnchorElement>(selector)
      if (panelLink) panelLink.href = surfaceHref(surface, guidedScenario, eventId, locale)
      for (const link of [panelLink, navigation.root.querySelector<HTMLAnchorElement>(selector)]) {
        if (!link) continue
        if (guidedScenario) {
          link.removeAttribute('title')
          link.removeAttribute('aria-description')
        } else {
          link.title = CATALOG[locale].navigation.openGuide
          link.setAttribute('aria-description', link.title)
        }
      }
    }
  }

  const applyReceipt = (receipt: TraceReceipt | null, guide: ScenarioId | null = null): void => {
    if (receipt) {
      currentTrace = receipt
      guidedScenario = guide
      activeLab = detailLabForTrace(currentTrace)
      layout.dataset.activeLab = activeLab ?? 'none'
      traceRevision++
      world?.update(simulation.state, currentTrace)
      syncSurfaceLinks(null)
      const hasDetailedSnapshot = activeLab !== null
      setInspect(hasDetailedSnapshot, hasDetailedSnapshot)
    }
    updateDashboard()
  }

  const runScenario = (id: ScenarioId): TraceReceipt => {
    dashboardMetrics.reset()
    const receipt = simulation.runScenario(id)
    cityUi.syncControls()
    applyReceipt(receipt, id)
    return receipt
  }

  const submitSql = (sql: string): SqlSubmission => {
    // Flush elapsed background work before the synchronous trace counter jump.
    updateDashboard()
    const submission = simulation.submitSql(sql)
    applyReceipt(submission.receipt)
    return submission
  }

  let lastTourFocus = 'city.overview'
  const cityUi = mountCityUi(uiHost, {
    locale,
    simulation: {
      state: simulation.state,
      submitSql,
      runScenario,
      setControl,
      setPlayback,
    },
    analyzeSql: submitSql,
    onRunScenario: runScenario,
    onSetControl: setControl,
    onSetPlayback: setPlayback,
    onTourFocus: (target) => {
      // Tour rendering reports its current chapter. Move only when the
      // chapter changes, not during the initial UI mount or locale rerender.
      if (target === lastTourFocus || !world) return
      lastTourFocus = target
      world.focus(target)
      if (target === 'city.overview') {
        const overviewTarget = world.shell.camera.position.clone().set(...CITY_ORBIT.target)
        world.shell.controls.focus(overviewTarget)
        world.shell.camera.position.set(...CITY_ORBIT.homePosition)
      }
    },
    onLocaleChange: (next) => {
      locale = next
      document.documentElement.lang = next
      navigation.setLocale(next)
      world?.setLocale(next)
      const nextWordmark = createWordmark(next)
      wordmark.replaceWith(nextWordmark)
      wordmark = nextWordmark
      qps.name.textContent = copy[next].qps
      txn.name.textContent = copy[next].txn
      regions.name.textContent = copy[next].regions
      trace.name.textContent = copy[next].trace
      const nextLegend = createLegend(next)
      legend.replaceWith(nextLegend)
      legend = nextLegend
      for (const [mode, control] of viewButtons) {
        control.textContent = copy[next][mode]
        control.title = copy[next].hint[mode]
      }
      audioButton.textContent = copy[next].sound
      inspectButton.textContent = copy[next].inspect
      panelButton.textContent = copy[next].panel
      panels?.setLocale(next)
      metropolis?.setLocale(next)
      const skip = document.querySelector<HTMLElement>('.skip-link')
      if (skip) skip.textContent = copy[next].skip
      if (world) world.shell.renderer.domElement.setAttribute('aria-label', copy[next].canvas)
      traceDock.setLocale(next)
      transactionLabPanel.setLocale(next)
      lockLabPanel.setLocale(next)
      raftLabPanel.setLocale(next)
      protocolLabPanel.setLocale(next)
      gcStorageLabPanel.setLocale(next)
      tiflashMppLabPanel.setLocale(next)
      movementPad.setLocale(next)
      dashboard.setLocale(next)
      hint.textContent = copy[next].hint[currentView]
      surfaceLinkKey = ''
      queueMicrotask(() => {
        if (!disposed) {
          syncSurfaceLinks(world?.shell.flows.playback.event?.id ?? null)
        }
      })
    },
    machineHref: surfaceHref('machine', guidedScenario, initialEventId, locale),
    diagnoseHref: surfaceHref('diagnose', guidedScenario, initialEventId, locale),
    githubHref: 'https://github.com/penguin425/TiCity/',
  })

  syncSurfaceLinks(initialEventId)

  hud.append(status, uiHost)
  layout.append(pageTitle, worldHost, topbar, dashboard.root, hud, selected, hint, legend)
  app.replaceChildren(layout)
  updateDashboard()

  panels = mountCityPanels(locale, {
    layout,
    launcher: wordmarkHost,
    onMetropolis: world ? () => { void metropolis?.open() } : undefined,
    roots: {
      navigation: [topCluster], dashboard: [dashboard.root], controls: [hud],
      lab: labs, trace: [traceDock.root], movement: [movementPad.root],
    },
    active(id) {
      switch (id) {
        case 'controls': return panelExpanded
        case 'lab': return inspectOpen && activeLab !== null
        case 'movement': return !!world && currentView !== 'orbit' && window.innerWidth <= 900
        case 'trace': return !!world
        default: return true
      }
    },
    onChange() {
      if (disposed) return
      const cityOnly = layout.hasAttribute('data-city-only')
      const showHud = panelExpanded && !hud.hasAttribute('data-panel-minimized') && !cityOnly
      const inspect = inspectOpen && !labs[0].hasAttribute('data-panel-minimized') && !cityOnly
      layout.dataset.panel = showHud ? 'open' : 'closed'
      layout.dataset.inspect = inspect ? 'open' : 'closed'
      layout.toggleAttribute('data-hud-floating', showHud && hud.hasAttribute('data-panel-floating'))
      layout.toggleAttribute('data-dashboard-detached', detached(dashboard.root))
      panelButton.setAttribute('aria-expanded', String(showHud))
      panelButton.setAttribute('aria-pressed', String(showHud))
      panelButton.setAttribute('aria-label', showHud ? copy[locale].hidePanel : copy[locale].showPanel)
      inspectButton.setAttribute('aria-pressed', String(inspect))
      inspectButton.setAttribute('aria-label', inspect ? copy[locale].hideInspect : copy[locale].showInspect)
      if (cityOnly || movementPad.root.hasAttribute('data-panel-minimized')) movementPad.release()
      world?.setHudExpanded(showHud && !detached(hud))
      world?.setLabInspect(inspect)
      syncDashboardLayout()
    },
    onReset() {
      dashboardChosen = false
      try {
        window.localStorage.removeItem(DASHBOARD_STORAGE_KEY)
      } catch {
        // Reset the in-memory preference even if storage is unavailable.
      }
      onCompactDashboardChange()
    },
  })

  if (world) {
    metropolis = mountMetropolis(layout, wordmarkHost, world.shell, locale, movementPad.release)
  }

  function detached(panel: HTMLElement): boolean {
    return panel.hasAttribute('data-panel-floating') || panel.hasAttribute('data-panel-minimized')
  }

  function syncDashboardLayout(): void {
    if (disposed || !layout.isConnected) return
    if (layout.hasAttribute('data-city-only')) {
      world?.shell.setLabelTopInset(0)
      return
    }
    // Measure only when a header/drawer changes, never inside the render loop.
    const headerBottom = Math.max(
      topbar.getBoundingClientRect().bottom,
      detached(topCluster) ? 0 : viewActions.getBoundingClientRect().bottom,
    )
    const shelfTop = Math.ceil(headerBottom + 8)
    layout.style.setProperty('--tidb-shelf-top', shelfTop + 'px')
    const shelf = layout.querySelector<HTMLElement>('.tidb-panel-shelf')
    const top = shelf && !shelf.hidden ? Math.ceil(shelf.getBoundingClientRect().bottom + 6) : shelfTop
    layout.style.setProperty('--tidb-dashboard-top', top + 'px')
    const dashboardBox = dashboard.root.getBoundingClientRect()
    const contentTop = detached(dashboard.root) ? top : Math.ceil(top + dashboardBox.height + 8)
    layout.style.setProperty('--tidb-content-top', contentTop + 'px')
    const padBottom = detached(movementPad.root) ? 0 : movementPad.root.getBoundingClientRect().bottom
    layout.style.setProperty('--tidb-pad-bottom', Math.ceil(padBottom) + 'px')
    const dockTop = world && !detached(traceDock.root)
      ? traceDock.root.getBoundingClientRect().top : window.innerHeight - 16
    layout.style.setProperty('--tidb-dock-top', Math.floor(dockTop) + 'px')
    const drawerHeight = Math.max(80, Math.floor(dockTop - dashboardBox.bottom - 16))
    layout.style.setProperty('--tidb-dashboard-drawer-height', drawerHeight + 'px')
    const metricsBox = dashboard.root.querySelector<HTMLElement>('[data-dashboard-metrics]')
      ?.getBoundingClientRect()
    const explanationBox = dashboard.root.querySelector<HTMLElement>('[data-dashboard-help][open] .tidb-dashboard__explanation')
      ?.getBoundingClientRect()
    const labelInset = detached(dashboard.root) ? contentTop
      : window.innerWidth <= 700 && explanationBox
      ? explanationBox.bottom + 4
      : window.innerWidth <= 700 && dashboard.expanded && metricsBox
      ? metricsBox.bottom + 4
      : contentTop
    world?.shell.setLabelTopInset(Math.max(0, labelInset - worldHost.getBoundingClientRect().top))
  }
  const dashboardLayoutObserver = new ResizeObserver(syncDashboardLayout)
  dashboardLayoutObserver.observe(topbar)
  dashboardLayoutObserver.observe(viewActions)
  dashboardLayoutObserver.observe(dashboard.root)
  if (world) {
    dashboardLayoutObserver.observe(traceDock.root)
    dashboardLayoutObserver.observe(movementPad.root)
  }
  syncDashboardLayout()

  let last = performance.now()
  let lastStatus = 0
  let labPanelKey = ''
  let suspended = false
  let animationFrame = 0
  const frame = (now: number) => {
    if (disposed || suspended) return
    const deltaSeconds = Math.min(0.25, Math.max(0, (now - last) / 1_000))
    last = now
    simulation.update(deltaSeconds)
    world?.update(simulation.state, currentTrace)
    const playback = world?.shell.flows.playback
    if (playback) {
      traceDock.update(playback, currentTrace)
      syncSurfaceLinks(playback.event?.id ?? null)
      if (layout.dataset.traceState !== playback.phase) layout.dataset.traceState = playback.phase
      const activeEventIds = playback.activeEventIds ?? NO_ACTIVE_TRACE_EVENTS
      const panelKey = [
        String(traceRevision),
        currentTrace === null ? '' : String(currentTrace.events.length),
        playback.event?.id ?? '',
        activeEventIds.join(','),
      ].join('|')
      if (panelKey !== labPanelKey) {
        labPanelKey = panelKey
        const byId = new Map(currentTrace?.events.map((event) => [event.id, event]))
        const activeEvents = activeEventIds
          .map((id) => byId.get(id))
          .filter((event): event is NonNullable<typeof event> => event !== undefined)
        transactionLabPanel.update(
          playback.event?.snapshot?.tiflashMppLab
            ? null
            : playback.event,
          activeEvents,
        )
        lockLabPanel.update(playback.event, activeEvents)
        raftLabPanel.update(playback.event, activeEvents)
        protocolLabPanel.update(playback.event, activeEvents)
        gcStorageLabPanel.update(playback.event, activeEvents)
        tiflashMppLabPanel.update(playback.event, activeEvents)
      }
    }

    if (now - lastStatus >= 250) {
      lastStatus = now
      updateDashboard()
      qps.value.textContent = String(simulation.state.controls.qps)
      const latest = simulation.state.lastTrace
      txn.value.textContent =
        playback?.phase === 'playing'
          ? copy[locale].playing
          : playback?.phase === 'paused'
            ? copy[locale].paused
            : latest
              ? latest.outcome === 'committed'
                ? copy[locale].committed
                : latest.outcome === 'rolled_back'
                  ? copy[locale].rolledBack
                  : latest.outcome === 'succeeded'
                    ? copy[locale].succeeded
                    : copy[locale].failed
              : copy[locale].none
      regions.value.textContent = String(simulation.state.regions.length)
      trace.value.textContent =
        playback &&
        (
          playback.phase === 'playing' ||
          playback.phase === 'holding' ||
          playback.phase === 'paused'
        )
          ? `${playback.currentIndex + 1}/${playback.total}`
          : latest?.scenarioId === 'commit-protocols'
            ? copy[locale].protocolSummary
            : latest?.protocol
              ? copy[locale].protocol[latest.protocol]
              : copy[locale].none
    }
    animationFrame = requestAnimationFrame(frame)
  }
  animationFrame = requestAnimationFrame(frame)

  const themeObserver = new MutationObserver(() => {
    world?.setTheme(document.documentElement.dataset.theme === 'day' ? 'day' : 'night')
    world?.setAppearance(document.documentElement.dataset.appearance === 'classic' ? 'classic' : 'tidb')
    navigation.syncTheme()
    navigation.syncAppearance()
    surfaceLinkKey = ''
    syncSurfaceLinks(world?.shell.flows.playback.event?.id ?? null)
  })
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme', 'data-appearance'],
  })

  const setTheme = (theme: Theme) => {
    applyTheme(theme)
  }

  const reset = () => {
    simulation.reset()
    guidedScenario = null
    cityUi.syncControls()
    dashboardMetrics.reset()
    updateDashboard()
    currentTrace = null
    activeLab = null
    layout.dataset.activeLab = 'none'
    setInspect(false)
    transactionLabPanel.update(null)
    lockLabPanel.update(null)
    raftLabPanel.update(null)
    protocolLabPanel.update(null)
    gcStorageLabPanel.update(null)
    tiflashMppLabPanel.update(null)
    syncSurfaceLinks(null)
    world?.update(simulation.state, null)
  }
  const publicModel: TiDBSimulationApi = {
    get scenarioStartState() {
      return deepFreezeSnapshot(simulation.scenarioStartState)
    },
    get state(): TiCityState {
      return deepFreezeSnapshot(structuredClone(simulation.state))
    },
    update: (deltaSeconds) => {
      simulation.update(deltaSeconds)
      updateDashboard()
    },
    setControl,
    runScenario,
    submitSql,
    requestTrace(request: TraceRequest) {
      updateDashboard()
      const receipt = simulation.requestTrace(request)
      applyReceipt(receipt)
      return receipt
    },
    setPlayback,
    reset,
  }

  window.TICITY = {
    model: publicModel,
    world,
    get trace() {
      return currentTrace
    },
    runScenario,
    submitSql,
    setControl(key, value) {
      setControl(key, value)
    },
    setView,
    setTheme,
    setAppearance: applyAppearance,
    setInspect,
    reset,
  }

  let mutedBeforeCache = false
  const onPageShow = (event: PageTransitionEvent) => {
    if (!event.persisted || disposed || !suspended) return
    suspended = false
    last = performance.now()
    syncDashboardLayout()
    world?.shell.resize()
    world?.shell.audio.setMuted(mutedBeforeCache)
    world?.shell.start()
    animationFrame = requestAnimationFrame(frame)
  }
  const onPageHide = (event: PageTransitionEvent) => {
    cancelAnimationFrame(animationFrame)
    if (event.persisted) {
      if (suspended) return
      mutedBeforeCache = world?.shell.audio.muted ?? false
      // Back/forward cache keeps this document and its original listeners.
      suspended = true
      movementPad.release()
      world?.shell.stop()
      world?.shell.audio.setMuted(true)
      return
    }
    disposed = true
    window.removeEventListener('pageshow', onPageShow)
    window.removeEventListener('pagehide', onPageHide)
    themeObserver.disconnect()
    dashboardLayoutObserver.disconnect()
    metropolis?.dispose()
    panels?.dispose()
    compactDashboard.removeEventListener('change', onCompactDashboardChange)
    dashboard.dispose()
    cityUi.dispose()
    traceDock.dispose()
    transactionLabPanel.dispose()
    lockLabPanel.dispose()
    raftLabPanel.dispose()
    protocolLabPanel.dispose()
    gcStorageLabPanel.dispose()
    tiflashMppLabPanel.dispose()
    movementPad.dispose()
    world?.dispose()
  }
  window.addEventListener('pageshow', onPageShow)
  window.addEventListener('pagehide', onPageHide)

  const skip = document.querySelector<HTMLElement>('.skip-link')
  if (skip) skip.textContent = copy[locale].skip
  document.body.dataset.ready = 'true'
}

try {
  boot()
} catch (error) {
  console.error(error)
  document.body.dataset.ready = 'error'
  const app = document.querySelector<HTMLElement>('#city-app')
  if (app) {
    const locale: Locale = document.documentElement.lang === 'en' ? 'en' : 'ja'
    app.textContent = copy[locale].startupError
  }
}
