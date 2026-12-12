// SPDX-License-Identifier: Apache-2.0

import { expect, it } from 'vitest'

import { TIDB_SCENARIOS } from '../model/scenarios'
import { createTiDBSimulation } from '../model/simulation'
import type { TraceTiFlashMppReadGate } from '../model/types'
import { createTiDBSceneGraph } from '../world/city'
import { createTraceFlows } from './trace-flows'

const gateRank: Record<TraceTiFlashMppReadGate, number> = {
  unchecked: 0,
  safe_ts_checked: 1,
  read_index_requested: 2,
  read_index_returned: 3,
  waiting_applied: 4,
  ready: 5,
  mvcc_checked: 6,
  validated: 7,
}

it('never rewinds Region replication or snapshot readiness while stepping City forward', () => {
  const city = createTiDBSceneGraph()
  const flows = createTraceFlows(city)
  const simulation = createTiDBSimulation({ seed: 425 })
  try {
    for (const { id } of TIDB_SCENARIOS) {
      const receipt = simulation.runScenario(id)
      flows.play(receipt)
      const progress = new Map<string, number>()
      const observe = (key: string, value: number) => {
        const label = `${id} ${flows.playback.event?.id} ${key}`
        expect(value, label).toBeGreaterThanOrEqual(progress.get(key) ?? 0)
        progress.set(key, value)
      }
      for (let step = 0; step < receipt.events.length; step++) {
        const event = flows.playback.event!
        for (const region of event.snapshot?.regions ?? []) {
          observe(`commit ${region.regionId}`, region.commitIndex)
          observe(`apply ${region.regionId}`, region.appliedIndex)
        }
        for (const learner of event.snapshot?.tiflashMppLab?.learners ?? []) {
          observe(`learner ${learner.regionId}`, learner.learnerAppliedIndex)
          observe(`gate ${learner.regionId}`, gateRank[learner.readGate])
        }
        if (event === receipt.events.at(-1)) break
        flows.step(1)
      }
      expect(flows.playback.event, id).toBe(receipt.events.at(-1))
    }
  } finally {
    flows.dispose()
    city.dispose()
  }
})
