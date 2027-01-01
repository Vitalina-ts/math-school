import AxeBuilder from '@axe-core/playwright'
import { expect, type Locator, type Page } from '@playwright/test'

export const harness = (query = '') =>
  `http://localhost:5175/tests/harness/index.html?${query}`

export const stage = (page: Page) => page.locator('main ul')
export const balloons = (page: Page) => stage(page).getByRole('button')
export const question = (page: Page) => page.getByRole('heading', { level: 1 })

export async function start(page: Page, url = '/play/demo') {
  await page.goto(url)
  await page.getByRole('button', { name: 'Почати гру' }).click()
  await expect(balloons(page).first()).toBeVisible()
}

/** Правильну відповідь рахуємо з умови, як учень: на сторінці її немає. */
export async function product(page: Page) {
  const [a, b] = (await question(page).innerText()).match(/\d+/g)!.map(Number)
  return String(a * b)
}

/** Відповідь без номера клавіші. */
export const answerText = (balloon: Locator) =>
  balloon.evaluate((element) =>
    [...element.querySelectorAll('span:not([aria-hidden])')]
      .at(-1)!
      .textContent!.trim(),
  )

export async function place(page: Page, wanted: 'right' | 'wrong') {
  await expect(balloons(page).first()).toBeVisible()
  const correct = await product(page)
  const texts = await Promise.all(
    (await balloons(page).all()).map((balloon) => answerText(balloon)),
  )
  expect(texts).toContain(correct)
  return texts.findIndex((text) => (text === correct) === (wanted === 'right'))
}

/** Середина видимої частини кульки, яка саме летить. */
export async function middle(page: Page, balloon: Locator) {
  await expect
    .poll(async () => {
      const box = (await balloon.boundingBox())!
      const field = (await stage(page).boundingBox())!
      const y = box.y + box.height / 2
      const height = page.viewportSize()!.height
      return (
        y > field.y + 10 && y < Math.min(field.y + field.height, height) - 10
      )
    })
    .toBe(true)
  const box = (await balloon.boundingBox())!
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

export type Pointer = 'mouse' | 'touch' | 'keyboard'

export async function answer(
  page: Page,
  wanted: 'right' | 'wrong',
  pointer: Pointer = 'keyboard',
) {
  const index = await place(page, wanted)
  if (pointer === 'keyboard') return page.keyboard.press(String(index + 1))
  const { x, y } = await middle(page, balloons(page).nth(index))
  if (pointer === 'mouse') await page.mouse.click(x, y)
  else await page.touchscreen.tap(x, y)
}

export const next = (page: Page) =>
  page.getByRole('button', { name: /^(Далі|До підсумку)$/ })

/** Дочекатися наступного завдання після «Правильно!». */
export async function right(page: Page, pointer?: Pointer) {
  const before = await question(page).innerText()
  await answer(page, 'right', pointer)
  await expect(page.getByText('Правильно!', { exact: true })).toBeVisible()
  await expect(question(page)).not.toHaveText(before)
}

export async function mistake(page: Page, pointer?: Pointer) {
  await answer(page, 'wrong', pointer)
  await expect(page.getByText('Неправильно')).toBeVisible()
}

export const sizes = [
  [360, 640],
  [390, 844],
  [768, 1024],
  [820, 1180],
  [1280, 800],
  [1440, 900],
]

export async function check(page: Page, name: string, game = false) {
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: `test-results/screens/${name}.png` })
  const problems = await page.evaluate((game) => {
    const width = document.documentElement.clientWidth
    const found: string[] = []
    if (document.documentElement.scrollWidth > width)
      found.push('прокрутка вбік')
    if (game && document.documentElement.scrollHeight > innerHeight)
      found.push('гра не вміщається по висоті')
    for (const element of document.querySelectorAll<HTMLElement>(
      'a, button, label:has(input)',
    )) {
      const box = element.getBoundingClientRect()
      const label = element.ariaLabel ?? element.innerText.trim()
      if (!box.width) continue
      if (box.width < 44 || box.height < 44)
        found.push(`мала ціль ${label} ${box.width}×${box.height}`)
      // Рядок, який гортають пальцем, може продовжуватися за краєм.
      let row = element.parentElement
      while (
        row &&
        !(
          /auto|scroll/.test(getComputedStyle(row).overflowX) &&
          row.scrollWidth > row.clientWidth
        )
      )
        row = row.parentElement
      if (!row && (box.left < 0 || box.right > width + 0.5))
        found.push(`за краєм ${label}`)
    }
    return found
  }, game)
  expect(problems, name).toEqual([])
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(
    violations.map(({ id, nodes }) => `${id}: ${nodes[0].html}`),
    name,
  ).toEqual([])
}

/* «Паровозик» */
export const tracks = (page: Page) => page.locator('[data-track]')
export const track = (page: Page, text: string) =>
  page.getByRole('radio', { name: new RegExp(`: ${text}$`) })
export const wagonsInTrain = (page: Page) => page.locator('[data-wagon]')
export const moving = (page: Page) => page.locator('[data-moving]')
export const couple = (page: Page) =>
  page.getByRole('button', { name: 'Зчепити' })

export async function startTrain(page: Page, url = '/play/train') {
  await page.goto(url)
  await page.getByRole('button', { name: 'Почати гру' }).click()
  await expect(tracks(page).first()).toBeVisible()
}

/** Номер колії з правильною чи неправильною відповіддю, від нуля. */
export async function findTrack(page: Page, wanted: 'right' | 'wrong') {
  await expect(tracks(page).first()).toBeVisible()
  const correct = await product(page)
  const names = await page
    .getByRole('radio')
    .evaluateAll((all) =>
      all.map((one) => one.closest('label')!.innerText.split('\n')),
    )
  const index = names.findIndex(
    (parts) =>
      parts.some((part) => part.trim() === correct) === (wanted === 'right'),
  )
  expect(index).toBeGreaterThanOrEqual(0)
  return index
}

/** Обрати колію і зчепити одним способом керування. */
export async function deliver(
  page: Page,
  wanted: 'right' | 'wrong',
  pointer: Pointer = 'keyboard',
) {
  const index = await findTrack(page, wanted)
  if (pointer === 'keyboard') {
    await page.keyboard.press(String(index + 1))
    await page.keyboard.press('Enter')
  } else if (pointer === 'mouse') {
    await tracks(page).nth(index).click()
    await couple(page).click()
  } else {
    await tracks(page).nth(index).tap()
    await couple(page).tap()
  }
}
