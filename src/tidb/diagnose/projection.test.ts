// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest'
import { installTestDom } from '../../../test/dom'
import { createTiDBSimulation } from '../model'
import type { ScenarioId } from '../model/types'
import { resolveDiagnoseCursor } from './cursor'
import { mountDiagnose, projectDiagnostics, type DiagnoseSection } from './index'
import { diagnosticSnapshotAt, isActivePhase } from './projection'

function scenario(id: ScenarioId) {
  const simulation = createTiDBSimulation({ seed: 425 })
  const { events } = simulation.runScenario(id)
  const snapshot = (eventNumber: number | null) => diagnosticSnapshotAt(
    resolveDiagnoseCursor(events, eventNumber === null ? null : events[eventNumber - 1].id),
    simulation.scenarioStartState,
    simulation.state,
  )
  const rows = (eventNumber: number | null, section: DiagnoseSection) =>
    projectDiagnostics(snapshot(eventNumber)).find((row) => row.id === section)!.rows
  return { events, rows, snapshot }
}

describe('Diagnose event-time projection', () => {
  it('uses the prepared scenario start for a snapshotless cursor, including the hot Region', () => {
    const { rows } = scenario('hotspot-split')
    expect(rows(1, 'regions')).toHaveLength(36)
    expect(rows(1, 'transactions')).toEqual([])
    expect(rows(1, 'hot-regions')[0]).toMatchObject({ id: '35', hotScore: '100' })
    expect(rows(null, 'regions')).toHaveLength(37)
    expect(rows(null, 'transactions')[0].phase).toBe('committed')
    const conflict = scenario('optimistic-conflict')
    expect(conflict.rows(1, 'transactions')).toEqual([])
    expect(conflict.rows(null, 'transactions')[0].phase).toBe('rolled_back')
  })

  it('changes cluster and Region health at the failure, including the interval without a leader', () => {
    const { rows } = scenario('tikv-failover')
    for (const n of [1, 6, 7, 17]) {
      const health = n < 7 ? 'up' : 'down'
      expect(rows(n, 'cluster').find((node) => node.id === 'tikv-1')?.status).toBe(health)
      expect(rows(n, 'raft-peers').find((peer) => peer.store === 'tikv-1')?.peerHealth).toBe(health)
      const regions = rows(n, 'regions')
      expect(regions.every((row) => row.health === (n < 7 ? 'healthy' : 'degraded'))).toBe(true)
      expect(regions[0].leader).toBe(n < 7 ? 'tikv-1' : n === 7 ? '—' : 'tikv-2')
    }
  })

  it('uses published safe points and actual filtered counts for every GC event', () => {
    const { rows, events } = scenario('gc-safe-point')
    for (const [index, event] of events.entries()) {
      const gc = event.snapshot!.gcLab!
      expect(rows(index + 1, 'gc')[0]).toMatchObject({
        safePoint: String(gc.safePoint.published),
        collectedVersions: String(gc.storage.filteredVersionCount + gc.storage.gcKeyDeletedVersionCount),
        backlog: '—',
      })
    }
    expect(rows(1, 'gc')[0]).toMatchObject({ safePoint: '1000000000', collectedVersions: '0' })
    expect(rows(null, 'gc')[0]).toMatchObject({ safePoint: '1000220000', collectedVersions: '6' })
  })

  it('counts active client work through primary commit, excluding background cleanup', () => {
    const { events, snapshot, rows } = scenario('cross-region-transaction')
    expect(rows(1, 'hot-regions')).toEqual([])
    expect(rows(1, 'gc')[0].backlog).toBe('0')
    const dom = installTestDom()
    const root = dom.mount('diagnose')
    for (const n of [5, 6, 9, 21, 22, 36]) {
      mountDiagnose(root as unknown as HTMLElement, { locale: 'en', snapshot: snapshot(n) })
      const metric = root.querySelector('[data-summary-metric="transactions"]')
      expect(metric?.textContent).toContain(n === 36 ? '0 active' : '1 active')
    }
    for (const event of events) {
      const transaction = event.snapshot?.transaction
      if (transaction) expect(isActivePhase(transaction.stage)).toBe(!transaction.clientResponded)
    }
    expect(isActivePhase('constructor')).toBe(false)
  })

  it('keeps unfinished protocol lanes and their applied indexes at the selected event', () => {
    const { rows } = scenario('commit-protocols')
    expect(rows(1, 'transactions')).toEqual([])
    expect(rows(68, 'transactions')).toHaveLength(3)
    const regions = rows(68, 'regions')
    expect(regions[27].appliedIndex).toBe('2')
    expect(regions[28].appliedIndex).toBe('1')
    expect(rows(75, 'regions')[28].appliedIndex).toBe('2')
  })
})
