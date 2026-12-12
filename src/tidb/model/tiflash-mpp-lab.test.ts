/*
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest'

import {
  createTiDBSimulation,
  createTiFlashMppLabState,
  isTiFlashMppLabDelta,
  reduceTiFlashMppLabState,
  TIDB_MODEL_VERSION,
} from './index'
import type {
  TraceEvent,
  TraceReceipt,
  TraceTiFlashMppLabSnapshot,
} from './types'

function run(seed = 2026): {
  receipt: TraceReceipt
  resolvedTs: number
} {
  const simulation = createTiDBSimulation({ seed })
  const receipt = simulation.runScenario('tiflash-mpp')
  return {
    receipt,
    resolvedTs: simulation.state.tiflash.resolvedTs,
  }
}

function finalLab(receipt: TraceReceipt): TraceTiFlashMppLabSnapshot {
  const lab = receipt.events.at(-1)?.snapshot?.tiflashMppLab
  if (!lab) throw new Error('Missing final TiFlash/MPP Lab snapshot.')
  return lab
}

function event(
  receipt: TraceReceipt,
  kind: string,
  regionId?: number,
): TraceEvent {
  const found = receipt.events.find((candidate) =>
    candidate.kind === kind &&
    (regionId === undefined || candidate.regionId === regionId))
  if (!found) {
    throw new Error(`Missing ${kind}${regionId === undefined ? '' : ` Region ${regionId}`}.`)
  }
  return found
}

describe('model-10 TiFlash learner and MPP vertical slice', () => {
  it('is deterministic, bounded, fully snapshotted, and versioned', () => {
    const first = run()
    const second = run()

    expect(TIDB_MODEL_VERSION).toBe('tidb-v8.5-model-10')
    expect(first).toEqual(second)
    expect(first.receipt.succeeded).toBe(true)
    expect(first.receipt.events).toHaveLength(57)
    expect(first.receipt.events.length).toBeLessThanOrEqual(57)
    expect(first.receipt.events.map((candidate, index) => candidate.id))
      .toEqual(first.receipt.events.map((_, index) =>
        `trace-1-event-${index + 1}`))
    expect(first.receipt.events[36]).toMatchObject({
      id: 'trace-1-event-37',
      kind: 'tiflash_learner_applied_advance',
      regionId: 26,
    })

    for (const candidate of first.receipt.events) {
      expect(candidate.snapshot?.tiflashMppLab, candidate.kind).toBeDefined()
      expect(candidate.deltas?.length, candidate.kind).toBeGreaterThan(0)
      expect(candidate.deltas?.every(isTiFlashMppLabDelta), candidate.kind)
        .toBe(true)
    }
  })

  it('publishes exact v8.5.0 pins and the fixed task/tunnel fixture', () => {
    const lab = finalLab(run().receipt)

    expect(lab.pins).toEqual({
      tiflash: '6e12ba23c70f358f2ffbee837feac24118a3e988',
      tiflashProxy: 'b877a976997acb7c552db970c01546b4e82bce18',
      tidb: 'd13e52ed6e22cc5789bed7c64c861578cd2ed55b',
      tikv: 'a2c58c94f89cbb410e66d8f85c236308d6fc64f0',
      pd: 'd190c0e9082de46128b756f93b1291768dda645a',
      clientGo: '006dfb024c26859f2e3757172296d84ef36ff585',
    })
    expect(lab.learners.map((learner) => learner.regionId)).toEqual([24, 25, 26])
    expect(lab.learners.every((learner) =>
      learner.role === 'learner' && !learner.voter)).toBe(true)
    expect(lab.stores).toHaveLength(2)
    expect(lab.fragments).toHaveLength(2)
    expect(lab.tasks).toHaveLength(4)
    expect(lab.tasks.every((task) => !task.root)).toBe(true)
    expect(lab.tasks.filter((task) => task.feedsTiDBRoot)).toHaveLength(2)
    expect(lab.tunnels).toHaveLength(6)
    expect(lab.tunnels.filter((tunnel) =>
      tunnel.exchangeType === 'hash_partition')).toHaveLength(4)
    expect(lab.tunnels.filter((tunnel) =>
      tunnel.exchangeType === 'pass_through')).toHaveLength(2)
    expect(lab.tunnels.map((tunnel) => tunnel.locality).sort()).toEqual([
      'local',
      'local',
      'remote',
      'remote',
      'root',
      'root',
    ])
    expect(lab.result).toMatchObject({
      taskId: 'tidb-root',
      rootStreamCount: 2,
      stage: 'client_complete',
      clientComplete: true,
    })
  })

  it('plans task links before dispatch and registers server tunnels during prepare', () => {
    const receipt = run().receipt
    const planned = event(receipt, 'tiflash_mpp_tunnels_planned')
    const dispatched = event(receipt, 'tiflash_mpp_dispatch_batch')
    const prepared = event(receipt, 'tiflash_mpp_tasks_prepared')
    const plannedLab = planned.snapshot!.tiflashMppLab!
    const dispatchedLab = dispatched.snapshot!.tiflashMppLab!
    const preparedLab = prepared.snapshot!.tiflashMppLab!

    expect(plannedLab.tasks.every((task) => task.stage === 'built')).toBe(true)
    expect(plannedLab.tunnels).toHaveLength(6)
    expect(plannedLab.tunnels.every((tunnel) => tunnel.status === 'planned')).toBe(true)
    expect(dispatched.dependsOn).toEqual([planned.id])
    expect(dispatchedLab.tasks.every((task) => task.stage === 'dispatched')).toBe(true)
    expect(dispatchedLab.tunnels.every((tunnel) => tunnel.status === 'planned')).toBe(true)
    expect(prepared.dependsOn).toEqual([dispatched.id])
    expect(preparedLab.tasks.every((task) => task.stage === 'prepared')).toBe(true)
    expect(preparedLab.tunnels.every((tunnel) => tunnel.status === 'registered')).toBe(true)
    expect(prepared.deltas?.[0]).toEqual({
      kind: 'tiflash_mpp_tunnels_register',
      tunnelCount: 6,
    })

    expect(() => reduceTiFlashMppLabState(plannedLab, {
      kind: 'tiflash_mpp_tunnels_register',
      tunnelCount: 6,
    })).toThrow(/after every fixture task is dispatched/)
    expect(() => reduceTiFlashMppLabState(dispatchedLab, {
      kind: 'tiflash_mpp_task_stage',
      taskId: 'task-scan-1',
      from: 'dispatched',
      to: 'prepared',
    })).toThrow(/registered server tunnels/)
    expect(() => reduceTiFlashMppLabState(preparedLab, {
      kind: 'tiflash_mpp_tunnels_register',
      tunnelCount: 6,
    })).toThrow(/register once/)
  })

  it('keeps scalar aggregates out of the fixed grouped MPP Lab', () => {
    const simulation = createTiDBSimulation({ seed: 2026 })
    simulation.runScenario('tiflash-mpp')
    const scalar = simulation.submitSql('SELECT COUNT(*) FROM events')

    expect(scalar.analysis.aggregateShape).toBe('scalar')
    expect(scalar.receipt?.succeeded).toBe(true)
    expect(scalar.receipt?.events.every((candidate) =>
      candidate.snapshot?.tiflashMppLab === undefined)).toBe(true)
    expect(scalar.receipt?.events.some((candidate) =>
      candidate.kind === 'tiflash_mpp_query_received')).toBe(false)
  })

  it('gates a compact TiFlash read after dispatch without mutating replication progress', () => {
    const simulation = createTiDBSimulation({ seed: 2026 })
    simulation.setControl('qps', 0)
    simulation.setControl('tiflashLagSeconds', 2)
    simulation.submitSql('INSERT INTO events (id, account_id) VALUES (1, 7)')
    const before = {
      resolvedTs: simulation.state.tiflash.resolvedTs,
      pendingVersions: simulation.state.tiflash.pendingVersions,
    }
    const receipt = simulation.submitSql('SELECT COUNT(*) FROM events').receipt!
    const dispatched = event(receipt, 'mpp_dispatch')
    const gated = event(receipt, 'learner_snapshot_gate')

    expect(gated.dependsOn).toEqual([dispatched.id])
    expect(gated.atMs).toBeGreaterThanOrEqual(dispatched.atMs + dispatched.durationMs)
    expect(gated.source).toBe('tiflash-1')
    expect(gated.target).toBe('tiflash-1')
    expect(gated.metadata).toMatchObject({
      correctnessScope: 'per_region',
      regionCount: 3,
      nodeGlobalResolvedTsAdvanced: false,
    })
    expect(simulation.state.tiflash).toMatchObject(before)
  })

  it('uses self safe-ts only for Region 24 and ReadIndex plus apply for 25/26', () => {
    const receipt = run().receipt
    const lab = finalLab(receipt)
    const byRegion = new Map(lab.learners.map((learner) =>
      [learner.regionId, learner]))
    const firstLab = receipt.events[0]?.snapshot?.tiflashMppLab
    const safeTsObserved = event(
      receipt,
      'tiflash_safe_ts_read_state_update',
    )
    const safeTsObservedIndex = receipt.events.indexOf(safeTsObserved)
    const beforeSafeTsObservation =
      receipt.events[safeTsObservedIndex - 1]?.snapshot?.tiflashMppLab
    const safeTsProjection = (snapshot: TraceTiFlashMppLabSnapshot) =>
      snapshot.learners.map((learner) => ({
        regionId: learner.regionId,
        leaderSafeTs: learner.leaderSafeTs,
        selfSafeTs: learner.selfSafeTs,
        safeTsLagBucket: learner.safeTsLagBucket,
      }))

    expect(firstLab).toBeDefined()
    expect(beforeSafeTsObservation).toBeDefined()
    expect(firstLab?.learners.find((learner) =>
      learner.regionId === 24)).toMatchObject({
      leaderSafeTs: receipt.startTs,
      selfSafeTs: receipt.startTs,
      safeTsLagBucket: 'none',
    })
    expect(firstLab?.learners.filter((learner) =>
      learner.regionId !== 24).every((learner) =>
      learner.selfSafeTs < (receipt.startTs ?? 0))).toBe(true)
    expect(safeTsProjection(safeTsObserved.snapshot!.tiflashMppLab!))
      .toEqual(safeTsProjection(beforeSafeTsObservation!))
    expect(safeTsObserved.deltas).toHaveLength(3)
    expect(safeTsObserved.deltas?.every((delta) =>
      delta.kind === 'tiflash_mpp_safe_ts_observed')).toBe(true)
    expect(safeTsObserved.metadata).toMatchObject({
      observationOnly: true,
      stateMutation: false,
    })

    expect(byRegion.get(24)).toMatchObject({
      readIndexSkipped: true,
      requiredReadIndex: null,
      gateReason: 'self_safe_ts',
      readGate: 'validated',
      learnerAppliedIndex: 241,
    })
    expect(byRegion.get(25)).toMatchObject({
      readIndexSkipped: false,
      requiredReadIndex: 251,
      gateReason: 'read_index_applied',
      readGate: 'validated',
      learnerAppliedIndex: 251,
    })
    expect(byRegion.get(26)).toMatchObject({
      readIndexSkipped: false,
      requiredReadIndex: 261,
      gateReason: 'read_index_applied',
      readGate: 'validated',
      learnerAppliedIndex: 261,
    })

    for (const regionId of [25, 26]) {
      const waiting = event(receipt, 'tiflash_learner_wait_applied', regionId)
      const applied = event(receipt, 'tiflash_learner_applied_advance', regionId)
      const ready = event(
        receipt,
        'tiflash_snapshot_gate_ready_read_index',
        regionId,
      )
      expect(applied.dependsOn).toContain(
        event(receipt, 'tiflash_dm_committed_flush', regionId).id,
      )
      expect(applied.atMs).toBeGreaterThanOrEqual(
        waiting.atMs + waiting.durationMs,
      )
      expect(ready.dependsOn).toContain(applied.id)
      expect(ready.snapshot?.tiflashMppLab?.learners.find((learner) =>
        learner.regionId === regionId)?.learnerAppliedIndex)
        .toBe(regionId === 25 ? 251 : 261)
    }

    for (const [
      regionId,
      learnerStoreId,
      leaderStoreId,
    ] of [
      [25, 'tiflash-2', 'tikv-2'],
      [26, 'tiflash-1', 'tikv-3'],
    ] as const) {
      expect(event(
        receipt,
        'tiflash_read_index_requested',
        regionId,
      )).toMatchObject({
        source: learnerStoreId,
        target: leaderStoreId,
      })
      expect(event(
        receipt,
        'tiflash_read_index_returned',
        regionId,
      )).toMatchObject({
        source: leaderStoreId,
        target: learnerStoreId,
      })
    }

    const scanStart = event(receipt, 'tiflash_dm_snapshot_scans_started')
    const lockCheck = event(receipt, 'tiflash_mvcc_lock_checks_complete')
    expect(scanStart.dependsOn).toEqual([lockCheck.id])
  })

  it('treats safe-ts deltas as repeatable observations of existing state', () => {
    const initial = createTiFlashMppLabState(1_000_000_001)
    const learner = initial.learners.find((candidate) =>
      candidate.regionId === 24)!
    const observation = {
      kind: 'tiflash_mpp_safe_ts_observed',
      regionId: learner.regionId,
      leaderSafeTs: learner.leaderSafeTs,
      selfSafeTs: learner.selfSafeTs,
      lagBucket: learner.safeTsLagBucket,
    } as const

    const once = reduceTiFlashMppLabState(initial, observation)
    const twice = reduceTiFlashMppLabState(once, observation)

    expect(once).toEqual(initial)
    expect(twice).toEqual(once)
    expect(() => reduceTiFlashMppLabState(initial, {
      ...observation,
      selfSafeTs: observation.selfSafeTs - 1,
      lagBucket: 'about_2s',
    })).toThrow(/cannot mutate/)
  })

  it('keeps persistent learner replication distinct from ephemeral exchange', () => {
    const receipt = run().receipt
    const exchangeEvents = receipt.events.filter((candidate) =>
      candidate.deltas?.some((delta) =>
        delta.kind === 'tiflash_mpp_tunnel_data'))
    const replicationEvents = receipt.events.filter((candidate) =>
      candidate.deltas?.some((delta) =>
        delta.kind.startsWith('tiflash_replica_')))

    expect(exchangeEvents.length).toBeGreaterThan(0)
    expect(replicationEvents.length).toBeGreaterThan(0)
    expect(exchangeEvents.every((candidate) =>
      candidate.deltas?.every((delta) =>
        !delta.kind.startsWith('tiflash_replica_')))).toBe(true)
    expect(replicationEvents.every((candidate) =>
      candidate.deltas?.every((delta) =>
        delta.kind.startsWith('tiflash_replica_')))).toBe(true)

    const appliedDuringExchange = exchangeEvents.map((candidate) =>
      candidate.snapshot?.tiflashMppLab?.learners.map((learner) =>
        learner.learnerAppliedIndex))
    expect(appliedDuringExchange.every((indexes) =>
      JSON.stringify(indexes) === JSON.stringify([241, 251, 261]))).toBe(true)
    expect(finalLab(receipt).tunnels.every((tunnel) =>
      tunnel.persistence === 'ephemeral_query_blocks')).toBe(true)
  })

  it('forms an acyclic time-valid event DAG', () => {
    const receipt = run().receipt
    const byId = new Map(receipt.events.map((candidate) =>
      [candidate.id, candidate]))
    const visiting = new Set<string>()
    const visited = new Set<string>()

    const visit = (candidate: TraceEvent): void => {
      expect(visiting.has(candidate.id), `cycle at ${candidate.id}`).toBe(false)
      if (visited.has(candidate.id)) return
      visiting.add(candidate.id)
      for (const dependencyId of candidate.dependsOn ?? []) {
        const dependency = byId.get(dependencyId)
        expect(dependency, `${candidate.id} -> ${dependencyId}`).toBeDefined()
        if (!dependency) continue
        expect(candidate.atMs).toBeGreaterThanOrEqual(
          dependency.atMs + dependency.durationMs,
        )
        visit(dependency)
      }
      visiting.delete(candidate.id)
      visited.add(candidate.id)
    }

    for (const candidate of receipt.events) visit(candidate)
    expect(visited.size).toBe(receipt.events.length)
  })

  it('deep-freezes snapshots and deltas and retains aggregate synthetic data only', () => {
    const { receipt, resolvedTs } = run()
    const lab = finalLab(receipt)

    for (const candidate of receipt.events) {
      expect(Object.isFrozen(candidate)).toBe(true)
      expect(Object.isFrozen(candidate.snapshot)).toBe(true)
      expect(Object.isFrozen(candidate.snapshot?.tiflashMppLab)).toBe(true)
      expect(Object.isFrozen(candidate.deltas)).toBe(true)
      expect(candidate.deltas?.every(Object.isFrozen)).toBe(true)
    }
    expect(Object.isFrozen(lab.pins)).toBe(true)
    expect(Object.isFrozen(lab.configuration)).toBe(true)
    expect(Object.isFrozen(lab.stores)).toBe(true)
    expect(Object.isFrozen(lab.stores[0]?.regionIds)).toBe(true)
    expect(Object.isFrozen(lab.learners)).toBe(true)
    expect(Object.isFrozen(lab.fragments[0]?.operatorTokens)).toBe(true)
    expect(Object.isFrozen(lab.tasks[0]?.regionIds)).toBe(true)
    expect(Object.isFrozen(lab.tunnels)).toBe(true)
    expect(Object.isFrozen(lab.result)).toBe(true)
    expect(Object.isFrozen(lab.retry)).toBe(true)

    const serialized = JSON.stringify(receipt.events)
    expect(serialized).not.toMatch(
      /\bSELECT\b|\bINSERT\b|account_id|balance|encoded_key/i,
    )
    expect(serialized).not.toContain('events GROUP BY')
    expect(lab.configuration.representation).toBe('aggregate_counts_only')
    expect(lab.retry).toEqual({
      retryCount: 0,
      fallbackToTiKV: false,
      failureCode: null,
    })
    expect(lab.configuration.staleRead).toBe(false)
    expect(resolvedTs).toBeLessThan(receipt.startTs ?? Number.MAX_SAFE_INTEGER)
  })

  it('rejects invalid readiness, replication, and topology transitions', () => {
    const initial = createTiFlashMppLabState()

    expect(() => reduceTiFlashMppLabState(initial, {
      kind: 'tiflash_replica_applied_advance',
      regionId: 25,
      from: 250,
      to: 251,
    })).toThrow(/DeltaMerge flush/)

    expect(() => reduceTiFlashMppLabState(initial, {
      kind: 'tiflash_mpp_tasks_build',
      taskCount: 4,
    })).toThrow(/scheduling/)

    const query = reduceTiFlashMppLabState(initial, {
      kind: 'tiflash_mpp_query_received',
      queryToken: 'query-mpp-1',
      queryClass: 'grouped_aggregate',
    })
    const withTs = reduceTiFlashMppLabState(query, {
      kind: 'tiflash_mpp_snapshot_tso',
      timestamp: 1_000_000_001,
    })
    expect(() => reduceTiFlashMppLabState(withTs, {
      kind: 'tiflash_mpp_snapshot_gate',
      regionId: 25,
      action: 'ready_read_index',
    })).toThrow(/gate action|before learner apply/)
  })
})
