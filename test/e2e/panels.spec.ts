// SPDX-License-Identifier: Apache-2.0
// TiCity changes Copyright 2026 TiCity contributors.

import { expect, test, type Locator, type Page } from '@playwright/test'

const layout = 'button[data-action="panel-layout"]'
const trace = '[data-panel-id="trace"]'
const edit = 'button[data-panel-edit="trace"]'
const move = 'button[data-panel-move="trace"]'
const resize = 'button[data-panel-resize="trace"]'
const done = 'button[data-action="panel-done"]'
const storageKey = 'ticity:panel-layout:v1'

async function ready(page: Page) {
  // Exercise the real City UI without continuous software-WebGL submissions.
  await page.evaluate(() => {
    window.TICITY.world!.shell.stop()
    window.TICITY.setControl('paused', true)
  })
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true')
  await expect(page.locator(trace)).toBeVisible()
}

async function box(locator: Locator) {
  const bounds = await locator.boundingBox()
  if (!bounds) throw new Error(`Expected a visible panel or handle: ${locator}`)
  return bounds
}

async function drag(page: Page, selector: string, dx: number, dy: number) {
  const { x, y, width, height } = await box(page.locator(selector))
  const cx = Math.round(x + width / 2)
  const cy = Math.round(y + height / 2)
  await page.mouse.move(cx, cy)
  await page.mouse.down()
  await page.mouse.move(cx + dx, cy + dy, { steps: 4 })
  await page.mouse.up()
}

test('City panels minimize individually and hide together without replacing the scene', async ({ page }) => {
  await page.goto('/?lang=en&scenario=tikv-failover&event=trace-1-event-16', { waitUntil: 'domcontentloaded' })
  await ready(page)
  const original = await page.evaluateHandle(() => ({
    canvas: window.TICITY.world!.shell.renderer.domElement,
    trace: window.TICITY.trace,
  }))
  const menu = page.locator(layout)
  const dialog = page.locator('dialog[open]')
  for (const id of ['trace', 'dashboard', 'lab']) {
    const panel = page.locator(`[data-panel-id="${id}"]:visible`)
    await expect(panel).toBeVisible()
    await menu.press('Enter')
    await dialog.locator(`button[data-panel-minimize="${id}"]`).click()
    await expect(dialog).toHaveCount(0)
    await expect(panel).toHaveCount(0)
    await expect(page.locator(`[data-panel-id="${id}"][data-panel-minimized]`).first()).toBeAttached()
    await page.locator(`[data-panel-restore="${id}"]:visible`).click()
    await expect(panel).toBeVisible()
  }

  for (const viaEscape of [true, false]) {
    await menu.click()
    await dialog.locator('[data-action="panel-hide-all"]').click()
    await expect(page.locator('[data-panel-id]:visible, .tidb-world-label:visible')).toHaveCount(0)
    await expect(page.locator('.tidb-world canvas')).toBeVisible()
    const restore = page.locator('[data-action="panel-show-all"]')
    await expect(restore).toBeVisible()
    if (viaEscape) await page.keyboard.press('Escape')
    else await restore.click()
    await expect(menu).toBeVisible()
    await expect(page.locator(trace)).toBeVisible()
    await expect(page.locator('[data-panel-id="lab"]:visible')).toBeVisible()
  }
  expect(await original.evaluate(({ canvas, trace }) =>
    canvas === window.TICITY.world!.shell.renderer.domElement && trace === window.TICITY.trace,
  )).toBe(true)
})

test('City panel geometry follows mouse and keyboard, survives reload, fits the viewport and resets', async ({ page }) => {
  await page.goto('/?lang=en', { waitUntil: 'domcontentloaded' })
  await ready(page)
  const dock = page.locator(trace)
  await page.locator(layout).click()
  await page.locator(edit).click()
  await expect(page.locator('.tidb-panel-menu')).not.toBeVisible()
  await expect(page.locator(move)).toBeVisible()
  await page.locator(move).press('ArrowUp')
  await expect(page.locator(`${trace}[data-panel-floating]`)).toBeVisible()

  const start = await box(dock)
  await page.locator(move).press('ArrowLeft')
  await page.locator(move).press('Shift+ArrowUp')
  await page.locator(resize).press('ArrowLeft')
  await page.locator(resize).press('Shift+ArrowRight')
  await expect.poll(() => box(dock)).toEqual({
    ...start, x: start.x - 10, y: start.y - 1, width: start.width - 9,
  })

  await drag(page, move, -36, -48)
  await drag(page, resize, -32, 16)
  await expect.poll(() => box(dock)).toEqual({
    x: start.x - 46, y: start.y - 49, width: start.width - 41, height: start.height + 16,
  })
  await page.locator(done).click()
  const saved = await box(dock)
  expect(await page.evaluate((key) => localStorage.getItem(key), storageKey)).toBeTruthy()
  await page.reload({ waitUntil: 'domcontentloaded' })
  await ready(page)
  await expect.poll(() => box(dock)).toEqual(saved)
  await page.setViewportSize({ width: 390, height: 667 })
  await expect.poll(() => dock.evaluate((node) => {
    const rect = node.getBoundingClientRect()
    return rect.left >= 0 && rect.top >= 0 && rect.right <= innerWidth && rect.bottom <= innerHeight
  })).toBe(true)

  await page.locator(layout).click()
  await page.locator('[data-action="panel-reset"]').click()
  await expect(page.locator('dialog[open], [data-panel-floating], [data-panel-minimized]')).toHaveCount(0)
  await expect(dock).toBeVisible()
  expect(await page.evaluate((key) => localStorage.getItem(key), storageKey)).toBeNull()
})

test.describe('City panel touch controls', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 667 } })

  test('small screens keep layout controls reachable when browser storage is blocked', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() { throw new DOMException('Storage unavailable', 'SecurityError') },
      })
    })
    await page.setViewportSize({ width: 320, height: 568 })
    await page.goto('/?lang=en&scenario=tikv-failover&event=trace-1-event-16', { waitUntil: 'domcontentloaded' })
    await ready(page)
    const menu = page.locator(layout)
    await page.locator('[data-view="fly"]').tap()
    const pad = page.locator('[data-panel-id="movement"]')
    const lab = page.locator('[data-panel-id="lab"]:visible')
    const keys = await box(pad)
    const details = await box(lab)
    expect(keys.y + keys.height).toBeLessThanOrEqual(details.y)
    expect(details.y + details.height).toBeLessThanOrEqual((await box(page.locator(trace))).y)

    await menu.tap()
    await page.locator('[data-panel-edit="movement"]').tap()
    await page.locator('[data-panel-resize="movement"]').press('ArrowLeft')
    await page.locator(done).tap()
    expect(await pad.evaluate(node => node.scrollHeight <= node.clientHeight)).toBe(true)
    await menu.tap()
    await page.locator('[data-panel-minimize="movement"]').tap()
    await expect(pad).toBeHidden()
    await page.locator('[data-panel-restore="movement"]').tap()
    await expect(pad).toBeVisible()
    await page.locator('[data-view="walk"]').tap()
    await expect(pad.locator('button:visible')).toHaveCount(5)

    await menu.tap()
    await page.locator('[data-panel-edit="navigation"]').tap()
    await drag(page, '[data-panel-move="navigation"]', -48, -6)
    await page.locator(done).tap()
    await menu.tap()
    await page.locator('[data-action="panel-reset"]').tap()
    await expect(page.locator('[data-panel-floating]')).toHaveCount(0)
    await page.locator('[data-action="panel"]').tap()
    await menu.tap()
    await page.locator('[data-panel-minimize="controls"]').tap()
    await expect(page.locator('.tidb-ui-host')).toBeHidden()
    await page.locator('[data-panel-restore="controls"]').tap()
    await expect(page.locator('.tidb-ui-host')).toBeVisible()
  })

  test('a touch drag moves the trace without scrolling the page', async ({ page }) => {
    await page.goto('/?lang=ja', { waitUntil: 'domcontentloaded' })
    await ready(page)
    await page.locator(layout).tap()
    await page.locator(edit).tap()
    const dock = page.locator(trace)
    const before = await box(dock)
    const handle = await box(page.locator(move))
    const x = Math.round(handle.x + handle.width / 2)
    const y = Math.round(handle.y + handle.height / 2)
    const scroll = await page.evaluate(() => scrollY)
    // Browser-dispatched touch input exercises native pointer capture.
    const session = await page.context().newCDPSession(page)
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
    await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - 56 }] })
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await session.detach()
    await expect.poll(async () => (await box(dock)).y).toBeLessThan(before.y - 32)
    expect(await page.evaluate(() => scrollY)).toBe(scroll)
    await page.locator(done).tap()
    await expect(page.locator(`${trace}[data-panel-floating]`)).toBeVisible()
  })
})
