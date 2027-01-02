import { expect, test, type Page } from '@playwright/test'
import {
  answer,
  answerText,
  balloons,
  deliver,
  harness,
  mistake,
  next,
  place,
  product,
  question,
  right,
  stage,
  start,
  type Pointer,
} from './helpers'
import { answerMaze } from './maze.helpers'
import { answerMole } from './mole.helpers'
import { answerRace } from './race.helpers'

for (const pointer of ['mouse', 'touch', 'keyboard'] as Pointer[]) {
  test.describe(`керування: ${pointer}`, () => {
    if (pointer === 'touch')
      test.use({
        hasTouch: true,
        isMobile: true,
        viewport: { width: 390, height: 844 },
      })

    test('уся гра з однією помилкою', async ({ page }) => {
      await page.goto('/')
      const press = (name: string | RegExp, role: 'link' | 'button') => {
        const target = page.getByRole(role, { name })
        return pointer === 'mouse'
          ? target.click()
          : pointer === 'touch'
            ? target.tap()
            : target.press('Enter')
      }
      await press(/^Таблиця множення\s*: Повітряні кульки/, 'link')
      await press('Почати гру', 'button')
      await mistake(page, pointer)
      await expect(
        page.getByRole('img', { name: 'Життя: 2 з 3' }),
      ).toBeVisible()
      await press('Далі', 'button')
      for (let i = 0; i < 7; i++) await right(page, pointer)
      await expect(question(page)).toHaveText('Гру пройдено!')
      await expect(page.getByText('7 з 8', { exact: true })).toBeVisible()
      await press('Повторити 1 помилку', 'button')
      await expect(question(page)).toHaveText('4 × 7 = ?')
      await right(page, pointer)
      await expect(page.getByText('1 з 1', { exact: true })).toBeVisible()
      await press('Грати ще раз', 'button')
      await expect(page.getByText(/1 з 8/)).toBeVisible()
    })
  })
}

test('лише Tab і Enter: кулька під фокусом стоїть і видима', async ({
  page,
}) => {
  await start(page)
  // Фокус стоїть на умові, тож кульки — одразу за нею.
  await page.keyboard.press('Tab')
  const first = balloons(page).first()
  await expect(first).toBeFocused()
  await expect(first).toHaveCSS('animation-name', 'none')
  await expect(first).toBeInViewport({ ratio: 1 })
  await page.keyboard.press('Enter')
  await expect(page.getByText(/^(Правильно!|Неправильно)$/)).toBeVisible()
})

test('помилка: правильна відповідь, пояснення, фокус на «Далі»', async ({
  page,
}) => {
  await start(page)
  const correct = await product(page)
  await mistake(page)
  await expect(page.getByText('Правильна відповідь:')).toContainText(correct)
  await expect(page.getByText('Перевірте: 28 : 7 = 4.')).toBeVisible()
  await expect(next(page)).toBeFocused()
  await page.keyboard.press('1')
  await expect(page.getByRole('img', { name: 'Життя: 2 з 3' })).toBeVisible()
})

test('життя скінчилися: гра завершується, пропущені не стають помилками', async ({
  page,
}) => {
  await start(page)
  for (let i = 0; i < 3; i++) {
    await mistake(page)
    await next(page).click()
  }
  await expect(question(page)).toHaveText('Життя скінчилися')
  await expect(question(page)).toBeFocused()
  await expect(page.getByText('без відповіді: 5')).toBeVisible()
  await page.getByRole('button', { name: 'Повторити 3 помилки' }).click()
  await expect(page.getByText(/1 з 3/)).toBeVisible()
  await expect(page.getByRole('img', { name: 'Життя: 3 з 3' })).toBeVisible()
})

test('пауза зупиняє кульки, відповіді й час', async ({ page }) => {
  await page.clock.install()
  await start(page, harness('count=1'))
  await page.keyboard.press('Escape')
  const dialog = page.getByRole('dialog', { name: 'Пауза' })
  await expect(dialog).toBeVisible()
  const y = async () => (await balloons(page).first().boundingBox())!.y
  // Chrome спиняє анімацію на кілька кадрів пізніше, ніж зʼявляється вікно.
  await balloons(page)
    .first()
    .evaluate((one) => Promise.all(one.getAnimations().map((a) => a.ready)))
  const before = await y()
  await page.clock.runFor(60_000)
  await page.waitForTimeout(300)
  expect(await y()).toBe(before)
  await page.keyboard.press('1')
  await expect(page.getByText(/^(Правильно!|Неправильно)$/)).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await page.waitForTimeout(300)
  expect(await y()).not.toBe(before)
  await answer(page, 'right')
  await page.clock.runFor(1500)
  await expect(question(page)).toHaveText('Гру пройдено!')
  await expect(page.getByText(/Час 0:0\d/)).toBeVisible()
})

test('пауза під час «Правильно!» не дає перейти далі', async ({ page }) => {
  await start(page)
  await answer(page, 'right')
  await page.getByRole('button', { name: 'Пауза' }).click()
  await page.waitForTimeout(1500)
  await expect(question(page)).toHaveText('4 × 7 = ?')
  await page.getByRole('button', { name: 'Грати далі' }).click()
  await expect(question(page)).toHaveText('6 × 9 = ?')
})

test('вихід питає згоди й повертає на початок', async ({ page }) => {
  await start(page)
  const leave = page.getByRole('button', { name: 'Вийти', exact: true })
  await leave.click()
  await page.getByRole('button', { name: 'Грати далі' }).click()
  await expect(leave).toBeFocused()
  await leave.click()
  await page
    .getByRole('dialog', { name: 'Вийти з гри?' })
    .getByRole('button', { name: 'Вийти' })
    .click()
  await expect(question(page)).toHaveText('Таблиця множення')
  await expect(question(page)).toBeFocused()
})

test('підказка відкривається, ховається й не переходить до іншого завдання', async ({
  page,
}) => {
  await start(page)
  const hint = page.getByRole('button', { name: 'Підказка' })
  await hint.click()
  await expect(page.getByText('4 × 7 — це двічі по 2 × 7.')).toBeVisible()
  await hint.click()
  await expect(page.getByText('4 × 7 — це двічі по 2 × 7.')).toBeHidden()
  await hint.click()
  await right(page)
  await expect(hint).toHaveAttribute('aria-expanded', 'false')
})

test('«Без руху» зупиняє кульки, а відповідати можна', async ({ page }) => {
  await page.goto('/play/demo')
  await page.getByRole('switch', { name: /Без руху/ }).click()
  await page.getByRole('button', { name: 'Почати гру' }).click()
  const boxes = () =>
    balloons(page).evaluateAll((all) =>
      all.map((one) => one.getBoundingClientRect().y),
    )
  await expect(balloons(page)).toHaveCount(4)
  const before = await boxes()
  await page.waitForTimeout(500)
  expect(await boxes()).toEqual(before)
  await right(page, 'mouse')
})

test('вимкнена в системі анімація теж зупиняє кульки', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/play/demo')
  await expect(page.getByRole('switch', { name: /Без руху/ })).toBeChecked()
  await expect(page.getByRole('switch')).toBeDisabled()
  await page.getByRole('button', { name: 'Почати гру' }).click()
  await expect(balloons(page).first()).toHaveCSS('animation-name', 'none')
})

test('кульки рухаються, і кожна повертається', async ({ page }) => {
  await start(page)
  const y = async () => (await balloons(page).first().boundingBox())!.y
  const before = await y()
  await expect.poll(y).toBeLessThan(before - 20)
  await expect(balloons(page).first()).toHaveCSS(
    'animation-iteration-count',
    'infinite',
  )
})

test('правильну відповідь не видно з місця, кольору, розміру чи коду сторінки', async ({
  page,
}) => {
  test.setTimeout(90_000)
  const rounds = 80
  const counts = [0, 0, 0, 0]
  const looks = new Set<string>()
  await page.goto('/play/demo')
  for (let i = 0; i < rounds; i++) {
    await page.getByRole('button', { name: 'Почати гру' }).click()
    await expect(balloons(page)).toHaveCount(4)
    const correct = await product(page)
    const found = await balloons(page).evaluateAll((all) =>
      all.map((balloon) => {
        const clone = balloon.closest('li')!.cloneNode(true) as HTMLElement
        const text = [...clone.querySelectorAll('span:not([aria-hidden])')].at(
          -1,
        )!
        const value = text.textContent!.trim()
        text.textContent = ''
        const { width, height } = balloon.getBoundingClientRect()
        return {
          value,
          look: `${clone.outerHTML} ${Math.round(width)}x${Math.round(height)}`,
        }
      }),
    )
    const index = found.findIndex(({ value }) => value === correct)
    counts[index]++
    // Без самої відповіді вигляд місця щоразу той самий, хоч би що там стояло.
    looks.add(found.map(({ look }) => look).join('\n'))
    await page.getByRole('button', { name: 'Вийти', exact: true }).click()
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Вийти' })
      .click()
  }
  expect([...looks]).toHaveLength(1)
  // Чесний розподіл — по 20; межу 6 випадково переходять рідше ніж раз на 10 000.
  for (const count of counts) expect(count).toBeGreaterThan(5)
})

test('дроби й формули читаються, шрифт у всіх кульок однаковий', async ({
  page,
}) => {
  await start(page, '/play/fractions')
  await expect(page.locator('main ul .katex')).toHaveCount(4)
  await expect(question(page).locator('.katex')).not.toHaveCount(0)
  await expect(question(page)).toHaveAccessibleName('1/2 + 1/4 = ?')
  await expect(
    page.getByRole('button', { name: '3/4', exact: true }),
  ).toHaveCount(1)
  const sizes = await page
    .locator('main ul .katex')
    .evaluateAll((all) => all.map((one) => getComputedStyle(one).fontSize))
  expect(new Set(sizes).size).toBe(1)
  await start(page, harness('texts&still'))
  const texts = await page
    .locator('main ul button > span > span')
    .evaluateAll((all) => all.map((one) => getComputedStyle(one).fontSize))
  expect(new Set(texts).size).toBe(1)
})

test('пробний шаблон з іншою механікою працює без змін плеєра', async ({
  page,
}) => {
  await page.goto(harness('template=probe&count=2'))
  await expect(page.getByText('Обкладинка проби')).toBeVisible()
  await page.getByRole('button', { name: 'Почати гру' }).click()
  await expect(page.getByText('Відвезіть правильну відповідь')).toBeVisible()
  const track = page.getByTestId('track')
  await expect(track).toHaveText('колія: 0/0/2')
  const cargo = page.getByTestId('cargo')
  const load = async (wanted: boolean) => {
    const correct = await product(page)
    while (((await cargo.innerText()) === correct) !== wanted)
      await page.getByRole('button', { name: 'Інший вантаж' }).click()
    await page.getByRole('button', { name: 'Везти' }).click()
  }
  await load(false)
  await expect(track).toHaveText('колія: 0/1/2 стоїть')
  await next(page).click()
  await load(true)
  await expect(track).toHaveText('колія: 1/2/2 їде')
  await expect(page.getByText('1 з 2', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Повторити 1 помилку' }).click()
  await expect(track).toHaveText('колія: 0/0/1')
})

test('багато життів показуємо числом', async ({ page }) => {
  await start(page, harness('lives=9'))
  await expect(page.getByRole('img', { name: 'Життя: 9 з 9' })).toHaveText(
    '9 з 9',
  )
})

test('текст кульки — лише відповідь', async ({ page }) => {
  await start(page)
  for (const balloon of await balloons(page).all())
    await expect(balloon).toHaveAccessibleName(await answerText(balloon))
})

for (const [width, height] of [
  [390, 844],
  [1280, 800],
  [568, 320],
]) {
  test(`повідомлення не закриває поля гри, ${width}×${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height })
    await start(page, harness('still'))
    const index = await place(page, 'wrong')
    await page.keyboard.press(String(index + 1))
    await expect(next(page)).toBeVisible()
    const field = (await stage(page).boundingBox())!
    for (const part of [page.getByText('Неправильно'), next(page)]) {
      const box = (await part.boundingBox())!
      expect(
        box.y >= field.y + field.height || box.y + box.height <= field.y,
      ).toBe(true)
    }
  })
}

/** Вкладку сховали чи повернули. Саму вкладку Playwright не ховає. */
const hide = (page: Page, hidden: boolean) =>
  page.evaluate((hidden) => {
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      value: hidden,
    })
    document.dispatchEvent(new Event('visibilitychange'))
  }, hidden)

/** Відповісти в будь-якій грі. Номер варіанта беремо з розмітки гри. */
const submit = {
  balloons: (page: Page, wanted: 'right' | 'wrong') => answer(page, wanted),
  train: (page: Page, wanted: 'right' | 'wrong') => deliver(page, wanted),
  maze: (page: Page, wanted: 'right' | 'wrong') => answerMaze(page, wanted),
  race: (page: Page, wanted: 'right' | 'wrong') => answerRace(page, wanted),
  mole: (page: Page, wanted: 'right' | 'wrong') => answerMole(page, wanted),
}

for (const template of ['balloons', 'train', 'maze', 'race', 'mole'] as const) {
  const open = async (page: Page, query = '') => {
    await page.goto(harness(`template=${template}${query}`))
    await page.getByRole('button', { name: 'Почати гру' }).click()
  }
  const verdict = (page: Page) => page.getByText(/^(Правильно!|Неправильно)$/)
  const dialog = (page: Page) => page.getByRole('dialog', { name: 'Пауза' })

  test(`фонова вкладка ставить на паузу: ${template}`, async ({ page }) => {
    await page.clock.install()
    await open(page, '&count=1')
    const lives = page.getByRole('img', { name: /^Життя/ })
    const before = await lives.getAttribute('aria-label')
    await hide(page, true)
    await expect(dialog(page)).toBeVisible()
    await page.keyboard.press('1')
    await page.keyboard.press('Enter')
    await page.clock.runFor(60_000)
    await expect(verdict(page)).toHaveCount(0)
    await hide(page, false)
    await page.clock.runFor(5_000)
    // Повернення саме гри не продовжує, Esc теж: лише «Продовжити».
    await expect(dialog(page)).toBeVisible()
    for (let i = 0; i < 3; i++) await page.keyboard.press('Escape')
    await expect(dialog(page)).toBeVisible()
    await expect(lives).toHaveAttribute('aria-label', before!)
    await dialog(page).getByRole('button', { name: 'Продовжити' }).click()
    await expect(dialog(page)).toBeHidden()
  })

  test(`фон посеред відповіді нічого не завершує: ${template}`, async ({
    page,
  }) => {
    await open(page)
    await expect(page.locator('[data-fit]').first()).toBeVisible()
    await submit[template](page, 'right')
    await hide(page, true)
    await expect(dialog(page)).toBeVisible()
    // Рух, похвала й перехід разом коротші за 4 секунди.
    await page.waitForTimeout(4000)
    await expect(page.getByText('1 з 3')).toBeVisible()
    await hide(page, false)
    await page.waitForTimeout(1500)
    await expect(page.getByText('1 з 3')).toBeVisible()
    await dialog(page).getByRole('button', { name: 'Продовжити' }).click()
    await expect(page.getByText('2 з 3')).toBeVisible({ timeout: 10_000 })
  })
}

test('час у фоні не входить у час гри', async ({ page }) => {
  await page.clock.install()
  await page.goto(harness('count=1&still'))
  await page.getByRole('button', { name: 'Почати гру' }).click()
  await expect(balloons(page).first()).toBeVisible()
  await hide(page, true)
  await page.clock.runFor(600_000)
  await hide(page, false)
  await page.getByRole('button', { name: 'Продовжити' }).click()
  await answer(page, 'wrong')
  await page.clock.runFor(1000)
  await next(page).click()
  await expect(page.getByText(/Час 0:0\d/)).toBeVisible()
})
