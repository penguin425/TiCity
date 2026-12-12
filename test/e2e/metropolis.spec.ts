// SPDX-License-Identifier: Apache-2.0

import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const ready = 'dialog.metro[open]:not([data-loading])'
const districts = '.metro-landmark:visible'

async function stopAfterLoad(page: Page) {
  await page.waitForSelector(ready)
  await page.evaluate(() => window.TICITY.world!.shell.stop())
}

// Keep the real WebGL renderer and OrbitControls. Only run a single frame when
// a change requires projection, so software-WebGL hosts can service UI tasks.
async function renderOnce(page: Page) {
  await page.evaluate(async () => {
    const shell = window.TICITY.world!.shell
    shell.start()
    await new Promise<void>(resolve => requestAnimationFrame(() => {
      shell.stop()
      resolve()
    }))
  })
}

test.use({ contextOptions: { reducedMotion: 'reduce' } })

test('Metropolis opens from Layout and preserves the canvas, panels and selected trace', async ({ page }) => {
  await page.setViewportSize({ width: 920, height: 550 })
  await page.goto('/?lang=en&scenario=tikv-failover&event=trace-1-event-16', { waitUntil: 'domcontentloaded' })
  const initial = await page.evaluateHandle(() => {
    const shell = window.TICITY.world!.shell
    shell.stop()
    window.TICITY.setControl('paused', true)
    return { canvas: shell.renderer.domElement, trace: window.TICITY.trace }
  })
  await page.locator('[data-action="panel-layout"]').click()
  await page.locator('[data-panel-minimize="trace"]').click()
  await page.locator('[data-action="panel-layout"]').click()
  await page.locator('[data-action="panel-metropolis"]').click()
  await stopAfterLoad(page)
  await expect(page).toHaveURL(/view=metropolis/)
  const result = await new AxeBuilder({ page }).include('.metro').analyze()
  const violations = result.violations.filter(item => item.impact === 'serious' || item.impact === 'critical')
  expect(violations).toEqual([])
  await expect(page.locator(districts)).toHaveCount(5)
  await page.locator('[data-district="pd"]').press('Enter')
  await renderOnce(page)
  await expect(page.locator('.metro aside')).toContainText('SQL rows never pass through PD')
  await expect(page.locator('.metro aside')).toContainText('MODEL / SIMULATED')
  await expect(page.locator(districts)).toHaveCount(0)
  await page.keyboard.press('Home')
  await renderOnce(page)
  await expect(page.locator(districts)).toHaveCount(5)
  const labels = page.locator('[data-metro="labels"]')
  await labels.click()
  await expect(page.locator('.metro header')).toBeHidden()
  await expect(page.locator(districts)).toHaveCount(0)
  await expect(page.locator('[data-metro="pause"]')).toHaveAccessibleName('Resume city animation')
  await page.locator('[data-metro="pause"]').click()
  await expect(page.locator('[data-metro="pause"]')).toHaveAccessibleName('Pause city animation')
  await page.keyboard.press('Escape')
  await page.evaluate(() => window.TICITY.world!.shell.stop())
  await expect(page.locator('.metro')).toBeHidden()
  await expect(page).not.toHaveURL(/view=metropolis/)
  await expect(page).toHaveURL(/event=trace-1-event-16/)
  await expect(page.locator('[data-panel-id="trace"][data-panel-minimized]')).toBeAttached()
  expect(await initial.evaluate(({ canvas, trace }) =>
    !!trace && trace === window.TICITY.trace && canvas === window.TICITY.world!.shell.renderer.domElement,
  )).toBe(true)
})

test('Japanese Metropolis link keeps all districts reachable on a portrait phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('/?view=metropolis&lang=ja', { waitUntil: 'domcontentloaded' })
  await stopAfterLoad(page)
  await expect(page.locator(ready)).toHaveAccessibleName('メトロポリス')
  const signs = page.locator(districts)
  await expect(signs).toHaveCount(5)
  expect(await signs.evaluateAll(nodes => nodes.every(node => {
    const { x, y, width, height } = node.getBoundingClientRect()
    return x >= 0 && y >= 0 && x + width <= innerWidth && y + height <= innerHeight &&
      node.contains(document.elementFromPoint(x + width / 2, y + height / 2))
  }))).toBe(true)
  const header = page.locator('[data-district="tidb"]')
  const before = await header.boundingBox()
  await page.keyboard.press('ArrowRight')
  await renderOnce(page)
  expect(await header.boundingBox()).not.toEqual(before)
  await page.locator('[data-metro="home"]').click()
  await renderOnce(page)
  await page.locator('[data-district="tiflash"]').click()
  await expect(page.locator('.metro aside')).toContainText('多数決には参加しません')
  await page.locator('[data-metro="exit"]').click()
  await page.evaluate(() => window.TICITY.world!.shell.stop())
  await expect(page.locator('[data-action="panel-layout"]')).toBeVisible()
})
