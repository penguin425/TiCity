// SPDX-License-Identifier: Apache-2.0

import { afterEach, describe, expect, it, vi } from 'vitest'
import { installTestDom } from '../../../test/dom'

describe('Machine page navigation', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.resetModules()
  })

  it.each([
    ['?lang=en&scenario=commit-protocols&event=trace-1-event-68', 'commit-protocols', 68],
    ['?lang=en', 'cross-region-transaction', 1],
  ] as const)('keeps the URL and both destinations on the selected event for %s', async (query, scenario, first) => {
    const dom = installTestDom()
    const root = dom.mount('machine-app')
    const url = new URL('https://example.test/machine/' + query)
    dom.window.location.search = query
    vi.stubGlobal('location', url)
    vi.stubGlobal('history', {
      replaceState(_state: unknown, _title: string, value: URL) {
        url.href = value.href
      },
    })
    await import('./main')
    expect(dom.document.body.dataset.ready).toBe('true')
    function expectEvent(index: number) {
      for (const destination of ['city', 'diagnose']) {
        const link = root.querySelector(`[data-nav="${destination}"]`) as unknown as HTMLAnchorElement
        const target = new URL(link.href, url)
        expect(target.searchParams.get('scenario')).toBe(scenario)
        expect(target.searchParams.get('event')).toBe(`trace-1-event-${index}`)
        expect(target.searchParams.get('event')).toBe(url.searchParams.get('event'))
      }
    }
    expectEvent(first)
    root.querySelector('[data-action="step"]')!.click()
    expectEvent(first + 1)
    root.querySelector('[data-action="reset"]')!.click()
    expectEvent(1)
  })
})
