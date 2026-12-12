// SPDX-License-Identifier: Apache-2.0

import type {
  GcState,
  RegionState,
  StoreId,
  TiCityState,
  TraceLockTransactionStatus,
  TraceProtocolLaneStage,
  TraceRegionSnapshot,
  TraceStateSnapshot,
  TraceTransactionStage,
  TransactionPhase,
  TransactionState,
} from '../model/types'
import type { DiagnoseCursor } from './cursor'

type DiagnosticPhase = TransactionPhase | TraceTransactionStage |
  TraceLockTransactionStatus | TraceProtocolLaneStage

// Client-visible work ends at response. Secondary cleanup can still run.
const ACTIVE: Readonly<Record<DiagnosticPhase, boolean>> = {
  request: false,
  idle: false,
  requested: false,
  active: true,
  started: true,
  candidates_checked: true,
  selected: true,
  latest_ts: true,
  locking: true,
  waiting: true,
  prewriting: true,
  prewritten: true,
  commit_ts: true,
  committing: true,
  committing_primary: true,
  commit_handoff: true,
  client_acknowledged: false,
  committing_secondary: false,
  background: false,
  victim: false,
  rolled_back: false,
  complete: false,
  completed: false,
  committed: false,
}

export function isActivePhase(phase: string | undefined): boolean {
  if (!phase) return false
  const key = phase.toLowerCase()
  return Object.hasOwn(ACTIVE, key) && ACTIVE[key as DiagnosticPhase]
}

type DiagnosticRegion = Omit<RegionState, 'peers' | 'leaderStoreId'> &
  Partial<Omit<TraceRegionSnapshot, 'leaderStoreId'>> & {
    leaderStoreId: StoreId | null
  }

type DiagnosticTransaction = Pick<TransactionState, 'id' | 'startTs'> &
  Partial<Omit<TransactionState, 'phase' | 'regionIds'>> & {
    phase: DiagnosticPhase
    regionIds?: readonly number[]
  }

type Labs = Pick<TraceStateSnapshot,
  'lockLab' | 'raftLab' | 'protocolLab' | 'gcLab' | 'tiflashMppLab'>

export interface DiagnosticSnapshot extends Labs {
  topology?: TiCityState['topology']
  regions?: readonly DiagnosticRegion[]
  transactions?: readonly DiagnosticTransaction[]
  gc?: Partial<GcState>
  tiflash?: TiCityState['tiflash']
}

// Older embeds provide compact rows and aliases. Keep these inputs separate
// from the model projection so a new phase or a misspelled lab cannot slip in.
export type LegacyDiagnosticSnapshot =
  | {
    topology: { nodes: readonly object[] }
    regions?: readonly object[]
    transactions?: readonly object[]
    gc?: object
    tiflash?: object
  }
  | { tiflash: { ready: boolean; lagMs?: number; progress?: number } }
  | { transaction: object; regions?: readonly object[] }

function eventTransactions(snapshot: TraceStateSnapshot): readonly DiagnosticTransaction[] {
  if (snapshot.transaction) {
    return [{ ...snapshot.transaction, phase: snapshot.transaction.stage }]
  }
  if (snapshot.gcLab) {
    const { blocker } = snapshot.gcLab
    return [{ id: blocker.transactionId, startTs: blocker.startTs, phase: blocker.status }]
  }
  if (snapshot.protocolLab) {
    const { lanes, transactionMode } = snapshot.protocolLab
    return lanes.flatMap((lane) => lane.startTs === null ? [] : [{
      id: lane.transactionId,
      startTs: lane.startTs,
      commitTs: lane.commitTs,
      mode: transactionMode,
      protocol: lane.protocol,
      phase: lane.stage,
      regionIds: lane.regions.map((region) => region.regionId),
      primaryRegionId: lane.regions.find((region) => region.role === 'primary')?.regionId,
    }])
  }
  // Lock Lab carries its own transactions with holder/waiter information.
  return []
}

function eventRegions(
  initial: readonly RegionState[],
  snapshot: TraceStateSnapshot,
): DiagnosticRegion[] {
  const details = new Map(snapshot.regions.map((region) => [region.regionId, region]))
  const { raftLab, protocolLab } = snapshot
  const failed = raftLab?.failedStoreId
  const protocolRegions = new Map(protocolLab?.lanes.flatMap((lane) =>
    lane.regions.map((region) => [region.regionId, region] as const)))
  return initial.map((region): DiagnosticRegion => {
    const detail = details.get(region.id)
    const protocol = protocolRegions.get(region.id)
    const peers = detail?.peers ?? region.peers
    const affected = failed && peers.some((peer) => peer.storeId === failed)
    const leaderStoreId = raftLab?.regionId === region.id
      ? raftLab.leaderStoreId
      : (detail?.leaderStoreId ?? region.leaderStoreId) === failed
        ? null
        : detail?.leaderStoreId ?? region.leaderStoreId
    const projected: DiagnosticRegion = {
      ...region,
      ...detail,
      leaderStoreId,
      peers: affected ? peers.map((peer) => peer.storeId === failed
        ? { ...peer, healthy: false }
        : peer) : peers,
      health: affected ? 'degraded' : region.health,
    }
    if (protocol && protocol.raft.index !== null) {
      // Protocol Lab has a private per-Region sequence. Its current operation
      // can be proposed without having crossed the commit or apply boundary.
      const { stage, index } = protocol.raft
      projected.commitIndex = stage === 'committed' || stage === 'applied' ? index : index - 1
      projected.appliedIndex = stage === 'applied' ? index : index - 1
    }
    return projected
  })
}

/**
 * Exact/previous cursors may consult only the independent scenario start and
 * the selected event. Only final cursors may use the live post-run state.
 */
export function diagnosticSnapshotAt(
  cursor: DiagnoseCursor,
  start: TiCityState | null,
  final: TiCityState,
): DiagnosticSnapshot {
  const { snapshot } = cursor
  const atEnd = cursor.resolution === 'final'
  const base = atEnd ? final : start
  if (!snapshot) return base ?? {}
  const { lockLab, raftLab, protocolLab, gcLab, tiflashMppLab } = snapshot
  const topology = base?.topology
  const failed = raftLab?.failedStoreId
  return {
    lockLab, raftLab, protocolLab, gcLab, tiflashMppLab,
    topology: topology && failed ? {
      ...topology,
      tikv: topology.tikv.map((node) =>
        node.id === failed ? { ...node, status: 'down' } : node),
    } : topology,
    transactions: atEnd ? final.transactions : eventTransactions(snapshot),
    regions: base ? eventRegions(base.regions, snapshot) : undefined,
    tiflash: base?.tiflash,
    // The logical version board does not report the live backlog counters.
    // Keep them unknown until the final state rather than guessing a count.
    gc: !atEnd && gcLab ? {
      safePoint: gcLab.safePoint.published,
      blockedByStartTs: gcLab.safePoint.blocked && gcLab.blocker.status === 'active'
        ? gcLab.blocker.startTs
        : null,
      collectedVersions: gcLab.storage.filteredVersionCount +
        gcLab.storage.gcKeyDeletedVersionCount,
    } : base?.gc,
  }
}
