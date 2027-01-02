import { expect, type Page } from '@playwright/test'
import { harness, product, type Pointer } from './helpers'

export const options = (page: Page) => page.locator('[data-answer]')
export const nitro = (page: Page) =>
  page.getByRole('button', { name: /^Нітро/ })
export const verdict = (page: Page) =>
  page.getByText(/^(Правильно!|Неправильно)$/)
export const paused = (page: Page) => page.getByRole('dialog')
export const raceUrl = (query = '') => harness(`template=race&${query}`)

/** Завдання вже приймає відповіді: перші 0,4 с минули. */
export const ready = (page: Page) =>
  expect(page.locator('[data-race][data-ready]')).toBeVisible()

export async function startRace(page: Page, url = '/play/race') {
  await page.goto(url)
  await page.getByRole('button', { name: 'Почати гру' }).click()
  await ready(page)
}

/** Чверті відрізка, які машина справді проїхала. */
export const wayOf = async (page: Page, who = 'blue') =>
  Number(await page.locator(`[data-who="${who}"]`).getAttribute('data-way'))
export const ways = (page: Page) =>
  page
    .locator('[data-who]')
    .evaluateAll((all) =>
      Object.fromEntries(
        all.map((one) => [
          one.getAttribute('data-who')!,
          Number(one.getAttribute('data-way')),
        ]),
      ),
    )

export async function findOption(page: Page, wanted: 'right' | 'wrong') {
  const correct = await product(page)
  const texts = await options(page)
    .locator('[data-fit]')
    .evaluateAll((all) =>
      all.map((one) => (one as HTMLElement).innerText.trim()),
    )
  expect(texts).toContain(correct)
  return texts.findIndex((text) => (text === correct) === (wanted === 'right'))
}

export async function use(page: Page, pointer: Pointer) {
  if (pointer === 'keyboard') await page.keyboard.press('KeyN')
  else if (pointer === 'mouse') await nitro(page).click()
  else await nitro(page).tap()
}

export async function answerRace(
  page: Page,
  wanted: 'right' | 'wrong',
  pointer: Pointer = 'keyboard',
) {
  await ready(page)
  const index = await findOption(page, wanted)
  if (pointer === 'keyboard') await page.keyboard.press(String(index + 1))
  else if (pointer === 'mouse') await options(page).nth(index).click()
  else await options(page).nth(index).tap()
}

/**
 * Зіграти: '+' правильна, '-' помилка, великі 'P' і 'M' — те саме з нітро.
 * Після останньої відповіді зупиняється: далі фініш або підсумок.
 */
export async function play(
  page: Page,
  text: string,
  pointer: Pointer = 'keyboard',
) {
  for (const [i, one] of [...text].entries()) {
    await ready(page)
    if ('PM'.includes(one)) {
      await use(page, pointer)
      await expect(nitro(page)).toHaveAttribute('aria-pressed', 'true')
    }
    const before = await page.getByRole('heading', { level: 1 }).innerText()
    await answerRace(page, '+P'.includes(one) ? 'right' : 'wrong', pointer)
    if ('-M'.includes(one)) {
      const next = page.getByRole('button', { name: /^(Далі|До підсумку)$/ })
      await expect(next).toBeVisible()
      if (pointer === 'keyboard') await page.keyboard.press('Enter')
      else if (pointer === 'mouse') await next.click()
      else await next.tap()
    }
    if (i < text.length - 1)
      await expect(page.getByRole('heading', { level: 1 })).not.toHaveText(
        before,
      )
  }
}
