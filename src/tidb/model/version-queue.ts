/*
 * SPDX-License-Identifier: Apache-2.0
 */

/** Aggregate counts only. No keys, SQL, or individual versions are retained. */
interface VersionBatch {
  readonly enqueuedAt: number
  readyAt: number
  ts: number
  versions: number
}

export const MAX_VERSION_BATCHES = 4_096

/** FIFO for the live model's TiFlash deadlines and compact GC time buckets. */
export class VersionQueue {
  private readonly batches: VersionBatch[] = []
  private head = 0

  get length(): number {
    return this.batches.length - this.head
  }

  get oldest(): Readonly<VersionBatch> | undefined {
    return this.batches[this.head]
  }

  enqueue(enqueuedAt: number, readyAt: number, ts: number, versions: number): void {
    const tail = this.batches.at(-1)
    // Decreasing the lag cannot let new writes overtake older commits.
    if (tail && readyAt <= tail.readyAt) {
      tail.ts = Math.max(tail.ts, ts)
      tail.versions += versions
      return
    }
    if (this.batches.length === MAX_VERSION_BATCHES) this.compact()
    this.batches.push({ enqueuedAt, readyAt, ts, versions })
  }

  removeOldest(): void {
    if (!this.length) return
    this.head++
    if (this.head === this.batches.length) this.clear()
  }

  clear(): void {
    this.batches.length = 0
    this.head = 0
  }

  private compact(): void {
    // Reclaim consumed slots. For very long delays or tiny steps, also group
    // adjacent deadlines over at most 1/2048 of the current time span. Keep
    // the head fixed so repeated compaction cannot postpone it indefinitely.
    const span = this.batches.at(-1)!.readyAt - this.batches[this.head].readyAt
    const width = this.length > MAX_VERSION_BATCHES / 2 ? 2 * span / MAX_VERSION_BATCHES : 0
    let through = -Infinity
    let kept = 0
    for (let index = this.head; index < this.batches.length; index++) {
      const batch = this.batches[index]
      if (batch.readyAt > through) {
        this.batches[kept++] = batch
        through = index === this.head ? batch.readyAt : batch.readyAt + width
      } else {
        // Preserve the oldest enqueue time and wait for the latest deadline.
        const previous = this.batches[kept - 1]
        previous.readyAt = batch.readyAt
        previous.ts = Math.max(previous.ts, batch.ts)
        previous.versions += batch.versions
      }
    }
    this.batches.length = kept
    this.head = 0
  }
}
