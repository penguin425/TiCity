/*
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest'

import { createTiDBSimulation } from './simulation'
import { analyzeSql } from './sql'
import { createRegions, representativeRegions } from './topology'

const pointRead = analyzeSql('SELECT * FROM accounts WHERE id = 425')
const write = analyzeSql('UPDATE accounts SET balance = balance + 1 WHERE id = 425')

function survivingLeaderWithLaggingFollower() {
  const simulation = createTiDBSimulation({ seed: 425 })
  simulation.runScenario('cross-region-transaction')
  simulation.requestTrace({
    analysis: pointRead,
    scenarioId: 'tikv-failover',
    regionIds: [0],
  })
  const region = simulation.state.regions.find((candidate) => candidate.id === 19)!
  return { simulation, region }
}

describe('Raft voting, routing, and recovery boundaries', () => {
  it.each(['1pc', 'async_commit', '2pc'] as const)(
    'elects before dispatching an optimistic %s write after a Store outage',
    (protocol) => {
      const simulation = createTiDBSimulation({ seed: 425 })
      simulation.runScenario('tikv-failover')
      simulation.setControl('transactionMode', 'optimistic')
      simulation.setControl('commitProtocol', protocol)
      const { receipt } = simulation.submitSql('UPDATE accounts SET balance = balance + 1 WHERE id = 425')
      expect(receipt).toMatchObject({ outcome: 'committed', protocol })
      const events = receipt!.events
      const confirmed = events.findIndex((event) => event.kind === 'compact_leader_noop_apply')
      const request = protocol === '1pc' ? 'one_phase_commit' : 'prewrite'
      expect(confirmed).toBeGreaterThan(-1)
      expect(events[confirmed]).toMatchObject({ regionId: 9, target: 'tikv-2' })
      for (const kind of ['protocol_selection', request, 'mutation']) {
        const index = events.findIndex((event) => event.kind === kind)
        expect(index, kind).toBeGreaterThan(confirmed)
        expect(events[index].target, kind).toBe('tikv-2')
      }
      expect(events.some((event) => event.status === 'success' && event.target === 'tikv-1')).toBe(false)
    },
  )

  it.each(['optimistic', 'pessimistic'] as const)(
    'resolves a secondary Region before sending %s writes and background cleanup',
    (transactionMode) => {
      const simulation = createTiDBSimulation()
      simulation.runScenario('tikv-failover')
      simulation.setControl('transactionMode', transactionMode)
      const receipt = simulation.requestTrace({
        analysis: write, regionIds: [1, 3], forceProtocol: '2pc',
      })!
      expect(receipt.outcome).toBe('committed')
      const secondary = receipt.events.filter((event) => event.regionId === 3)
      expect(secondary.slice(0, 2).map((event) => event.kind))
        .toEqual(['leader_election', 'compact_leader_noop_apply'])
      expect(secondary.find((event) => event.kind === 'commit_secondary'))
        .toMatchObject({ target: 'tikv-2', path: 'background' })
      expect(secondary.some((event) => event.target === 'tikv-1')).toBe(false)
    },
  )

  it('rolls back before dispatch if a requested Region cannot reach quorum', () => {
    const simulation = createTiDBSimulation()
    simulation.runScenario('tikv-failover')
    simulation.requestTrace({ analysis: pointRead, scenarioId: 'tikv-failover', regionIds: [0] })
    simulation.setControl('transactionMode', 'optimistic')
    const before = simulation.state.metrics.raftEntries
    const receipt = simulation.requestTrace({ analysis: write, regionIds: [9] })!
    expect(receipt.outcome).toBe('rolled_back')
    expect(receipt.events.some((event) => event.kind === 'quorum_unavailable')).toBe(true)
    expect(receipt.events.some((event) =>
      ['protocol_selection', 'one_phase_commit', 'prewrite', 'mutation'].includes(event.kind))).toBe(false)
    expect(simulation.state.metrics.raftEntries).toBe(before)
  })

  it('retains a healthy leader when a different live voter is behind', () => {
    const { simulation, region } = survivingLeaderWithLaggingFollower()
    expect(region.leaderStoreId).toBe('tikv-2')
    expect(region.peers.find((peer) => peer.storeId === 'tikv-1'))
      .toMatchObject({ healthy: false, matchIndex: 2 })
    expect(region.peers.find((peer) => peer.storeId === 'tikv-3'))
      .toMatchObject({ healthy: true, matchIndex: 0 })

    const receipt = simulation.requestTrace({
      analysis: pointRead,
      scenarioId: 'point-read',
      regionIds: [19],
    })!

    expect(receipt.outcome).toBe('succeeded')
    expect(receipt.events.find((event) => event.kind === 'point_get'))
      .toMatchObject({ regionId: 19, target: 'tikv-2' })
    expect(receipt.events.some((event) => event.kind === 'leader_election')).toBe(false)
    expect(region.peers.find((peer) => peer.storeId === 'tikv-3')?.matchIndex).toBe(0)
  })

  it('catches up the lagging live voter before counting its new-entry acknowledgement', () => {
    const { simulation, region } = survivingLeaderWithLaggingFollower()
    const receipt = simulation.requestTrace({
      analysis: write,
      scenarioId: 'point-read',
      regionIds: [19],
      forceProtocol: '2pc',
    })!

    expect(receipt.outcome).toBe('committed')
    expect(receipt.events.find((event) => event.kind === 'append_entry')?.metadata)
      .toMatchObject({ catchUpVoters: 1, catchUpThroughIndex: 2, catchUpCollapsed: true })
    expect(region.commitIndex).toBe(4)
    expect(region.peers.find((peer) => peer.storeId === 'tikv-3'))
      .toMatchObject({ matchIndex: 4, appliedIndex: 4 })
    expect(region.peers.find((peer) => peer.storeId === 'tikv-1'))
      .toMatchObject({ healthy: false, matchIndex: 2, appliedIndex: 2 })
    expect(receipt.events.filter((event) => event.kind === 'quorum_commit'))
      .toEqual([
        expect.objectContaining({ metadata: expect.objectContaining({ acknowledgements: 2 }) }),
        expect.objectContaining({ metadata: expect.objectContaining({ acknowledgements: 2 }) }),
      ])
  })

  it('allows a behind voter to support compact leader election without creating a voting quorum from one live voter', () => {
    const simulation = createTiDBSimulation({ seed: 425 })
    const region = simulation.state.regions[0]
    region.commitIndex = 42
    region.appliedIndex = 42
    for (const peer of region.peers) {
      peer.matchIndex = peer.storeId === 'tikv-3' ? 41 : 42
      peer.appliedIndex = peer.matchIndex
    }
    region.peers[0].healthy = false

    const receipt = simulation.requestTrace({
      analysis: pointRead,
      scenarioId: 'point-read',
      regionIds: [0],
    })!
    expect(receipt.outcome).toBe('succeeded')
    expect(region.leaderStoreId).toBe('tikv-2')
    expect(region.term).toBe(2)
    expect(region.commitIndex).toBe(43)
    expect(region.appliedIndex).toBe(43)
    expect(region.peers.find((peer) => peer.storeId === 'tikv-2')?.appliedIndex).toBe(43)
    expect(region.peers.find((peer) => peer.storeId === 'tikv-3'))
      .toMatchObject({ matchIndex: 43, appliedIndex: 41 })
    expect(receipt.events.find((event) => event.kind === 'compact_leader_noop_apply')?.metadata)
      .toMatchObject({ term: 2, index: 43, persistedVoters: 2, currentTermConfirmed: true, userDataMutation: false })

    region.peers.find((peer) => peer.storeId === 'tikv-3')!.healthy = false
    const failed = simulation.requestTrace({
      analysis: write,
      scenarioId: 'point-read',
      regionIds: [0],
      forceProtocol: '2pc',
    })!
    expect(failed.outcome).toBe('rolled_back')
    expect(region.commitIndex).toBe(43)
  })

  it('attributes automatic size splitting to TiKV and declares the collapsed control steps', () => {
    const receipt = createTiDBSimulation().runScenario('hotspot-split')
    const split = receipt.events.find((event) => event.kind === 'region_split')!
    expect(split.source).toBe(split.target)
    expect(split.source).toMatch(/^tikv-/)
    expect(split.domain).toBe('kv')
    expect(split.metadata).toMatchObject({
      initiator: 'tikv_size_split_checker',
      pdRole: 'allocate_ids_and_observe_metadata',
      raftApplyCollapsed: true,
    })
  })

  it('makes PD observation depend on election and gates recovered reads on current-term apply', () => {
    const receipt = createTiDBSimulation().runScenario('tikv-failover')
    const elected = receipt.events.find((event) => event.kind === 'raft_leader_elected')!
    const applied = receipt.events.find((event) => event.kind === 'raft_leader_noop_apply')!
    const observed = receipt.events.find((event) => event.kind === 'pd_observes_region_leader')!
    const served = receipt.events.find((event) => event.kind === 'point_get_recovered')!
    expect(observed.dependsOn).toEqual([elected.id])
    expect(observed.domain).toBe('tso')
    expect(observed.metadata.leaderApplyRequired).toBe(false)
    expect(observed.atMs).toBeGreaterThanOrEqual(applied.atMs + applied.durationMs)
    expect(served.dependsOn).toContain(applied.id)
  })
})

describe('representative Workbench keys', () => {
  it('keeps point, write and scan routes stable outside the split range', () => {
    function routes(scenario: 'point-read' | 'hotspot-split') {
      const simulation = createTiDBSimulation()
      simulation.runScenario(scenario)
      const before = simulation.state.tiflash.pendingVersions
      const point = simulation.submitSql('SELECT * FROM accounts WHERE id = 425').receipt!
      const write = simulation.submitSql('INSERT INTO events (id, account_id) VALUES (425, 7)').receipt!
      const scan = simulation.submitSql('SELECT * FROM events').receipt!
      expect(simulation.state.tiflash.pendingVersions - before).toBe(1)
      return {
        point: point.events.find((event) => event.kind === 'point_get')?.regionId,
        write: write.events.find((event) => event.kind === 'mutation')?.regionId,
        scan: scan.events.filter((event) => event.kind === 'coprocessor_scan').map((event) => event.regionId),
      }
    }
    const original = routes('point-read')
    expect(original).toEqual({ point: 9, write: 32, scan: [32, 33, 34] })
    expect(routes('hotspot-split')).toEqual(original)
  })

  it('follows the lower sibling if it owns the representative key after a split', () => {
    const regions = createRegions()
    const upper = regions[9]
    const midpoint = (upper.startKey + upper.endKey) / 2
    regions.splice(9, 0, { ...upper, id: 36, endKey: midpoint })
    upper.startKey = midpoint
    expect(representativeRegions(regions, 'accounts', true).map((region) => region.id))
      .toEqual([36, 10, 11])
  })

  it('requires both table and Region eligibility for TiFlash replication', () => {
    const simulation = createTiDBSimulation()
    const insert = analyzeSql('INSERT INTO events (id) VALUES (1)')
    simulation.requestTrace({ analysis: insert, regionIds: [21] })
    simulation.requestTrace({ analysis: write, regionIds: [24] })
    expect(simulation.state.tiflash.pendingVersions).toBe(0)
    simulation.requestTrace({ analysis: insert, regionIds: [21, 24, 25] })
    expect(simulation.state.tiflash.pendingVersions).toBe(2)
    const aggregate = simulation.requestTrace({
      analysis: analyzeSql('SELECT COUNT(*) FROM events'), regionIds: [21, 24],
    })!
    expect(aggregate.outcome).toBe('failed')
    expect(aggregate.events.some((event) => event.kind === 'mpp_dispatch')).toBe(false)
  })
})
