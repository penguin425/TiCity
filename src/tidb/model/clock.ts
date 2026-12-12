// SPDX-License-Identifier: Apache-2.0

import { CONTROL_LIMITS } from './controls'

const MAX_STEPS_PER_UPDATE = 1_000_000
const MAX_STATEMENTS_PER_UPDATE = 5_000_000
const MAX_STATEMENTS_PER_STEP = 1_000_000

/** Accumulate elapsed ticks separately from manual steps and the model's TSO. */
export class FixedStepClock {
  private elapsed = 0
  private correction = 0
  private issued = 0

  constructor(readonly secondsPerStep = 1 / 30) {
    if (!Number.isFinite(secondsPerStep) || secondsPerStep <= 0) {
      throw new RangeError('fixedStepSeconds must be a positive finite number.')
    }
    if (secondsPerStep * CONTROL_LIMITS.qps[1] > MAX_STATEMENTS_PER_STEP) {
      throw new RangeError('fixedStepSeconds exceeds the per-step workload budget.')
    }
  }

  reset(): void {
    this.elapsed = this.correction = this.issued = 0
  }

  advance(seconds: number, speed: number, qps: number): number {
    if (!Number.isFinite(seconds) || seconds < 0) {
      throw new RangeError('deltaSeconds must be a non-negative finite number.')
    }
    if (seconds === 0 || speed === 0) return 0

    // Kahan summation keeps fractional frames across updates. Round only at
    // the boundary of an integer tick, never using an epsilon in seconds.
    const increment = seconds * speed / this.secondsPerStep - this.correction
    const elapsed = this.elapsed + increment
    const tolerance = Math.min(1e-6, 4 * Number.EPSILON * elapsed)
    const whole = Math.floor(elapsed + tolerance)
    const steps = whole - this.issued
    if (!Number.isSafeInteger(whole) || steps > MAX_STEPS_PER_UPDATE) {
      throw new RangeError('Advance at most 1,000,000 fixed steps per update.')
    }
    if (steps * this.secondsPerStep * qps > MAX_STATEMENTS_PER_UPDATE) {
      throw new RangeError('Advance at most 5,000,000 background statements per update.')
    }
    this.correction = (elapsed - this.elapsed) - increment
    this.elapsed = elapsed
    this.issued = whole
    return steps
  }
}
