import { expect, type Page } from '@playwright/test'
import { harness, product, type Pointer } from './helpers'

export const holes = (page: Page) => page.locator('[data-hole]')
export const field = (page: Page) => page.locator('[data-mole-field]')
export const more = (page: Page) =>
  page.getByRole('button', { name: 'Наступні' })
export const moleUrl = (query = '') => harness(`template=mole&${query}`)

/** Завдання вже приймає відповіді: перші 0,4 с минули. */
export const ready = (page: Page) =>
  expect(page.locator('[data-mole-field][data-ready]')).toBeVisible()

export async function startMole(page: Page, url = '/play/mole') {
  await page.goto(url)
  await page.getByRole('button', { name: 'Почати гру' }).click()
  await ready(page)
}

/** Керований час: сам він не йде. */
export async function frozenMole(page: Page, query = '') {
  await page.clock.install()
  await page.clock.resume()
  await page.goto(moleUrl(query))
  // Як loadGame.ts: формули й шрифти власної гри готові ще до її початку.
  await page.evaluate(() =>
    (
      window as unknown as { loadTools: (texts: string[]) => Promise<unknown> }
    ).loadTools(['{1/2}']),
  )
  // Поле завантажується окремо, і React чекає на нього теж за часом.
  await page.getByRole('button', { name: 'Почати гру' }).click()
  await expect(holes(page).first()).toBeVisible()
  await page.getByRole('button', { name: 'Вийти' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Вийти' }).click()
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 10_000)
  await page.getByRole('button', { name: 'Почати гру' }).click()
  await expect(holes(page).first()).toBeVisible()
}

/**
 * Провести час дрібними кроками: таймер, який ставить React, зʼявляється
 * лише після перемальовування, а за один стрибок його не буває.
 */
export async function run(page: Page, ms: number, step = 50) {
  for (let left = ms; left > 0; left -= step)
    await page.clock.runFor(Math.min(left, step))
}

/** Вести час, доки не настане потрібне. */
export async function until(page: Page, met: () => Promise<boolean>) {
  for (let i = 0; i < 300; i++) {
    if (await met()) return
    await run(page, 100)
  }
  throw new Error('Не дочекалися')
}

export const states = (page: Page) =>
  holes(page).evaluateAll((all) =>
    all.map((one) => one.getAttribute('data-state')),
  )
export const turnOf = async (page: Page) =>
  Number(await field(page).getAttribute('data-turn'))

/** Тексти табличок, яких видно зараз. undefined — таблички не видно. */
export const texts = (page: Page) =>
  holes(page).evaluateAll((all) =>
    all.map((one) =>
      one.querySelector<HTMLElement>('[data-fit]')?.innerText.trim(),
    ),
  )

/** Дочекатися всіх відповідей. За ходом годинника стежить tick. */
export async function learn(
  page: Page,
  tick = () => page.waitForTimeout(50) as Promise<unknown>,
) {
  const known: (string | undefined)[] = []
  for (let i = 0; i < 400; i++) {
    for (const [hole, text] of (await texts(page)).entries())
      known[hole] = text ?? known[hole]
    if (known.every((text) => text !== undefined)) return known
    if ((await more(page).count()) && i % 4 === 3)
      await page.keyboard.press('KeyN')
    await tick()
  }
  throw new Error(`Не всі кроти вийшли: ${known.join(', ')}`)
}

export async function findHole(
  page: Page,
  wanted: 'right' | 'wrong',
  tick?: () => Promise<unknown>,
) {
  const correct = await product(page)
  const known = await learn(page, tick)
  expect(known).toContain(correct)
  return known.findIndex((text) => (text === correct) === (wanted === 'right'))
}

export async function pick(page: Page, hole: number, pointer: Pointer) {
  if (pointer === 'keyboard') await page.keyboard.press(String(hole + 1))
  else if (pointer === 'mouse') await holes(page).nth(hole).click()
  else await holes(page).nth(hole).tap()
}

export async function answerMole(
  page: Page,
  wanted: 'right' | 'wrong',
  pointer: Pointer = 'keyboard',
) {
  await ready(page)
  await pick(page, await findHole(page, wanted), pointer)
}

/** Зіграти: '+' правильна, '-' помилка. Після останньої зупиняється. */
export async function play(
  page: Page,
  text: string,
  pointer: Pointer = 'keyboard',
) {
  for (const [i, one] of [...text].entries()) {
    const title = page.getByRole('heading', { level: 1 })
    const before = await title.innerText()
    await answerMole(page, one === '+' ? 'right' : 'wrong', pointer)
    if (one === '-') {
      const next = page.getByRole('button', { name: /^(Далі|До підсумку)$/ })
      await expect(next).toBeVisible()
      if (pointer === 'keyboard') await page.keyboard.press('Enter')
      else if (pointer === 'mouse') await next.click()
      else await next.tap()
    }
    if (i < text.length - 1) await expect(title).not.toHaveText(before)
  }
}
