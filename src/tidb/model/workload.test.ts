/*
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest'

import { createTiDBSimulation } from './simulation'
import { INITIAL_REGION_COUNT, KEYSPACE_END } from './topology'
import { MAX_VERSION_BATCHES, VersionQueue } from './version-queue'

const eventWrite = 'DELETE FROM events WHERE id = 9'
const updateAccount = 'UPDATE accounts SET balance = 1 WHERE id = 7'

describe('background work', () => {
  it('commits one split admin entry and queues only the committed mutations', () => {
    const sim = createTiDBSimulation()
    sim.setControl('qps', 1_000)
    sim.setControl('writeRatio', 1)
    sim.setControl('keyDistribution', 'sequential')
    sim.setControl('regionSplitThresholdMiB', 32)
    sim.update(1)

    const { metrics, regions, tiflash, tso } = sim.state
    expect(metrics).toMatchObject({ commits: 1_000, regionSplits: 1, raftEntries: 1_001 })
    expect(regions).toHaveLength(INITIAL_REGION_COUNT + 1)
    const [lower, upper] = regions.slice(-2)
    expect(lower).toMatchObject({ id: 36, epoch: 2, tiflashReplica: true, commitIndex: 34 })
    expect(upper).toMatchObject({ id: 35, epoch: 2, startKey: lower.endKey, endKey: KEYSPACE_END })
    expect(lower.sizeMiB + upper.sizeMiB).toBeCloseTo(42.5)
    expect(upper.appliedIndex).toBe(1_001)
    expect(upper.peers.every((peer) => peer.appliedIndex === upper.appliedIndex)).toBe(true)
    expect(tiflash.pendingVersions).toBe(1_000)
    expect(tiflash.targetTs).toBe(tso.lastAllocated)
    expect(tiflash.lagSeconds).toBeCloseTo(1 - 1 / 30)
    expect(sim.state.gc.backlog).toBe(1_000)
    sim.setControl('qps', 0)
    sim.update(1.5)
    expect(tiflash).toMatchObject({ pendingVersions: 0, lagSeconds: 0, resolvedTs: tiflash.targetTs })
  })

  it('replicates the learner range only and applies zero-delay writes in the same tick', () => {
    const sim = createTiDBSimulation()
    sim.setControl('qps', 1_000)
    sim.setControl('writeRatio', 1)
    sim.update(1)
    const { regions, tiflash } = sim.state
    const replicated = regions.reduce((sum, region) =>
      sum + (region.tiflashReplica ? region.commitIndex : 0), 0)
    expect(replicated).toBeGreaterThan(0)
    expect(replicated).toBeLessThan(1_000)
    expect(tiflash.pendingVersions).toBe(replicated)
    sim.setControl('qps', 0)
    sim.update(2)
    const before = tiflash.resolvedTs
    sim.setControl('tiflashLagSeconds', 0)
    sim.setControl('qps', 1_000)
    sim.update(1 / 30)
    expect(tiflash.resolvedTs).toBeGreaterThan(before)
    expect(tiflash).toMatchObject({ pendingVersions: 0, resolvedTs: tiflash.targetTs })
  })

  it('accounts for one QPS over 30 steps and never splits or replicates a failed write', () => {
    const sim = createTiDBSimulation()
    sim.setControl('qps', 1)
    sim.setControl('writeRatio', 1)
    sim.setControl('keyDistribution', 'sequential')
    sim.setControl('regionSplitThresholdMiB', 8)
    for (const peer of sim.state.regions[35].peers.slice(1)) peer.healthy = false
    for (let tick = 0; tick < 29; tick++) sim.update(1 / 30)
    expect(sim.state.metrics.statements).toBe(0)
    sim.update(1 / 30)
    expect(sim.state.metrics).toMatchObject({ statements: 1, commits: 0, rollbacks: 1, regionSplits: 0 })
    expect(sim.state.tiflash.pendingVersions).toBe(0)
    expect(sim.state.gc.backlog).toBe(0)
  })

  it('limits split proposals to one per step and bounds the live logical topology', () => {
    const sim = createTiDBSimulation()
    sim.setControl('qps', 300)
    sim.setControl('writeRatio', 1)
    sim.setControl('regionSplitThresholdMiB', 8)
    for (const region of sim.state.regions) region.sizeMiB = 1_024
    sim.update(1 / 30)
    expect(sim.state.metrics.regionSplits).toBe(1)
    sim.update(20)
    const { regions, metrics } = sim.state
    expect(regions).toHaveLength(512)
    expect(new Set(regions.map((region) => region.id)).size).toBe(regions.length)
    expect(regions[0].startKey).toBe(0)
    expect(regions.at(-1)?.endKey).toBe(KEYSPACE_END)
    expect(regions.slice(1).every((region, i) => region.startKey === regions[i].endKey)).toBe(true)
    expect(metrics.raftEntries).toBe(metrics.commits + metrics.regionSplits)
  })
})

describe('bounded live TiFlash and GC progress', () => {
  it('coalesces a paused burst into one deadline and drains every version on resume', () => {
    const queue = new VersionQueue()
    const sim = createTiDBSimulation()
    sim.setControl('qps', 0)
    sim.setControl('paused', true)
    for (let i = 0; i < 2_000; i++) {
      const write = sim.submitSql(eventWrite).receipt!
      queue.enqueue(0, 1.5, write.commitTs!, 1)
    }
    const { tiflash } = sim.state
    expect(queue.length).toBe(1)
    expect(queue.oldest).toMatchObject({ versions: 2_000, ts: tiflash.targetTs })
    expect(tiflash.pendingVersions).toBe(2_000)
    sim.setControl('paused', false)
    sim.update(2)
    expect(tiflash).toMatchObject({ pendingVersions: 0, lagSeconds: 0, resolvedTs: tiflash.targetTs })
  })

  it('excludes idle time from lag and applies batches FIFO even if lag decreases', () => {
    const sim = createTiDBSimulation()
    sim.setControl('qps', 0)
    sim.update(120)
    const first = sim.submitSql(eventWrite).receipt!
    sim.update(0.1)
    const { tiflash } = sim.state
    expect(tiflash.lagSeconds).toBeCloseTo(0.1)
    sim.setControl('tiflashLagSeconds', 2)
    sim.submitSql(eventWrite)
    sim.setControl('tiflashLagSeconds', 0)
    sim.submitSql(eventWrite)
    expect(tiflash.pendingVersions).toBe(3)
    sim.update(1.4)
    expect(tiflash).toMatchObject({ pendingVersions: 2, resolvedTs: first.commitTs })
    expect(tiflash.lagSeconds).toBeCloseTo(1.4)
    sim.update(0.6)
    expect(tiflash).toMatchObject({ pendingVersions: 0, lagSeconds: 0, resolvedTs: tiflash.targetTs })
  })

  it('preserves deadlines shorter than a picosecond on custom model clocks', () => {
    const sim = createTiDBSimulation({ fixedStepSeconds: 1e-13 })
    sim.setControl('qps', 0)
    sim.setControl('tiflashLagSeconds', 2e-13)
    sim.submitSql(eventWrite)
    sim.update(1e-13)
    expect(sim.state.tiflash.pendingVersions).toBe(1)
    sim.update(1e-13)
    expect(sim.state.tiflash.pendingVersions).toBe(0)
  })

  it('bounds distinct deadlines without early application, count loss or head starvation', () => {
    const queue = new VersionQueue()
    const count = 5 * MAX_VERSION_BATCHES
    let peak = 0
    for (let index = 1; index <= count; index++) {
      queue.enqueue(index, index + 5, index, 1)
      peak = Math.max(peak, queue.length)
    }
    expect(peak).toBeLessThanOrEqual(MAX_VERSION_BATCHES)
    expect(queue.oldest?.readyAt).toBe(6)
    let applied = 0
    while (queue.oldest) {
      const batch = queue.oldest
      expect(batch.enqueuedAt).toBe(applied + 1)
      applied += batch.versions
      expect(batch.ts).toBe(applied)
      expect(batch.readyAt).toBe(applied + 5)
      queue.removeOldest()
    }
    expect(applied).toBe(count)
  })

  it('waits for replacement commits to pass the safe point before collecting predecessors', () => {
    const sim = createTiDBSimulation()
    sim.setControl('qps', 0)
    sim.update(601)
    const first = sim.submitSql(updateAccount).receipt!
    sim.submitSql(updateAccount)
    sim.update(1 / 30)
    const { gc } = sim.state
    expect(gc.safePoint).toBeLessThan(first.commitTs!)
    expect(gc).toMatchObject({ backlog: 2, obsoleteVersions: 2, collectedVersions: 0 })
    sim.update(1)
    const third = sim.submitSql(updateAccount).receipt!
    sim.update(599)
    expect(gc).toMatchObject({ backlog: 1, obsoleteVersions: 1, collectedVersions: 2 })
    sim.update(1)
    // Exactly 600 seconds later the physical millisecond still precedes the
    // replacement commit's logical timestamp.
    expect(gc.safePoint).toBeLessThan(third.commitTs!)
    expect(gc.backlog).toBe(1)
    sim.update(1 / 30)
    expect(gc).toMatchObject({ backlog: 0, obsoleteVersions: 0, collectedVersions: 3 })
  })

  it('drops private batches when a new isolated scenario resets the clock', () => {
    const sim = createTiDBSimulation()
    sim.submitSql(eventWrite)
    sim.runScenario('point-read')
    sim.setControl('qps', 0)
    sim.update(610)
    expect(sim.state.gc).toMatchObject({ backlog: 0, collectedVersions: 0 })
    expect(sim.state.tiflash).toMatchObject({ pendingVersions: 0, resolvedTs: sim.state.tiflash.targetTs })
  })
})
