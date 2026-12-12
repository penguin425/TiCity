// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest'

import { isGcLabDelta, reduceGcLabState } from './gc-lab'
import { isLockLabDelta, reduceLockLabState } from './lock-lab'
import { isProtocolLabDelta, reduceProtocolLabState } from './protocol-lab'
import { createTiDBSimulation } from './simulation'
import {
  createTiFlashMppLabState,
  isTiFlashMppLabDelta,
  reduceTiFlashMppLabState,
} from './tiflash-mpp-lab'
import type { TraceEvent } from './types'

// Replay just the causal predecessors and target in stable receipt order.
// An independent presentation fence must never be a hidden prerequisite.
function causalBranch(events: readonly TraceEvent[], target: TraceEvent): TraceEvent[] {
  const included = new Set([target.id])
  for (const event of [...events].reverse()) {
    if (!included.has(event.id)) continue
    for (const id of event.dependsOn ?? []) included.add(id)
  }
  const branch = events.filter((event) => included.has(event.id))
  expect(branch.length).toBe(included.size)
  return branch
}

describe('causal prerequisites in detailed receipts', () => {
  it('can return Error 1213 from the lock resolution path alone', () => {
    const { events } = createTiDBSimulation().runScenario('lock-deadlock')
    const error = events.find((event) => event.kind === 'deadlock_error_1213')!
    const branch = causalBranch(events, error)
    const state = branch.slice(1).flatMap((event) => event.deltas ?? [])
      .filter(isLockLabDelta)
      .reduce(reduceLockLabState, branch[0].snapshot!.lockLab!)
    expect(state.deadlock).toMatchObject({ resolution: 'resolved', clientErrorCode: 1213 })
    expect(state).toEqual(error.snapshot!.lockLab)
  })

  it('lets either Region begin a prewrite or Async Commit background dispatch', () => {
    const { events } = createTiDBSimulation().runScenario('commit-protocols')
    const proposals = events.filter((event) => event.deltas?.some((delta) =>
      delta.kind === 'protocol_region_raft' && delta.action === 'propose' &&
      (delta.operation === 'prewrite' || delta.operation === 'commit_async')))
    expect(proposals).toHaveLength(6)
    for (const proposal of proposals) {
      const branch = causalBranch(events, proposal)
      const state = branch.slice(1).flatMap((event) => event.deltas ?? [])
        .filter(isProtocolLabDelta)
        .reduce(reduceProtocolLabState, events[0].snapshot!.protocolLab!)
      const lane = state.lanes.find((lane) =>
        lane.regions.some((region) => region.regionId === proposal.regionId))!
      const region = lane.regions.find((region) => region.regionId === proposal.regionId)!
      expect(lane.stage).toBe(proposal.path === 'background' ? 'background' : 'prewriting')
      expect(region.raft.stage).toBe('proposed')
      const other = lane.regions.find((candidate) => candidate !== region)!
      expect(other.raft.stage).toBe(proposal.path === 'background' ? 'applied' : 'idle')
    }
  })

  it('allows every Store to observe each GC publication without a sibling poll', () => {
    const { events } = createTiDBSimulation().runScenario('gc-safe-point')
    const polls = events.filter((event) => event.kind === 'gc_store_safe_point_detected')
    expect(polls).toHaveLength(6)
    for (const poll of polls) {
      const branch = causalBranch(events, poll)
      const state = branch.slice(1).flatMap((event) => event.deltas ?? [])
        .filter(isGcLabDelta)
        .reduce(reduceGcLabState, events[0].snapshot!.gcLab!)
      expect(state.phase).toBe('tikv_observing')
      expect(state.stores.filter((store) => store.detectedSafePoint === state.safePoint.published)
        .map((store) => store.storeId)).toEqual([poll.target])
    }
  })

  it.each([25, 26])('joins query and independent learner progress in Region %i', (regionId) => {
    const { events, startTs } = createTiDBSimulation().runScenario('tiflash-mpp')
    const eventForRegion = (kind: string) => events.find((event) =>
      event.regionId === regionId && event.kind === kind)!
    const waiting = eventForRegion('tiflash_learner_wait_applied')
    const advanced = eventForRegion('tiflash_learner_applied_advance')
    const ready = eventForRegion('tiflash_snapshot_gate_ready_read_index')
    expect(new Set(ready.dependsOn)).toEqual(new Set([waiting.id, advanced.id]))
    expect(causalBranch(events, advanced)).not.toContain(waiting)
    expect(causalBranch(events, events.at(-1)!)).toContain(ready)

    const lab = causalBranch(events, ready)
      .flatMap((event) => event.deltas ?? [])
      .filter(isTiFlashMppLabDelta)
      .reduce(reduceTiFlashMppLabState, createTiFlashMppLabState(startTs!))
    expect(lab.learners.find((learner) => learner.regionId === regionId))
      .toMatchObject({ readGate: 'ready', gateReason: 'read_index_applied' })
  })
})
