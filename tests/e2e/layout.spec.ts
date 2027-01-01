import { expect, test } from '@playwright/test'
import {
  balloons,
  check,
  sizes,
  harness,
  mistake,
  next,
  start,
} from './helpers'

for (const theme of ['light', 'dark'] as const) {
  for (const [width, height] of sizes) {
    test(`${width} ${theme}`, async ({ page }) => {
      test.setTimeout(60_000)
      const name = (screen: string) => `${screen}-${width}-${theme}`
      await page.setViewportSize({ width, height })
      await page.emulateMedia({ colorScheme: theme })
      await page.goto('/')
      await check(page, name('home'))
      await page.goto('/play/demo')
      await check(page, name('start'))
      await start(page, '/play/demo')
      await check(page, name('game'), true)
      const rows = await page
        .locator('main > header button')
        .evaluateAll((all) => all.map((one) => one.getBoundingClientRect().top))
      expect(new Set(rows).size, 'кнопки смуги в один ряд').toBe(1)
      await mistake(page)
      await check(page, name('mistake'), true)
      await next(page).click()
      await page.keyboard.press('Escape')
      await check(page, name('pause'), true)
      await page.keyboard.press('Escape')
      for (let i = 0; i < 2; i++) {
        await mistake(page)
        await next(page).click()
      }
      await check(page, name('result'))
      await start(page, '/play/fractions')
      await expect(page.locator('main ul .katex')).toHaveCount(4)
      await check(page, name('fractions'), true)

      // Без руху всі кульки цілком на екрані й не накладаються.
      await start(page, harness('still'))
      const boxes = await balloons(page).evaluateAll((all) =>
        all.map((one) => one.getBoundingClientRect().toJSON() as DOMRect),
      )
      for (const [i, a] of boxes.entries()) {
        expect(a.top).toBeGreaterThan(0)
        expect(a.bottom).toBeLessThan(height)
        for (const b of boxes.slice(i + 1))
          expect(
            a.right <= b.left || b.right <= a.left || a.bottom <= b.top,
          ).toBe(true)
      }
      await check(page, name('still'), true)
      await start(page, harness('texts&still'))
      await check(page, name('texts'))
    })
  }
}

for (const [width, height] of [
  [667, 375],
  [568, 320],
]) {
  test(`телефон боком ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await start(page, '/play/demo')
    await check(page, `game-landscape-${width}`, true)
    // Усі відповіді в одному ряду: у кожної своє місце зліва направо.
    const boxes = await balloons(page).evaluateAll((all) =>
      all.map((item) => item.getBoundingClientRect().toJSON() as DOMRect),
    )
    expect(boxes).toHaveLength(4)
    for (const [place, box] of boxes.entries()) {
      if (place > 0) expect(box.left).toBeGreaterThan(boxes[place - 1].left)
    }
    await mistake(page)
    await check(page, `mistake-landscape-${width}`)
  })
}
