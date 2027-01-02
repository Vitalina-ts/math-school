import { expect, test, type Page } from '@playwright/test'
import {
  check,
  deliver,
  findTrack,
  harness,
  moving,
  next,
  product,
  question,
  sizes,
  startTrain,
  track,
  tracks,
  wagonsInTrain,
  type Pointer,
} from './helpers'

const lives = (page: Page, count: number) =>
  expect(page.getByRole('img', { name: `Життя: ${count} з 3` })).toBeVisible()
const verdict = (page: Page) => page.getByText(/^(Правильно!|Неправильно)$/)
const loco = (page: Page) =>
  page.locator('[data-loco]').evaluate((one) => {
    const { x, y } = one.getBoundingClientRect()
    return `${x} ${y}`
  })
const leave = async (page: Page) => {
  await page.getByRole('button', { name: 'Вийти', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Вийти' }).click()
}

for (const pointer of ['mouse', 'touch', 'keyboard'] as Pointer[]) {
  test.describe(`паровозик, керування: ${pointer}`, () => {
    if (pointer === 'touch')
      test.use({
        hasTouch: true,
        isMobile: true,
        viewport: { width: 390, height: 844 },
      })

    test('уся гра з однією помилкою, фінал і повтор', async ({ page }) => {
      test.setTimeout(45_000)
      const press = (name: string | RegExp, role: 'link' | 'button') => {
        const target = page.getByRole(role, { name })
        return pointer === 'mouse'
          ? target.click()
          : pointer === 'touch'
            ? target.tap()
            : target.press('Enter')
      }
      await page.goto('/')
      await press(/Таблиця множення.*Паровозик/, 'link')
      await press('Почати гру', 'button')
      await deliver(page, 'wrong', pointer)
      await lives(page, 2)
      await press('Далі', 'button')
      await expect(wagonsInTrain(page)).toHaveCount(0)
      for (let i = 1; i <= 7; i++) {
        await expect(page.getByText(`${i + 1} з 8`)).toBeVisible()
        await deliver(page, 'right', pointer)
        // Після кожної правильної відповіді рівно на вагон більше.
        if (i < 7) await expect(wagonsInTrain(page)).toHaveCount(i)
      }
      await expect(question(page)).toHaveText('Потяг вирушає!')
      await press('Пропустити', 'button')
      await expect(question(page)).toHaveText('Гру пройдено!')
      await expect(page.getByText('7 з 8', { exact: true })).toBeVisible()
      await press('Повторити 1 помилку', 'button')
      await expect(question(page)).toHaveText('4 × 7 = ?')
      await expect(wagonsInTrain(page)).toHaveCount(0)
      await lives(page, 3)
    })
  })
}

test('вибір колії нічого не вирішує, скільки б разів його змінили', async ({
  page,
}) => {
  await startTrain(page)
  // Без колії Enter і кнопка лише пояснюють, що робити.
  await page.keyboard.press('Enter')
  await expect(
    page.getByRole('status').getByText('Спершу оберіть'),
  ).toHaveCount(1)
  await page
    .getByRole('button', { name: 'Спершу оберіть колію' })
    .click({ force: true })
  for (const key of ['1', '2', '3', '4', '4', '2']) {
    await page.keyboard.press(key)
    await expect(page.getByRole('radio').nth(+key - 1)).toBeChecked()
  }
  await page.keyboard.press('ArrowDown')
  await expect(page.getByRole('radio').nth(2)).toBeChecked()
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowUp')
  await expect(page.getByRole('radio').nth(3)).toBeChecked()
  await tracks(page).nth(0).dblclick()
  await tracks(page).nth(0).dblclick()
  await page.waitForTimeout(400)
  await expect(verdict(page)).toHaveCount(0)
  await expect(moving(page)).toHaveCount(0)
  await lives(page, 3)
  await expect(page.getByText('1 з 8')).toBeVisible()
})

test('швидкі повторні натискання — одна відповідь і одне життя', async ({
  page,
}) => {
  await startTrain(page)
  const index = await findTrack(page, 'wrong')
  await page.keyboard.press(String(index + 1))
  // Усе в одному кадрі: швидше за будь-яку людину.
  await page.evaluate(() => {
    const button = [...document.querySelectorAll('button')].find(
      ({ innerText }) => innerText === 'Зчепити',
    )!
    for (let i = 0; i < 5; i++) {
      button.click()
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
      window.dispatchEvent(new KeyboardEvent('keydown', { key: '1' }))
    }
  })
  await lives(page, 2)
  await next(page).evaluate((button: HTMLButtonElement) => {
    button.click()
    button.click()
    button.click()
  })
  await expect(page.getByText('2 з 8')).toBeVisible()
  await page.waitForTimeout(500)
  await expect(page.getByText('2 з 8')).toBeVisible()
  await lives(page, 2)
  // Вибір не перейшов на нове завдання.
  await expect(page.locator('input[type=radio]:checked')).toHaveCount(0)
  await expect(
    page.getByRole('button', { name: 'Оберіть колію' }),
  ).toBeVisible()
})

for (const moment of [150, 950, 1400]) {
  test(`пауза через ${moment} мс після «Зчепити» спиняє потяг`, async ({
    page,
  }) => {
    await page.clock.install()
    await startTrain(page)
    await deliver(page, 'right')
    await page.clock.runFor(moment)
    await page.keyboard.press('Escape')
    const dialog = page.getByRole('dialog', { name: 'Пауза' })
    await expect(dialog).toBeVisible()
    const before = await loco(page)
    await page.clock.runFor(60_000)
    expect(await loco(page)).toBe(before)
    await expect(moving(page)).toHaveCount(1)
    await expect(wagonsInTrain(page)).toHaveCount(0)
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    // Далі з того самого місця, а не спочатку: лишилося 1800 − moment.
    await page.clock.runFor(1800 - moment + 100)
    await expect(moving(page)).toHaveCount(0)
    await expect(wagonsInTrain(page)).toHaveCount(1)
    await expect(question(page)).toHaveText('4 × 7 = ?')
    await page.clock.runFor(700)
    await expect(question(page)).toHaveText('6 × 9 = ?')
    await expect(wagonsInTrain(page)).toHaveCount(1)
  })
}

test('пауза після зчеплення не дає перейти далі', async ({ page }) => {
  await page.clock.install()
  await startTrain(page)
  await deliver(page, 'right')
  await page.clock.runFor(2000)
  await expect(moving(page)).toHaveCount(0)
  await page.keyboard.press('Escape')
  await page.clock.runFor(10_000)
  await expect(question(page)).toHaveText('4 × 7 = ?')
  await page.keyboard.press('Escape')
  await page.clock.runFor(700)
  await expect(question(page)).toHaveText('6 × 9 = ?')
})

test('останній вагон зчіплюється до кінця, і лише тоді фінал і підсумок', async ({
  page,
}) => {
  await page.clock.install()
  await startTrain(page, harness('template=train&count=1'))
  await page.clock.runFor(2000)
  await deliver(page, 'right')
  await page.clock.runFor(1600)
  await expect(moving(page)).toHaveCount(1)
  await expect(question(page)).toHaveText('4 × 7 = ?')
  await page.clock.runFor(300)
  await expect(moving(page)).toHaveCount(0)
  await expect(wagonsInTrain(page)).toHaveCount(1)
  await expect(question(page)).toHaveText('4 × 7 = ?')
  await page.clock.runFor(700)
  await expect(question(page)).toHaveText('Потяг вирушає!')
  await expect(question(page)).toBeFocused()
  await expect(page.getByText('Правильних відповідей: 1 з 1')).toBeVisible()
  await page.clock.runFor(2500)
  await expect(question(page)).toHaveText('Потяг вирушає!')
  await page.clock.runFor(1500)
  await expect(question(page)).toHaveText('Гру пройдено!')
  // Рух і фінал у час гри не йдуть.
  await expect(page.getByText(/Час 0:0[2-3]/)).toBeVisible()
})

test('фінал пропускає Esc; без життів або без вагонів його немає', async ({
  page,
}) => {
  await startTrain(page, harness('template=train&count=1&speed=fast'))
  await deliver(page, 'right')
  await expect(question(page)).toHaveText('Потяг вирушає!')
  await page.keyboard.press('Escape')
  await expect(question(page)).toHaveText('Гру пройдено!')

  await startTrain(page, harness('template=train&count=1&speed=fast'))
  await deliver(page, 'wrong')
  await next(page).click()
  await expect(question(page)).toHaveText('Гру пройдено!')

  await startTrain(page, harness('template=train&count=3&lives=1&speed=fast'))
  await deliver(page, 'right')
  await expect(page.getByText('2 з 3')).toBeVisible()
  await deliver(page, 'wrong')
  await next(page).click()
  await expect(question(page)).toHaveText('Життя скінчилися')
})

test('вихід посеред руху чи похвали не лишає подій новій грі', async ({
  page,
}) => {
  await page.clock.install()
  await startTrain(page)
  for (const wait of [300, 2000]) {
    await deliver(page, 'right')
    await page.clock.runFor(wait)
    await leave(page)
    await page.getByRole('button', { name: 'Почати гру' }).click()
    await expect(tracks(page).first()).toBeVisible()
    await page.clock.runFor(10_000)
    await expect(question(page)).toHaveText('4 × 7 = ?')
    await expect(verdict(page)).toHaveCount(0)
    await expect(wagonsInTrain(page)).toHaveCount(0)
    await expect(page.locator('input[type=radio]:checked')).toHaveCount(0)
    await lives(page, 3)
  }
})

test('запізнілі події шаблону не діють на інше завдання й проходження', async ({
  page,
}) => {
  await page.goto(harness('template=late'))
  const press = (name: string) =>
    page.getByRole('button', { name, exact: true }).click()
  await press('Почати гру')
  await press('Так')
  await expect(verdict(page)).toHaveText('Правильно!')
  // Плеєр чекає на кінець руху скільки треба.
  await page.waitForTimeout(1500)
  await expect(question(page)).toHaveText('q1')
  await press('Завершити')
  await expect(question(page)).toHaveText('q2')
  // У q2 такі самі номери варіантів, як у q1.
  await press('Старі відповіді')
  await page.waitForTimeout(200)
  await expect(verdict(page)).toHaveCount(0)
  await press('Ні')
  await expect(verdict(page)).toHaveText('Неправильно')
  // Завершення чужого руху «Далі» не відкриває.
  await press('Завершити q1')
  await page.waitForTimeout(200)
  await expect(next(page)).toHaveCount(0)
  await press('Завершити')
  await next(page).click()
  await expect(question(page)).toHaveText('q3')
  await lives(page, 2)
  await leave(page)
  await press('Почати гру')
  await expect(question(page)).toHaveText('q1')
  await press('Старі відповіді')
  await page.waitForTimeout(300)
  await expect(question(page)).toHaveText('q1')
  await lives(page, 3)
})

test('старе завершення після поточного не ховає «Далі» й не спиняє переходу', async ({
  page,
}) => {
  const press = (name: string) =>
    page.getByRole('button', { name, exact: true }).click()
  await page.clock.install()
  await page.goto(harness('template=late'))
  await press('Почати гру')
  // Час рухає лише тест: інакше перехід міг би випередити клік.
  await page.clock.pauseAt(Date.now() + 60_000)
  await press('Так')
  await press('Завершити')
  await page.clock.runFor(700)
  await expect(question(page)).toHaveText('q2')
  // Помилка: «Далі» зʼявилося й лишається після старого та повторного сигналу.
  await press('Ні')
  await press('Завершити')
  await expect(next(page)).toBeVisible()
  await press('Завершити')
  await press('Старі завершення')
  // Саме старий сигнал останній: свіжий приховав би помилку.
  await press('Завершити q1')
  await page.clock.runFor(100)
  await expect(next(page)).toBeVisible()
  await next(page).click()
  await expect(question(page)).toHaveText('q3')
  // Правильно: старі сигнали не скасовують і не подовжують переходу.
  await press('Так')
  await press('Завершити')
  await page.clock.runFor(400)
  await press('Завершити')
  await press('Завершити q1')
  await page.clock.runFor(250)
  await expect(question(page)).toHaveText('Гру пройдено!')
  // Сигнал із попереднього проходження не діє в новому.
  await press('Грати ще раз')
  await press('Так')
  await press('Старі завершення')
  await page.clock.runFor(2000)
  await expect(question(page)).toHaveText('q1')
  await press('Завершити')
  await page.clock.runFor(700)
  await expect(question(page)).toHaveText('q2')
})

test('«Без руху»: вагон одразу в потязі, фінал чекає на учня', async ({
  page,
}) => {
  await page.goto(harness('template=train&count=2'))
  await page.getByRole('switch', { name: /Без руху/ }).click()
  await page.getByRole('button', { name: 'Почати гру' }).click()
  await expect(tracks(page).first()).toBeVisible()
  await deliver(page, 'right')
  await expect(wagonsInTrain(page)).toHaveCount(1, { timeout: 400 })
  await expect(moving(page)).toHaveCount(0)
  await expect(question(page)).toHaveText('6 × 9 = ?')
  expect(
    await page.evaluate(
      () =>
        document.getAnimations().filter((one) => one instanceof CSSAnimation)
          .length,
    ),
  ).toBe(0)
  await deliver(page, 'right')
  await expect(question(page)).toHaveText('Потяг вирушає!')
  const before = await page.locator('[data-departure]').innerHTML()
  await page.waitForTimeout(3500)
  expect(await page.locator('[data-departure]').innerHTML()).toBe(before)
  await page.getByRole('button', { name: 'До підсумку' }).click()
  await expect(question(page)).toHaveText('Гру пройдено!')
})

test('вимкнена в системі анімація діє і в паровозику', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await startTrain(page)
  await deliver(page, 'right')
  await expect(wagonsInTrain(page)).toHaveCount(1, { timeout: 400 })
})

test('«Вчасно»: вимкнено — відліку немає; увімкнено — запізнення безкарне', async ({
  page,
}) => {
  await page.clock.install()
  await startTrain(page, harness('template=train&count=3'))
  await expect(page.getByRole('timer')).toHaveCount(0)
  // Правило вмикає викладач: учень його бачить, але не змінює.
  await page.goto(harness('template=train&count=3&schedule'))
  await expect(page.getByText(/^Вчасно: /)).toBeVisible()
  await expect(page.getByText(/Поспішати не треба/)).toHaveCount(0)
  await expect(page.getByRole('switch')).toHaveCount(1)
  await expect(page.getByRole('switch', { name: /Без руху/ })).toBeVisible()
  await page.getByRole('button', { name: 'Почати гру' }).click()
  const timer = page.getByRole('timer')
  await expect(timer).toHaveText('Відправлення: 40 с')
  await page.clock.runFor(10_000)
  await expect(timer).toHaveText(/Відправлення: (30|31) с/)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: 'Пауза' })).toBeVisible()
  const left = await timer.innerText()
  await page.clock.runFor(100_000)
  await expect(timer).toHaveText(left)
  await page.keyboard.press('Escape')
  await deliver(page, 'right')
  await page.clock.runFor(1900)
  // Прапорець — жовтий контур у смужці потяга.
  const flags = wagonsInTrain(page).locator('path[d^="M0 0v-20"]')
  await expect(flags).toHaveCount(1)
  await page.clock.runFor(700)
  await expect(question(page)).toHaveText('6 × 9 = ?')
  await page.clock.runFor(45_000)
  await expect(timer).toHaveText('Можна не поспішати')
  await lives(page, 3)
  await deliver(page, 'right')
  await page.clock.runFor(1900)
  await expect(wagonsInTrain(page)).toHaveCount(2)
  await expect(flags).toHaveCount(1)
  await lives(page, 3)
})

test('правильної відповіді не видно з місця, вигляду чи розмітки', async ({
  page,
}) => {
  test.setTimeout(60_000)
  const rounds = 40
  const counts = [0, 0, 0, 0]
  const looks = new Set<string>()
  await page.goto('/play/train')
  for (let i = 0; i < rounds; i++) {
    await page.getByRole('button', { name: 'Почати гру' }).click()
    await expect(tracks(page)).toHaveCount(4)
    counts[await findTrack(page, 'right')]++
    looks.add(
      await page.locator('fieldset').evaluate((fieldset) => {
        const texts = [...fieldset.querySelectorAll('label')].map((label) =>
          label.innerText.split('\n').find((part) => /^\d{2}$/.test(part)),
        )
        // Без самих чисел усі розклади мають виглядати однаково.
        return texts.reduce<string>(
          (html, text) => html.replaceAll(`>${text}<`, '>N<'),
          fieldset.innerHTML,
        )
      }),
    )
    await leave(page)
  }
  expect([...looks]).toHaveLength(1)
  // Чесний розподіл — по 10; жодного разу з 40 трапляється рідше ніж раз на 20 000.
  for (const count of counts) expect(count).toBeGreaterThan(0)
})

test('після помилки позначено обраний і правильний вагони', async ({
  page,
}) => {
  await startTrain(page)
  const correct = await product(page)
  await deliver(page, 'wrong')
  await expect(page.getByText('Правильна відповідь:')).toContainText(correct)
  await expect(next(page)).toBeFocused()
  await expect(
    tracks(page).filter({ hasText: correct }).locator('.bg-\\[\\#1b6f49\\]'),
  ).toHaveCount(1)
  await expect(tracks(page).locator('.bg-\\[\\#b3202a\\] svg')).toHaveCount(1)
})

test('набори на 12 і 50 завдань: смужка не виходить за край', async ({
  page,
}) => {
  test.setTimeout(45_000)
  await page.clock.install()
  await page.setViewportSize({ width: 360, height: 640 })
  for (const many of [12, 50]) {
    await startTrain(page, harness(`template=train&still&many=${many}`))
    for (let i = 1; i < many; i++) {
      await track(page, String(i)).focus()
      await page.keyboard.press('Space')
      await page.keyboard.press('Enter')
      await page.clock.runFor(700)
      await expect(page.getByText(`${i + 1} з ${many}`)).toBeVisible()
    }
    await expect(page.getByText(`Вагонів у потязі: ${many - 1}`)).toHaveCount(1)
    await expect(wagonsInTrain(page)).toHaveCount(7)
    await expect(page.getByText(`+${many - 8}`)).toBeVisible()
    await check(page, `train-many-${many}`, true)
  }
})

test('колій стільки, скільки відповідей; той самий набір іде в обох іграх', async ({
  page,
}) => {
  const seen: string[][] = []
  for (const template of ['balloons', 'train']) {
    await page.goto(harness(`texts&still&template=${template}`))
    await page.getByRole('button', { name: 'Почати гру' }).click()
    const options = page.locator('main ul button, [data-track]')
    await expect(options).toHaveCount(3)
    const texts = await options.allInnerTexts()
    seen.push([
      await question(page).innerText(),
      ...['360 градусів', '180 градусів', 'залежить від сторін'].filter((one) =>
        texts.some((text) => text.includes(one)),
      ),
    ])
    if (template === 'train') {
      await track(page, '360 градусів').focus()
      await page.keyboard.press('Space')
      await page.keyboard.press('Enter')
      await expect(page.getByText('2 з 2')).toBeVisible()
      await expect(options).toHaveCount(2)
    }
  }
  expect(seen[0]).toHaveLength(4)
  expect(seen[1]).toEqual(seen[0])
})

test('дроби видно повністю на найвужчих екранах', async ({ page }) => {
  for (const [width, height, digit] of [
    [360, 640, 18],
    [568, 320, 16],
    [667, 375, 18],
  ]) {
    await page.setViewportSize({ width, height })
    await startTrain(page, '/play/train-fractions')
    await expect(page.locator('[data-track] .katex')).toHaveCount(4)
    await page.evaluate(() => document.fonts.ready)
    await expect(track(page, '3/4')).toHaveCount(1)
    const found = await page.locator('[data-track]').evaluateAll((all) =>
      all.map((label) => {
        const digits = [...label.querySelectorAll('.mfrac .mord .mord')]
        const body = label
          .querySelector('.katex')!
          .closest('.overflow-hidden')!
          .getBoundingClientRect()
        const range = document.createRange()
        return digits.map((one) => {
          range.selectNodeContents(one)
          const size = parseFloat(getComputedStyle(one).fontSize)
          const box = range.getBoundingClientRect()
          // Рядок вищий за цифру: сама цифра — середні 0,7 його висоти.
          const middle = (box.top + box.bottom) / 2
          return {
            size,
            inside:
              middle - size * 0.35 >= body.top &&
              middle + size * 0.35 <= body.bottom,
          }
        })
      }),
    )
    for (const digits of found) {
      expect(digits.length).toBeGreaterThanOrEqual(2)
      for (const { size, inside } of digits) {
        expect(size, `${width}×${height}`).toBeGreaterThanOrEqual(digit)
        expect(inside, `${width}×${height}`).toBe(true)
      }
    }
  }
})

for (const theme of ['light', 'dark'] as const) {
  for (const [width, height] of [...sizes, [667, 375], [568, 320]]) {
    test(`паровозик ${width}×${height} ${theme}`, async ({ page }) => {
      test.setTimeout(60_000)
      const name = (screen: string) => `train-${screen}-${width}-${theme}`
      await page.setViewportSize({ width, height })
      await page.emulateMedia({ colorScheme: theme })
      await page.goto('/play/train-fractions')
      await check(page, name('start'))
      await startTrain(page, '/play/train-fractions')
      await expect(page.locator('[data-track] .katex')).toHaveCount(4)
      await page.waitForTimeout(500)
      await check(page, name('fractions'), true)

      await startTrain(page, harness('template=train&count=2&speed=fast'))
      await page.waitForTimeout(500)
      await tracks(page).nth(1).click()
      await check(page, name('picked'), true)
      await deliver(page, 'wrong')
      await expect(next(page)).toBeVisible()
      await check(page, name('mistake'))
      await next(page).click()
      await page.keyboard.press('Escape')
      await check(page, name('pause'), true)
      await page.keyboard.press('Escape')
      await deliver(page, 'right')
      // Смуга відповіді стоїть поза полем гри.
      const bar = (await verdict(page).boundingBox())!
      const field = (await page.locator('[data-moving]').boundingBox())!
      expect(
        bar.y >= field.y + field.height || bar.y + bar.height <= field.y,
      ).toBe(true)
      await expect(question(page)).toHaveText('Потяг вирушає!')
      await check(page, name('finale'), true)
      await startTrain(page, harness('template=train&texts&still&schedule'))
      await check(page, name('texts'), height > 400)
    })
  }
}

test('пауза скасовує старий таймер: після неї відлік іде заново', async ({
  page,
}) => {
  await page.clock.install()
  await startTrain(page)
  await deliver(page, 'right')
  await page.clock.runFor(1950)
  await expect(wagonsInTrain(page)).toHaveCount(1)
  await page.keyboard.press('Escape')
  await page.clock.runFor(300)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeHidden()
  // Старий таймер (600 мс) уже спрацював би, новий ще ні.
  await page.clock.runFor(350)
  await expect(question(page)).toHaveText('4 × 7 = ?')
  await page.clock.runFor(350)
  await expect(question(page)).toHaveText('6 × 9 = ?')
})
