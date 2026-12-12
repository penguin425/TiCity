/*
 * SPDX-License-Identifier: Apache-2.0
 *
 * The TiFlash scenario has independent persistent learner replication and
 * ephemeral query work. The snapshot gates join these two paths per Region.
 */

import {
  createTiFlashMppLabState,
  reduceTiFlashMppLabState,
  type TiFlashMppLabDelta,
} from './tiflash-mpp-lab'
import type {
  TraceDomain,
  TraceEvent,
  TraceEventStatus,
  TraceTiFlashMppLabSnapshot,
} from './types'

type TiFlashMppEventOptions = Pick<TraceEvent,
  'source' | 'target' | 'regionId' | 'branchId' | 'metadata'
> & {
  readonly dependsOn: readonly string[]
  readonly deltas: readonly TiFlashMppLabDelta[]
  readonly status?: TraceEventStatus
}

interface TiFlashMppTraceContext {
  readonly anticipatedSnapshotTs: number
  allocateTs(): number
  append(
    domain: TraceDomain,
    kind: string,
    label: string,
    detail: string,
    options: TiFlashMppEventOptions & { presentationAfter?: string },
    lab: TraceTiFlashMppLabSnapshot,
  ): TraceEvent
}

interface TraceWriter {
  readonly lab: TraceTiFlashMppLabSnapshot
  add(
    domain: TraceDomain,
    kind: string,
    label: string,
    detail: string,
    options: TiFlashMppEventOptions,
  ): TraceEvent
}

function requireRegionEvent(events: ReadonlyMap<number, TraceEvent>, regionId: number): TraceEvent {
  const event = events.get(regionId)
  if (!event) throw new Error(`Missing TiFlash prerequisite for Region ${regionId}.`)
  return event
}

/** Append the fixed teaching fixture and return its query start_ts. */
export function appendTiFlashMppTrace({
  anticipatedSnapshotTs,
  allocateTs,
  append,
}: TiFlashMppTraceContext): number {
  let tiflashMppLab = createTiFlashMppLabState(anticipatedSnapshotTs)
  let previousId: string | undefined
  let count = 0

  const add: TraceWriter['add'] = (domain, kind, label, detail, options) => {
    if (++count > tiflashMppLab.configuration.maxEventNodes) {
      throw new Error('TiFlash/MPP trace exceeded its renderer event capacity.')
    }
    if (options.deltas.length === 0) {
      throw new Error(`TiFlash/MPP event ${kind} requires a typed delta.`)
    }
    for (const delta of options.deltas) {
      tiflashMppLab = reduceTiFlashMppLabState(tiflashMppLab, delta)
    }
    // Every snapshot already contains the preceding events' deltas. Present
    // independent branches in that order without turning them into DAG edges.
    const ordered = previousId && !options.dependsOn.includes(previousId)
      ? { ...options, presentationAfter: previousId }
      : options
    const event = append(domain, kind, label, detail, ordered, tiflashMppLab)
    previousId = event.id
    return event
  }

  const writer: TraceWriter = { add, get lab() { return tiflashMppLab } }
  const { applied24, receiveEvents } = startReplication(writer)
  const query = receiveQuery(writer, applied24, receiveEvents)
  const startTs = allocateTs()
  if (startTs !== anticipatedSnapshotTs) {
    throw new Error('TiFlash/MPP snapshot TSO changed after fixture creation.')
  }
  const accessPath = prepareQuery(writer, query, startTs)
  const prepared = dispatchTasks(writer, accessPath)
  const { ready24, safeChecks } = checkSnapshotGates(writer, prepared)
  const waits = waitForReadIndexes(writer, safeChecks)
  const applied = applyPendingCommands(writer, receiveEvents)
  const checked = joinSnapshotGates(writer, ready24, waits, applied)
  const partial = scanAndAggregate(writer, checked)
  const final = exchangeBlocks(writer, partial)
  streamResults(writer, final)
  return startTs
}

function startReplication(writer: TraceWriter) {
  const commitEvents = new Map<number, TraceEvent>()
  for (const learner of writer.lab.learners) {
    const index = learner.leaderCommitIndex + 1
    const committed = writer.add(
      'raft',
      'tiflash_raft_leader_commit',
      `Region ${learner.regionId} committed a Raft entry`,
      'The TiKV leader committed one synthetic table mutation before the analytical query.',
      {
        source: learner.leaderStoreId,
        target: learner.leaderStoreId,
        regionId: learner.regionId,
        dependsOn: [],
        branchId: `region-${learner.regionId}`,
        deltas: [{
          kind: 'tiflash_replica_raft_commit',
          regionId: learner.regionId,
          index,
        }],
        metadata: {
          plane: 'persistent_region_raft',
          index,
          synthetic: true,
        },
      },
    )
    commitEvents.set(learner.regionId, committed)
  }

  const receiveEvents = new Map<number, TraceEvent>()
  for (const learner of writer.lab.learners) {
    const committed = requireRegionEvent(commitEvents, learner.regionId)
    const received = writer.add(
      'tiflash',
      'tiflash_learner_receive',
      `Region ${learner.regionId} learner received the entry`,
      'The non-voting TiFlash learner received the ordinary Region Raft log entry through the proxy path.',
      {
        source: learner.leaderStoreId,
        target: learner.learnerStoreId,
        regionId: learner.regionId,
        dependsOn: [committed.id],
        branchId: `region-${learner.regionId}`,
        deltas: [{
          kind: 'tiflash_replica_receive',
          regionId: learner.regionId,
          index: learner.leaderCommitIndex,
          replicationMode: 'raft_log',
        }],
        metadata: {
          plane: 'persistent_region_raft',
          learnerRole: 'learner',
          voter: false,
        },
      },
    )
    receiveEvents.set(learner.regionId, received)
  }

  const region24Received = requireRegionEvent(receiveEvents, 24)
  const apply24 = writer.add(
    'tiflash',
    'tiflash_learner_apply_command',
    'Region 24 applied the Raft command',
    'TiFlash applied the synthetic Put/Delete command to the Region cache; this is persistent replication, not MPP data.',
    {
      source: 'tiflash-proxy',
      target: 'tiflash-1',
      regionId: 24,
      dependsOn: [region24Received.id],
      branchId: 'region-24',
      deltas: [{
        kind: 'tiflash_replica_apply',
        regionId: 24,
        index: 241,
      }],
      metadata: {
        plane: 'persistent_region_raft',
        index: 241,
      },
    },
  )
  const flush24 = writer.add(
    'tiflash',
    'tiflash_dm_committed_flush',
    'Region 24 wrote committed rows to DeltaMerge',
    'Committed Region-cache data was written to TiFlash storage before the learner applied index advanced.',
    {
      source: 'tiflash-1',
      target: 'tiflash-1',
      regionId: 24,
      dependsOn: [apply24.id],
      branchId: 'region-24',
      deltas: [{
        kind: 'tiflash_replica_dm_flush',
        regionId: 24,
        index: 241,
        aggregateVersionCount: 1,
      }],
      metadata: {
        plane: 'persistent_region_raft',
        aggregateVersionCount: 1,
      },
    },
  )
  const applied24 = writer.add(
    'tiflash',
    'tiflash_learner_applied_advance',
    'Region 24 advanced learner applied index',
    'The applied index advanced only after the committed storage write completed.',
    {
      source: 'tiflash-1',
      target: 'tiflash-1',
      regionId: 24,
      dependsOn: [flush24.id],
      branchId: 'region-24',
      deltas: [{
        kind: 'tiflash_replica_applied_advance',
        regionId: 24,
        from: 240,
        to: 241,
      }],
      metadata: {
        plane: 'persistent_region_raft',
        appliedIndex: 241,
      },
    },
  )

  return { applied24, receiveEvents }
}

function receiveQuery(
  writer: TraceWriter,
  applied24: TraceEvent,
  receiveEvents: ReadonlyMap<number, TraceEvent>,
): TraceEvent {
  return writer.add(
    'client',
    'tiflash_mpp_query_received',
    'TiDB received the grouped aggregate',
    'The trace retains a synthetic query class and table token, never SQL text, keys, or group values.',
    {
      source: 'client',
      target: 'tidb-1',
      dependsOn: [
        applied24.id,
        requireRegionEvent(receiveEvents, 25).id,
        requireRegionEvent(receiveEvents, 26).id,
      ],
      deltas: [{
        kind: 'tiflash_mpp_query_received',
        queryToken: 'query-mpp-1',
        queryClass: 'grouped_aggregate',
      }],
      metadata: {
        queryToken: 'query-mpp-1',
        queryClass: 'grouped_aggregate',
      },
    },
  )
}

function prepareQuery(writer: TraceWriter, queryReceived: TraceEvent, startTs: number): TraceEvent {
  const snapshotEvent = writer.add(
    'tso',
    'tiflash_mpp_snapshot_tso',
    'PD allocated the query snapshot TSO',
    'One synthetic start_ts identifies the MVCC snapshot requested from every Region.',
    {
      source: 'tidb-1',
      target: 'pd-1',
      dependsOn: [queryReceived.id],
      deltas: [{
        kind: 'tiflash_mpp_snapshot_tso',
        timestamp: startTs,
      }],
      metadata: {
        snapshotTs: startTs,
        synthetic: true,
      },
    },
  )

  const safeTsObserved = writer.add(
    'tiflash',
    'tiflash_safe_ts_read_state_update',
    'Per-Region safe-ts read state was observed',
    'Region 24 can use the self-safe-ts fast path. Regions 25 and 26 remain behind and must use ReadIndex.',
    {
      source: 'tiflash-proxy',
      target: 'tiflash-1',
      dependsOn: [snapshotEvent.id],
      deltas: writer.lab.learners.map((learner): TiFlashMppLabDelta => ({
        kind: 'tiflash_mpp_safe_ts_observed',
        regionId: learner.regionId,
        leaderSafeTs: learner.leaderSafeTs,
        selfSafeTs: learner.selfSafeTs,
        lagBucket: learner.safeTsLagBucket,
      })),
      metadata: {
        regionCount: 3,
        correctnessScope: 'per_region',
        observationOnly: true,
        stateMutation: false,
      },
    },
  )

  const provisioning = writer.add(
    'tiflash',
    'tiflash_replica_placement_observed',
    'TiDB observed provisioned TiFlash replicas',
    'AVAILABLE and PROGRESS make the access path eligible; they do not prove live snapshot readiness.',
    {
      source: 'tidb-1',
      target: 'tiflash-placement',
      dependsOn: [safeTsObserved.id],
      deltas: [{
        kind: 'tiflash_mpp_provisioning_observed',
        available: true,
        progress: 1,
        meaning: 'placement_only_not_snapshot_readiness',
      }],
      metadata: {
        available: true,
        progress: 1,
        snapshotReady: false,
      },
    },
  )
  const accessPath = writer.add(
    'sql',
    'tiflash_mpp_access_path_selected',
    'Optimizer selected the TiFlash MPP path',
    'This declared success fixture models an allowed costed MPP choice; replica presence alone does not force MPP.',
    {
      source: 'tidb-1',
      target: 'tidb-1',
      dependsOn: [provisioning.id],
      deltas: [{
        kind: 'tiflash_mpp_access_path',
        selected: true,
        optimizerMode: 'allow_mpp_costed',
      }],
      metadata: {
        optimizerChoice: 'declared_success_fixture',
        accessPath: 'tiflash_mpp',
      },
    },
  )
  return accessPath
}

function dispatchTasks(writer: TraceWriter, accessPath: TraceEvent): TraceEvent {
  const fragmentsBuilt = writer.add(
    'sql',
    'tiflash_mpp_fragments_built',
    'TiDB built two MPP fragments',
    'The scan fragment performs partial aggregation and HashPartition; the final fragment receives, aggregates, and PassThroughs to TiDB.',
    {
      source: 'tidb-1',
      target: 'tidb-1',
      dependsOn: [accessPath.id],
      deltas: [{
        kind: 'tiflash_mpp_fragments_build',
        fragmentCount: 2,
      }],
      metadata: {
        fragmentCount: 2,
        aggregateStages: 2,
      },
    },
  )
  const scheduled = writer.add(
    'sql',
    'tiflash_mpp_regions_scheduled',
    'TiDB grouped Regions by TiFlash store',
    'Regions 24 and 26 map to one scan task; Region 25 maps to the other. A Region is not automatically one MPP task.',
    {
      source: 'tidb-1',
      target: 'tiflash-scheduler',
      dependsOn: [fragmentsBuilt.id],
      deltas: [{
        kind: 'tiflash_mpp_regions_schedule',
        regionCount: 3,
        storeCount: 2,
        policy: 'group_regions_by_tiflash_address',
      }],
      metadata: {
        regionCount: 3,
        storeCount: 2,
      },
    },
  )
  const tasksBuilt = writer.add(
    'sql',
    'tiflash_mpp_tasks_built',
    'TiDB instantiated four MPP tasks',
    'Each fragment has one task per participating TiFlash store in this fixture.',
    {
      source: 'tidb-1',
      target: 'tiflash-scheduler',
      dependsOn: [scheduled.id],
      deltas: [{
        kind: 'tiflash_mpp_tasks_build',
        taskCount: 4,
      }],
      metadata: {
        taskCount: 4,
        scanTaskCount: 2,
        finalTaskCount: 2,
      },
    },
  )
  const tunnelsBuilt = writer.add(
    'tiflash',
    'tiflash_mpp_tunnels_planned',
    'TiDB planned six ephemeral MPP tunnels',
    'Four HashPartition task links and two PassThrough root links are planned in TiDB; TiFlash server tunnels are registered only after task dispatch.',
    {
      source: 'tidb-1',
      target: 'tiflash-1',
      dependsOn: [tasksBuilt.id],
      deltas: [{
        kind: 'tiflash_mpp_tunnels_build',
        hashTunnelCount: 4,
        rootTunnelCount: 2,
      }],
      metadata: {
        tunnelCount: 6,
        persistence: 'ephemeral_query_blocks',
      },
    },
  )

  const dispatchDeltas: TiFlashMppLabDelta[] = writer.lab.tasks.map((task) => ({
    kind: 'tiflash_mpp_task_stage',
    taskId: task.id,
    from: 'built',
    to: 'dispatched',
  }))
  const dispatched = writer.add(
    'tiflash',
    'tiflash_mpp_dispatch_batch',
    'TiDB dispatched four tasks concurrently',
    'The event is a deterministic batch and does not claim a production network arrival order.',
    {
      source: 'tidb-1',
      target: 'tiflash-mpp',
      dependsOn: [tunnelsBuilt.id],
      deltas: dispatchDeltas,
      metadata: {
        taskCount: 4,
        concurrent: true,
      },
    },
  )
  const preparedDeltas: TiFlashMppLabDelta[] = writer.lab.tasks.map((task) => ({
    kind: 'tiflash_mpp_task_stage',
    taskId: task.id,
    from: 'dispatched',
    to: 'prepared',
  }))
  const prepared = writer.add(
    'tiflash',
    'tiflash_mpp_tasks_prepared',
    'TiFlash prepared and registered all tasks',
    'Each task decoded its DAG request, registered tunnels, and became ready for its fragment work.',
    {
      source: 'tiflash-mpp',
      target: 'tiflash-mpp',
      dependsOn: [dispatched.id],
      deltas: [
        {
          kind: 'tiflash_mpp_tunnels_register',
          tunnelCount: 6,
        },
        ...preparedDeltas,
      ],
      metadata: {
        preparedTaskCount: 4,
      },
    },
  )
  return prepared
}

function checkSnapshotGates(writer: TraceWriter, prepared: TraceEvent) {
  const gatingStarted = writer.add(
    'tiflash',
    'tiflash_snapshot_gating_started',
    'Scan tasks began per-Region snapshot gating',
    'Snapshot correctness is checked independently for every Region before the DeltaMerge scan.',
    {
      source: 'tiflash-mpp',
      target: 'tiflash-learners',
      dependsOn: [prepared.id],
      deltas: [
        {
          kind: 'tiflash_mpp_task_stage',
          taskId: 'task-scan-1',
          from: 'prepared',
          to: 'snapshot_gating',
        },
        {
          kind: 'tiflash_mpp_task_stage',
          taskId: 'task-scan-2',
          from: 'prepared',
          to: 'snapshot_gating',
        },
      ],
      metadata: {
        regionCount: 3,
        nodeGlobalResolvedTsUsed: false,
      },
    },
  )

  const safeChecks = new Map<number, TraceEvent>()
  for (const regionId of [24, 25, 26]) {
    const check = writer.add(
      'tiflash',
      'tiflash_snapshot_safe_ts_check',
      `Region ${regionId} compared start_ts with self safe-ts`,
      regionId === 24
        ? 'The requested snapshot is at or below this learner self safe-ts, so ReadIndex can be skipped safely.'
        : 'This learner self safe-ts is behind the requested snapshot, so TiFlash must use ReadIndex and wait for apply.',
      {
        source: regionId === 25 ? 'tiflash-2' : 'tiflash-1',
        target: regionId === 25 ? 'tiflash-2' : 'tiflash-1',
        regionId,
        dependsOn: [gatingStarted.id],
        branchId: `region-${regionId}`,
        deltas: [{
          kind: 'tiflash_mpp_snapshot_gate',
          regionId,
          action: 'check_safe_ts',
        }],
        metadata: {
          gate: 'self_safe_ts_compare',
          readIndexSkipped: regionId === 24,
        },
      },
    )
    safeChecks.set(regionId, check)
  }

  const check24 = requireRegionEvent(safeChecks, 24)
  const ready24 = writer.add(
    'tiflash',
    'tiflash_snapshot_gate_ready_safe_ts',
    'Region 24 passed through self safe-ts',
    'The learner can serve the requested MVCC snapshot without ReadIndex; this does not mean stale or inconsistent output.',
    {
      source: 'tiflash-1',
      target: 'task-scan-1',
      regionId: 24,
      dependsOn: [check24.id],
      branchId: 'region-24',
      deltas: [{
        kind: 'tiflash_mpp_snapshot_gate',
        regionId: 24,
        action: 'ready_safe_ts',
      }],
      metadata: {
        gateReason: 'self_safe_ts',
        staleRead: false,
      },
    },
  )

  return { ready24, safeChecks }
}

function waitForReadIndexes(writer: TraceWriter, safeChecks: ReadonlyMap<number, TraceEvent>) {
  const requestEvents = new Map<number, TraceEvent>()
  for (const regionId of [25, 26]) {
    const check = requireRegionEvent(safeChecks, regionId)
    const learner = writer.lab.learners.find((candidate) =>
      candidate.regionId === regionId)
    if (!learner) throw new Error(`Missing Region ${regionId} learner.`)
    const requested = writer.add(
      'tiflash',
      'tiflash_read_index_requested',
      `Region ${regionId} requested ReadIndex`,
      'ReadIndex asks the Region leader for the committed index needed by this snapshot; it does not copy data.',
      {
        source: learner.learnerStoreId,
        target: learner.leaderStoreId,
        regionId,
        dependsOn: [check.id],
        branchId: `region-${regionId}`,
        deltas: [{
          kind: 'tiflash_mpp_snapshot_gate',
          regionId,
          action: 'request_read_index',
        }],
        metadata: {
          operation: 'read_index',
          transfersData: false,
        },
      },
    )
    requestEvents.set(regionId, requested)
  }

  const returnEvents = new Map<number, TraceEvent>()
  for (const [regionId, requiredReadIndex] of [[25, 251], [26, 261]] as const) {
    const requested = requireRegionEvent(requestEvents, regionId)
    const learner = writer.lab.learners.find((candidate) =>
      candidate.regionId === regionId)
    if (!learner) throw new Error(`Missing Region ${regionId} learner.`)
    const returned = writer.add(
      'tiflash',
      'tiflash_read_index_returned',
      `Region ${regionId} received required ReadIndex`,
      'The response identifies the committed Raft index the local learner must have applied before reading.',
      {
        source: learner.leaderStoreId,
        target: learner.learnerStoreId,
        regionId,
        dependsOn: [requested.id],
        branchId: `region-${regionId}`,
        deltas: [{
          kind: 'tiflash_mpp_snapshot_gate',
          regionId,
          action: 'return_read_index',
          requiredReadIndex,
        }],
        metadata: {
          requiredReadIndex,
          synthetic: true,
        },
      },
    )
    returnEvents.set(regionId, returned)
  }

  const waitEvents = new Map<number, TraceEvent>()
  for (const regionId of [25, 26]) {
    const returned = requireRegionEvent(returnEvents, regionId)
    const waiting = writer.add(
      'tiflash',
      'tiflash_learner_wait_applied',
      `Region ${regionId} waited for learner apply`,
      'TiFlash waits for local persistent Raft application instead of returning an older snapshot.',
      {
        source: regionId === 25 ? 'tiflash-2' : 'tiflash-1',
        target: regionId === 25 ? 'tiflash-2' : 'tiflash-1',
        regionId,
        dependsOn: [returned.id],
        branchId: `region-${regionId}`,
        status: 'active',
        deltas: [{
          kind: 'tiflash_mpp_snapshot_gate',
          regionId,
          action: 'wait_applied',
        }],
        metadata: {
          returnsStaleRows: false,
        },
      },
    )
    waitEvents.set(regionId, waiting)
  }

  return waitEvents
}

function applyPendingCommands(writer: TraceWriter, receiveEvents: ReadonlyMap<number, TraceEvent>) {
  const applyTail = new Map<number, TraceEvent>()
  for (const [regionId, from, to, storeId] of [
    [25, 250, 251, 'tiflash-2'],
    [26, 260, 261, 'tiflash-1'],
  ] as const) {
    const received = requireRegionEvent(receiveEvents, regionId)
    const applied = writer.add(
      'tiflash',
      'tiflash_learner_apply_command',
      `Region ${regionId} applied the pending Raft command`,
      'The learner applied persistent Region state while the query gate waited.',
      {
        source: 'tiflash-proxy',
        target: storeId,
        regionId,
        dependsOn: [received.id],
        branchId: `region-${regionId}`,
        deltas: [{
          kind: 'tiflash_replica_apply',
          regionId,
          index: to,
        }],
        metadata: {
          plane: 'persistent_region_raft',
          index: to,
        },
      },
    )
    const flushed = writer.add(
      'tiflash',
      'tiflash_dm_committed_flush',
      `Region ${regionId} wrote committed rows to DeltaMerge`,
      'The persistent write completes before this learner publishes the newer applied index.',
      {
        source: storeId,
        target: storeId,
        regionId,
        dependsOn: [applied.id],
        branchId: `region-${regionId}`,
        deltas: [{
          kind: 'tiflash_replica_dm_flush',
          regionId,
          index: to,
          aggregateVersionCount: 1,
        }],
        metadata: {
          plane: 'persistent_region_raft',
          aggregateVersionCount: 1,
        },
      },
    )
    const advanced = writer.add(
      'tiflash',
      'tiflash_learner_applied_advance',
      `Region ${regionId} reached required applied index`,
      'The applied-index waiter can now be released without advancing a node-global resolved-ts.',
      {
        source: storeId,
        target: storeId,
        regionId,
        dependsOn: [flushed.id],
        branchId: `region-${regionId}`,
        deltas: [{
          kind: 'tiflash_replica_applied_advance',
          regionId,
          from,
          to,
        }],
        metadata: {
          appliedIndex: to,
          nodeGlobalResolvedTsAdvanced: false,
        },
      },
    )
    applyTail.set(regionId, advanced)
  }

  return applyTail
}

function joinSnapshotGates(
  writer: TraceWriter,
  ready24: TraceEvent,
  waitEvents: ReadonlyMap<number, TraceEvent>,
  applyTail: ReadonlyMap<number, TraceEvent>,
): TraceEvent {
  const readIndexReady = new Map<number, TraceEvent>()
  for (const regionId of [25, 26]) {
    const advanced = requireRegionEvent(applyTail, regionId)
    const waiting = requireRegionEvent(waitEvents, regionId)
    const ready = writer.add(
      'tiflash',
      'tiflash_snapshot_gate_ready_read_index',
      `Region ${regionId} passed ReadIndex plus apply`,
      'The learner applied the returned index, so the requested MVCC snapshot can proceed.',
      {
        source: regionId === 25 ? 'tiflash-2' : 'tiflash-1',
        target: regionId === 25 ? 'task-scan-2' : 'task-scan-1',
        regionId,
        dependsOn: [waiting.id, advanced.id],
        branchId: `region-${regionId}`,
        deltas: [{
          kind: 'tiflash_mpp_snapshot_gate',
          regionId,
          action: 'ready_read_index',
        }],
        metadata: {
          gateReason: 'read_index_applied',
          staleRead: false,
        },
      },
    )
    readIndexReady.set(regionId, ready)
  }

  const locksChecked = writer.add(
    'tiflash',
    'tiflash_mvcc_lock_checks_complete',
    'All Region MVCC lock checks completed',
    'The successful fixture found zero locks. A lock or timeout would take a separate error/retry branch, not return stale rows.',
    {
      source: 'tiflash-learners',
      target: 'tiflash-storage',
      dependsOn: [
        ready24.id,
        requireRegionEvent(readIndexReady, 25).id,
        requireRegionEvent(readIndexReady, 26).id,
      ],
      deltas: [24, 25, 26].map((regionId): TiFlashMppLabDelta => ({
        kind: 'tiflash_mpp_snapshot_gate',
        regionId,
        action: 'lock_check',
        lockCount: 0,
      })),
      metadata: {
        regionCount: 3,
        aggregateLockCount: 0,
      },
    },
  )

  return locksChecked
}

function scanAndAggregate(writer: TraceWriter, locksChecked: TraceEvent): TraceEvent {
  const scansStarted = writer.add(
    'tiflash',
    'tiflash_dm_snapshot_scans_started',
    'Two scan tasks built DeltaMerge snapshot readers',
    'Each scan task uses the same requested snapshot TSO after all owned Regions pass their independent gates.',
    {
      source: 'tiflash-storage',
      target: 'tiflash-mpp',
      dependsOn: [locksChecked.id],
      deltas: [
        {
          kind: 'tiflash_mpp_task_stage',
          taskId: 'task-scan-1',
          from: 'snapshot_gating',
          to: 'scanning',
        },
        {
          kind: 'tiflash_mpp_task_stage',
          taskId: 'task-scan-2',
          from: 'snapshot_gating',
          to: 'scanning',
        },
      ],
      metadata: {
        scanTaskCount: 2,
        rowValuesRetained: false,
      },
    },
  )

  const validated = writer.add(
    'tiflash',
    'tiflash_regions_post_read_validated',
    'Region epochs and ranges were revalidated',
    'After storage readers were built, TiFlash verified that Region split, merge, and epoch state had not invalidated their ranges.',
    {
      source: 'tiflash-storage',
      target: 'tiflash-mpp',
      dependsOn: [scansStarted.id],
      deltas: [24, 25, 26].map((regionId): TiFlashMppLabDelta => ({
        kind: 'tiflash_mpp_snapshot_gate',
        regionId,
        action: 'post_read_validate',
      })),
      metadata: {
        regionCount: 3,
        validation: 'epoch_and_range',
      },
    },
  )

  const partialAggregated = writer.add(
    'tiflash',
    'tiflash_partial_hash_aggregate_complete',
    'Scan tasks completed partial aggregation',
    'Only bucketed aggregate block counts are retained; no group keys or result values enter the trace.',
    {
      source: 'tiflash-storage',
      target: 'tiflash-mpp',
      dependsOn: [validated.id],
      deltas: [
        {
          kind: 'tiflash_mpp_task_stage',
          taskId: 'task-scan-1',
          from: 'scanning',
          to: 'partial_aggregated',
        },
        {
          kind: 'tiflash_mpp_task_stage',
          taskId: 'task-scan-2',
          from: 'scanning',
          to: 'partial_aggregated',
        },
      ],
      metadata: {
        taskCount: 2,
        rowsBucket: 'small',
      },
    },
  )

  return partialAggregated
}

function exchangeBlocks(writer: TraceWriter, partialAggregated: TraceEvent): TraceEvent {
  const exchangeStarted = writer.add(
    'tiflash',
    'tiflash_hash_partition_started',
    'Scan tasks hash-partitioned aggregate blocks',
    'HashPartition scatters ephemeral aggregate blocks to both final tasks; it is not broadcast and not Raft.',
    {
      source: 'fragment-scan',
      target: 'fragment-final',
      dependsOn: [partialAggregated.id],
      deltas: [
        {
          kind: 'tiflash_mpp_task_stage',
          taskId: 'task-scan-1',
          from: 'partial_aggregated',
          to: 'exchange_sending',
        },
        {
          kind: 'tiflash_mpp_task_stage',
          taskId: 'task-scan-2',
          from: 'partial_aggregated',
          to: 'exchange_sending',
        },
      ],
      metadata: {
        exchangeType: 'hash_partition',
        persistence: 'ephemeral_query_blocks',
      },
    },
  )

  const hashSendEvents: TraceEvent[] = []
  for (const tunnelId of [
    'tunnel-hash-1',
    'tunnel-hash-2',
    'tunnel-hash-3',
    'tunnel-hash-4',
  ] as const) {
    const tunnel = writer.lab.tunnels.find((candidate) =>
      candidate.id === tunnelId)
    if (!tunnel) throw new Error(`Missing ${tunnelId}.`)
    const sent = writer.add(
      'tiflash',
      'tiflash_hash_exchange_send',
      `${tunnelId} sent aggregate blocks`,
      'One bounded packet aggregate represents the ephemeral block flow on this task-to-task tunnel.',
      {
        source: tunnel.sourceTaskId,
        target: tunnel.targetTaskId,
        dependsOn: [exchangeStarted.id],
        branchId: tunnelId,
        deltas: [{
          kind: 'tiflash_mpp_tunnel_data',
          tunnelId,
          action: 'send',
          packetCount: 1,
          bytesBucket: 'small',
        }],
        metadata: {
          exchangeType: 'hash_partition',
          locality: tunnel.locality,
          packetCount: 1,
        },
      },
    )
    hashSendEvents.push(sent)
  }

  const hashReceived = writer.add(
    'tiflash',
    'tiflash_hash_exchange_received',
    'Final tasks received all HashPartition blocks',
    'Local and remote receivers decoded the same ephemeral packet format before final aggregation.',
    {
      source: 'fragment-scan',
      target: 'fragment-final',
      dependsOn: hashSendEvents.map((event) => event.id),
      deltas: [
        {
          kind: 'tiflash_mpp_task_stage',
          taskId: 'task-final-1',
          from: 'prepared',
          to: 'exchange_receiving',
        },
        {
          kind: 'tiflash_mpp_task_stage',
          taskId: 'task-final-2',
          from: 'prepared',
          to: 'exchange_receiving',
        },
        ...([
          'tunnel-hash-1',
          'tunnel-hash-2',
          'tunnel-hash-3',
          'tunnel-hash-4',
        ] as const).map((tunnelId): TiFlashMppLabDelta => ({
          kind: 'tiflash_mpp_tunnel_data',
          tunnelId,
          action: 'receive',
          packetCount: 1,
          bytesBucket: 'small',
        })),
      ],
      metadata: {
        tunnelCount: 4,
        packetCount: 4,
      },
    },
  )

  const finalAggregated = writer.add(
    'tiflash',
    'tiflash_final_hash_aggregate_complete',
    'Final tasks completed the second aggregation stage',
    'Each final task combined its received partitions without exposing group keys or aggregate values.',
    {
      source: 'fragment-final',
      target: 'fragment-final',
      dependsOn: [hashReceived.id],
      deltas: [
        {
          kind: 'tiflash_mpp_task_stage',
          taskId: 'task-final-1',
          from: 'exchange_receiving',
          to: 'final_aggregated',
        },
        {
          kind: 'tiflash_mpp_task_stage',
          taskId: 'task-final-2',
          from: 'exchange_receiving',
          to: 'final_aggregated',
        },
      ],
      metadata: {
        taskCount: 2,
        resultValuesRetained: false,
      },
    },
  )

  return finalAggregated
}

function streamResults(writer: TraceWriter, finalAggregated: TraceEvent): void {
  const rootSent = writer.add(
    'tiflash',
    'tiflash_root_passthrough_sent',
    'Two PassThrough streams sent result blocks to TiDB',
    'Each final task has one root stream to the TiDB virtual task. PassThrough is not broadcast.',
    {
      source: 'fragment-final',
      target: 'tidb-root',
      dependsOn: [finalAggregated.id],
      deltas: [
        {
          kind: 'tiflash_mpp_task_stage',
          taskId: 'task-final-1',
          from: 'final_aggregated',
          to: 'root_streaming',
        },
        {
          kind: 'tiflash_mpp_task_stage',
          taskId: 'task-final-2',
          from: 'final_aggregated',
          to: 'root_streaming',
        },
        {
          kind: 'tiflash_mpp_tunnel_data',
          tunnelId: 'tunnel-root-1',
          action: 'send',
          packetCount: 1,
          bytesBucket: 'small',
        },
        {
          kind: 'tiflash_mpp_tunnel_data',
          tunnelId: 'tunnel-root-2',
          action: 'send',
          packetCount: 1,
          bytesBucket: 'small',
        },
      ],
      metadata: {
        exchangeType: 'pass_through',
        rootStreamCount: 2,
      },
    },
  )

  const gathered = writer.add(
    'return',
    'tiflash_mpp_gather_decoded',
    'TiDB MPPGather decoded result chunks',
    'The first root packet supplies a complete chunk in this fixture; other streams may still be pending.',
    {
      source: 'tidb-root',
      target: 'tidb-1',
      dependsOn: [rootSent.id],
      deltas: [
        {
          kind: 'tiflash_mpp_tunnel_data',
          tunnelId: 'tunnel-root-1',
          action: 'receive',
          packetCount: 1,
          bytesBucket: 'small',
        },
        {
          kind: 'tiflash_mpp_result_stage',
          from: 'idle',
          to: 'chunks_decoded',
          rootStreamCount: 1,
          chunksDecoded: 1,
          rowsBucket: 'none',
        },
      ],
      metadata: {
        rootStreamCount: 1,
        chunksDecoded: 1,
      },
    },
  )
  const columnsSent = writer.add(
    'return',
    'tiflash_client_columns_sent',
    'TiDB sent result-column metadata',
    'The client protocol boundary begins without retaining SQL text or column values in the model snapshot.',
    {
      source: 'tidb-1',
      target: 'client',
      dependsOn: [gathered.id],
      deltas: [{
        kind: 'tiflash_mpp_result_stage',
        from: 'chunks_decoded',
        to: 'columns_sent',
        rootStreamCount: 1,
        chunksDecoded: 1,
        rowsBucket: 'none',
      }],
      metadata: {
        columnsSent: true,
      },
    },
  )
  const rowsStreamed = writer.add(
    'return',
    'tiflash_client_rows_streamed',
    'TiDB streamed a bounded aggregate row bucket',
    'Rows may cross the client boundary before every task status report finishes; only a small bucket is retained.',
    {
      source: 'tidb-1',
      target: 'client',
      dependsOn: [columnsSent.id],
      deltas: [{
        kind: 'tiflash_mpp_result_stage',
        from: 'columns_sent',
        to: 'rows_streaming',
        rootStreamCount: 1,
        chunksDecoded: 1,
        rowsBucket: 'small',
      }],
      metadata: {
        rowsBucket: 'small',
        exactValuesRetained: false,
      },
    },
  )
  const gatherProgress = writer.add(
    'return',
    'tiflash_mpp_gather_progress',
    'TiDB consumed the remaining root stream',
    'The second root packet extends streaming output after the first chunk has crossed the client boundary.',
    {
      source: 'tidb-root',
      target: 'tidb-1',
      dependsOn: [rowsStreamed.id],
      deltas: [
        {
          kind: 'tiflash_mpp_tunnel_data',
          tunnelId: 'tunnel-root-2',
          action: 'receive',
          packetCount: 1,
          bytesBucket: 'small',
        },
        {
          kind: 'tiflash_mpp_result_stage',
          from: 'rows_streaming',
          to: 'rows_streaming',
          rootStreamCount: 2,
          chunksDecoded: 2,
          rowsBucket: 'small',
        },
      ],
      metadata: { rootStreamCount: 2, chunksDecoded: 2 },
    },
  )
  const streamsEof = writer.add(
    'return',
    'tiflash_root_streams_eof',
    'Both root streams reached EOF',
    'All bounded root packets were consumed. Stream completion is distinct from dispatch acceptance.',
    {
      source: 'tidb-root',
      target: 'tidb-1',
      dependsOn: [gatherProgress.id],
      deltas: [{
        kind: 'tiflash_mpp_result_stage',
        from: 'rows_streaming',
        to: 'streams_eof',
        rootStreamCount: 2,
        chunksDecoded: 2,
        rowsBucket: 'small',
      }],
      metadata: {
        rootStreamCount: 2,
        eof: true,
      },
    },
  )
  writer.add(
    'return',
    'tiflash_client_query_complete',
    'TiDB completed the client response',
    'The successful baseline ends with zero retries, no fallback, and no stale-read result.',
    {
      source: 'tidb-1',
      target: 'client',
      dependsOn: [streamsEof.id],
      deltas: [
        {
          kind: 'tiflash_mpp_task_stage',
          taskId: 'task-scan-1',
          from: 'exchange_sending',
          to: 'complete',
        },
        {
          kind: 'tiflash_mpp_task_stage',
          taskId: 'task-scan-2',
          from: 'exchange_sending',
          to: 'complete',
        },
        {
          kind: 'tiflash_mpp_task_stage',
          taskId: 'task-final-1',
          from: 'root_streaming',
          to: 'complete',
        },
        {
          kind: 'tiflash_mpp_task_stage',
          taskId: 'task-final-2',
          from: 'root_streaming',
          to: 'complete',
        },
        {
          kind: 'tiflash_mpp_result_stage',
          from: 'streams_eof',
          to: 'client_complete',
          rootStreamCount: 2,
          chunksDecoded: 2,
          rowsBucket: 'small',
        },
      ],
      metadata: {
        retryCount: 0,
        fallbackToTiKV: false,
        staleRead: false,
      },
    },
  )
}
