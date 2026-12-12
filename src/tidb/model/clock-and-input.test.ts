// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest'
import { FixedStepClock } from './clock'
import { createTiDBSimulation } from './simulation'
import { CONTROL_LIMITS, DEFAULT_TIDB_CONTROLS } from './controls'

describe('clock and public controls', () => {
  it('advances 300 seconds identically in one batch, by seconds or by frames', () => {
    const advance = (count: number) => {
      const sim = createTiDBSimulation()
      sim.setControl('qps', 0)
      for (let i = 0; i < count; i++) sim.update(300 / count)
      expect(sim.state.tick).toBe(9_000)
      return sim.state
    }
    const single = advance(1)
    for (const parts of [43, 300, 9_000, 18_000]) expect(advance(parts)).toEqual(single)
  })

  it('retains fractional frame time across manual steps and pauses', () => {
    const sim = createTiDBSimulation()
    for (let i = 0; i < 73; i++) {
      if (i === 37) {
        sim.setPlayback('step')
        sim.update(100)
        sim.setPlayback('slow')
      }
      sim.update(1 / 73)
    }
    expect(sim.state.tick).toBe(31)
  })

  it('counts tiny steps once and rejects unbounded updates before mutation', () => {
    const sim = createTiDBSimulation({ fixedStepSeconds: 1e-12 })
    sim.update(1e-12)
    expect(sim.state.tick).toBe(1)
    expect(() => sim.update(1)).toThrow(RangeError)
    expect(sim.state.tick).toBe(1)
    expect(() => createTiDBSimulation({ fixedStepSeconds: Number.MAX_VALUE })).toThrow(RangeError)
  })

  it('checks the aggregate work budget before consuming time', () => {
    const clock = new FixedStepClock(200)
    expect(() => clock.advance(200_000_000, 1, 5_000)).toThrow(RangeError)
    expect(clock.advance(100, 1, 5_000)).toBe(0)
    expect(clock.advance(100, 1, 5_000)).toBe(1)
  })

  it('validates JavaScript callers against the same ranges and choices as the UI', () => {
    const sim = createTiDBSimulation()
    sim.setControl('qps', -5)
    expect(sim.state.controls.qps).toBe(CONTROL_LIMITS.qps[0])
    sim.setControl('playbackSpeed', 50)
    expect(sim.state.controls.playbackSpeed).toBe(CONTROL_LIMITS.playbackSpeed[1])
    sim.reset()
    expect(() => sim.setControl('qps', NaN)).toThrow(RangeError)
    // @ts-expect-error Untyped caller to window.TICITY.
    expect(() => sim.setControl('qps', '10')).toThrow(RangeError)
    // @ts-expect-error Untyped caller to window.TICITY.
    expect(() => sim.setControl('readPolicy', 'nearest')).toThrow(RangeError)
    expect(sim.state.controls).toEqual(DEFAULT_TIDB_CONTROLS)
  })

  it('keeps the guide baseline independent of the completed trace and its consumers', () => {
    const sim = createTiDBSimulation()
    expect(sim.scenarioStartState).toBeNull()
    sim.runScenario('hotspot-split')
    const initial = sim.scenarioStartState!
    expect(initial.lastTrace).toBeNull()
    expect(initial.regions).toHaveLength(36)
    expect(sim.state.regions).toHaveLength(37)
    initial.regions.length = 0
    expect(sim.scenarioStartState!.regions).toHaveLength(36)
    sim.reset()
    expect(sim.scenarioStartState).toBeNull()
  })

  it('records routing policy and latency without SQL or literals', () => {
    const sim = createTiDBSimulation()
    const read = () => sim.submitSql('SELECT * FROM accounts WHERE id = 791034').receipt!.replay
    const leader = read()
    sim.setControl('readPolicy', 'follower')
    sim.setControl('networkLatencyMs', 81)
    const follower = read()
    expect(follower).toMatchObject({ readPolicy: 'follower', networkLatencyMs: 81 })
    expect(follower).not.toEqual(leader)
    expect(JSON.stringify(follower)).not.toMatch(/SELECT|791034|WHERE/i)
  })
})
