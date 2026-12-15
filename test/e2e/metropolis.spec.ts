// SPDX-License-Identifier: Apache-2.0

import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const ready = 'dialog.metro[open]:not([data-loading])'
const districts = '.metro-landmark:visible'

async function keyboardListeners(page: Page) {
  const session = await page.context().newCDPSession(page)
  try {
    const { result } = await session.send('Runtime.evaluate', { expression: 'document' })
    const { listeners } = await session.send('DOMDebugger.getEventListeners', { objectId: result.objectId! })
    return listeners.filter(l => l.useCapture && (l.type === 'keydown' || l.type === 'keyup'))
      .map(l => l.type).sort()
  } finally {
    await session.detach()
  }
}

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
  const keysBefore = await keyboardListeners(page)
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
  await expect(page.locator('.metro-heading')).toContainText('Timestamp allocation')
  await expect(page.locator('.metro-caption')).toContainText('SQL rows never pass through PD')
  await expect(page.locator('.metro-heading')).toContainText('MODEL / SIMULATED')
  await expect(page.locator('.metro-pin:visible')).toHaveCount(4)
  await expect(page.locator('[data-metro="pause"]')).toHaveAccessibleName('Play example')
  await page.locator('[data-metro="pause"]').click()
  await expect(page.locator('[data-metro="pause"]')).toHaveAccessibleName('Pause example')
  await page.keyboard.press('3')
  await renderOnce(page)
  await expect(page.locator('.metro-caption')).toContainText('18-bit')
  await expect(page.locator('[data-metro="pause"]')).toHaveAccessibleName('Play example')
  await expect(page.locator('[data-pin="2"]')).toHaveAttribute('aria-current', 'step')
  const inside = await new AxeBuilder({ page }).include('.metro').analyze()
  expect(inside.violations.filter(v => v.impact === 'serious' || v.impact === 'critical')).toEqual([])
  await page.locator('[data-metro="section"]').click()
  await renderOnce(page)
  await expect(page.locator('.metro aside')).toBeVisible()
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
  await page.keyboard.down('Control')
  await page.keyboard.press('Escape')
  await page.keyboard.up('Control')
  await page.evaluate(() => window.TICITY.world!.shell.stop())
  await expect(page.locator('.metro')).toBeHidden()
  expect(await keyboardListeners(page)).toEqual(keysBefore)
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
  await renderOnce(page)
  await expect(page.locator('.metro-caption')).toContainText('投票には参加しません')
  await expect(page.locator('.metro-pin:visible')).toHaveCount(4)
  await expect(page.locator('[data-pin="1"]')).toHaveAccessibleName(/^2 列スキャン/)
  await page.locator('[data-pin="1"]').click()
  await expect(page.locator('.metro-caption')).toContainText('必要な列だけ')
  await page.locator('[data-step="prev"]').click()
  await page.locator('[data-step="prev"]').click()
  await expect(page.locator('.metro-caption')).toContainText('キーごとに合計')
  await page.locator('[data-step="next"]').click()
  await expect(page.locator('[data-step="0"]')).toHaveAttribute('aria-current', 'step')
  await page.locator('[data-metro="section"]').click()
  await expect(page.locator('.metro aside')).toBeVisible()
  await expect(page.locator('.metro aside')).toContainText('多数決には参加しません')
  await page.locator('[data-metro="section"]').click()
  await page.locator('[data-inspect="tikv"]').click()
  await renderOnce(page)
  await page.locator('[data-step="2"]').click()
  await expect(page.locator('.metro-caption')).toContainText('過半数')
  await page.locator('[data-metro="labels"]').click()
  await expect(page.locator('.metro-interior')).toBeHidden()
  await expect(page.locator('[data-metro="home"]')).toBeVisible()
  await page.locator('[data-metro="exit"]').click()
  await page.evaluate(() => window.TICITY.world!.shell.stop())
  await expect(page.locator('[data-action="panel-layout"]')).toBeVisible()
})

test('A drag leaves the map open and the five buildings can be picked directly', async ({ page }) => {
  await page.setViewportSize({ width: 960, height: 540 })
  await page.goto('/?lang=en&view=metropolis', { waitUntil: 'domcontentloaded' })
  await stopAfterLoad(page)
  await page.mouse.move(408, 293)
  await expect(page.locator('.metro-stage')).toHaveAttribute('title', 'TiDB · Inside')
  await page.mouse.down()
  await page.mouse.move(498, 293, { steps: 3 })
  await page.mouse.move(408, 293, { steps: 3 })
  await page.mouse.up()
  await expect(page.locator('.metro-interior')).toBeHidden()
  await page.keyboard.press('Home')
  await renderOnce(page)
  // Screen coordinates in the opening pose, away from all DOM labels.
  const targets = [
    ['tidb', 408, 293], ['pd', 562, 100], ['tikv', 749, 300],
    ['tiflash', 202, 247], ['tiproxy', 232, 385],
  ] as const
  for (const [id, x, y] of targets) {
    if (id === 'tiproxy') await page.locator('[data-metro="labels"]').click()
    await page.mouse.click(x, y)
    await expect(page.locator(`[data-inspect="${id}"]`)).toHaveAttribute('aria-pressed', 'true')
    await renderOnce(page)
    await expect(page.locator('.metro-interior')).toBeVisible()
    await expect(page.locator('.metro-pin:visible')).toHaveCount(4)
    await page.locator('[data-metro="home"]').click()
    await renderOnce(page)
    if (id === 'tiproxy') {
      await expect(page.locator('[data-metro="labels"]')).toHaveAttribute('aria-pressed', 'false')
      await page.locator('[data-metro="labels"]').click()
      await renderOnce(page)
    }
    await expect(page.locator(districts)).toHaveCount(5)
  }
})
