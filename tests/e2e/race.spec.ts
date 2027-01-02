import { expect, test, type Page } from '@playwright/test'
import {
  button,
  create,
  field as input,
  fillTask,
  put,
  save,
  savedGame,
  status,
  step,
  tasks,
} from './editor.helpers'
import {
  answer,
  check,
  deliver,
  harness,
  next,
  product,
  question,
  type Pointer,
} from './helpers'
import { answerMaze } from './maze.helpers'
import { answerMole } from './mole.helpers'
import {
  answerRace,
  findOption,
  nitro,
  options,
  paused,
  play,
  raceUrl,
  ready,
  startRace,
  use,
  verdict,
  wayOf,
  ways,
} from './race.helpers'

const title = (page: Page, name: string) =>
  expect(page.getByRole('heading', { level: 1, name })).toBeVisible({
    timeout: 8000,
  })
const finale = (page: Page) => page.locator('[data-finish]')
const skip = (page: Page) =>
  page.getByRole('button', { name: /^(Пропустити|До підсумку)$/ })
const phone = {
  viewport: { width: 360, height: 640 },
  hasTouch: true,
  isMobile: true,
}

for (const pointer of ['mouse', 'touch', 'keyboard'] as Pointer[]) {
  test(`гра від початку до кінця: ${pointer}`, async ({ browser }) => {
    test.setTimeout(60_000)
    const context = await browser.newContext(pointer === 'touch' ? phone : {})
    const page = await context.newPage()
    await startRace(page, raceUrl('count=6&place&speed=fast'))
    await expect(nitro(page)).toHaveText('Нітро 0 з 3')
    await play(page, '+++P-+', pointer)
    await title(page, 'Фініш!')
    // 4+4+4+5+2+4 = 23; суперники 70 і 50 % із 6: 20 і 18.
    await expect(page.getByText('Ви перші!')).toBeVisible()
    await expect(finale(page)).toHaveAttribute('data-finish', 'blue red green')
    await expect(page.getByText('Правильних відповідей: 5 з 6')).toBeVisible()
    if (pointer === 'keyboard') await page.keyboard.press('Escape')
    else await skip(page).click()
    await title(page, 'Гру пройдено!')
    await expect(page.getByText('5 з 6')).toBeVisible()
    await context.close()
  })
}

test('нітро: заряд, намір, витрата; після відповіді вже не ввімкнути', async ({
  page,
}) => {
  test.setTimeout(60_000)
  await startRace(page, raceUrl('count=8&speed=fast'))
  // Без заряду кнопка нічого не робить.
  await page.keyboard.press('KeyN')
  await nitro(page).click({ force: true })
  await expect(nitro(page)).toHaveAttribute('aria-disabled', 'true')
  await expect(nitro(page)).not.toHaveAttribute('aria-pressed')
  await play(page, '+++')
  await ready(page)
  await expect(nitro(page)).toHaveText('Нітро!')
  expect(await wayOf(page)).toBe(12)

  // Скільки б разів не перемикали, важить стан у мить відповіді.
  for (let i = 0; i < 9; i++) await page.keyboard.press('KeyN')
  await expect(nitro(page)).toHaveText('Нітро ввімкнено')
  for (let i = 0; i < 9; i++) await nitro(page).click()
  await expect(nitro(page)).toHaveAttribute('aria-pressed', 'false')
  // Пробіл на кнопці натискає її, а не ще й нітро поза нею.
  await nitro(page).focus()
  await page.keyboard.press('Space')
  await expect(nitro(page)).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Space')
  await expect(nitro(page)).toHaveAttribute('aria-pressed', 'false')
  await question(page).focus()
  await page.keyboard.press('Space')
  await expect(nitro(page)).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Space')

  // Спершу відповідь, тоді нітро: запізно, заряд лишається.
  await answerRace(page, 'right')
  await page.keyboard.press('KeyN')
  await expect.poll(() => wayOf(page)).toBe(16)
  await ready(page)
  await expect(nitro(page)).toHaveText('Нітро!')

  // Помилка без нітро заряду не забирає, з нітро — забирає.
  await play(page, '-')
  await ready(page)
  await expect(nitro(page)).toHaveText('Нітро!')
  await play(page, 'M')
  await ready(page)
  await expect(nitro(page)).toHaveText('Нітро 0 з 3')
  expect(await wayOf(page)).toBe(20)
})

test('нітро не потрапляє на відповідь, якщо фокус на ній і натиснули пробіл', async ({
  page,
}) => {
  await startRace(page, raceUrl('count=5&speed=fast'))
  await play(page, '+++')
  await ready(page)
  await options(page)
    .nth(await findOption(page, 'right'))
    .focus()
  await page.keyboard.press('Space')
  await expect(verdict(page)).toHaveText('Правильно!')
  await expect.poll(() => wayOf(page)).toBe(16)
})

test('без нітро: вимкнене правилом або завдань замало', async ({ page }) => {
  await startRace(page, raceUrl('count=8&nitro=off'))
  await expect(nitro(page)).toHaveCount(0)
  await startRace(page, raceUrl('count=3'))
  await expect(nitro(page)).toHaveCount(0)
  await startRace(page, raceUrl('count=4'))
  await expect(nitro(page)).toHaveCount(1)
})

test('довідка про нітро відповідає правилам гри', async ({ page }) => {
  const help = page.locator('main li')
  await page.goto(raceUrl('count=4'))
  await expect(help.filter({ hasText: 'N або пробіл — нітро' })).toHaveCount(1)
  await expect(help.filter({ hasText: 'Нітро: вмикає учень' })).toHaveCount(1)
  await page.goto(raceUrl('count=8&nitro=off'))
  await expect(help.filter({ hasText: 'Нітро: немає' })).toHaveCount(1)
  await expect(help.filter({ hasText: 'пробіл' })).toHaveCount(0)
  await page.goto(raceUrl('count=3'))
  await expect(help.filter({ hasText: 'клавіші 1–4' })).toHaveCount(1)
  await expect(help.filter({ hasText: /нітро/i })).toHaveCount(0)
  // Невідоме значення діє як початкове, тож так і називається.
  await page.goto(raceUrl('count=4&rivals=constructor'))
  await expect(help.filter({ hasText: 'Суперники: рівні' })).toHaveCount(1)
  for (const [template, keys] of [
    ['balloons', 'клавіші 1–4 — відповідь, Esc — пауза'],
    ['train', 'Enter — зчепити, Esc — пауза'],
    ['maze', 'Enter — увійти, Esc — пауза'],
  ]) {
    await page.goto(harness(`template=${template}`))
    await expect(help.filter({ hasText: keys })).toHaveCount(1)
  }
})

test('місце й швидкість видно повністю на кожній ширині', async ({ page }) => {
  await startRace(page, raceUrl('count=5&place&still&speed=fast'))
  const problems: string[] = []
  const measure = async (when: string) => {
    for (const [width, height] of [
      [320, 568],
      [320, 640],
      [340, 640],
      [360, 640],
      [480, 320],
      [568, 320],
      [667, 375],
      [768, 1024],
      [959, 700],
      [960, 540],
      [960, 700],
      [1024, 768],
      [1099, 800],
      [1100, 800],
      [1280, 800],
    ]) {
      await page.setViewportSize({ width, height })
      const found = await page.evaluate(async () => {
        await document.fonts.ready
        await new Promise((done) =>
          requestAnimationFrame(() => requestAnimationFrame(done)),
        )
        const found: string[] = []
        const field = document.querySelector('[data-race]')!
        const inner = field.getBoundingClientRect()
        const scene = document.querySelector('[data-scene]')!
        const low = innerHeight <= 480
        for (const [name, pattern] of [
          ['місце', /^Місце \d з 3$/],
          ['швидкість', /км\/год$/],
        ] as const) {
          const text = [...field.querySelectorAll('p')].find((one) =>
            pattern.test(one.textContent!),
          )
          // На телефоні боком є лише місце: швидкість — прикраса.
          if (!text && name === 'швидкість' && low) continue
          if (!text) {
            found.push(`${name}: немає`)
            continue
          }
          const range = document.createRange()
          range.selectNodeContents(text)
          const box = range.getBoundingClientRect()
          if (
            box.left < 0 ||
            box.right > inner.right ||
            box.bottom > inner.bottom ||
            box.top < scene.getBoundingClientRect().bottom - 0.5
          )
            found.push(`${name}: за межами панелі`)
          for (const one of field.querySelectorAll(
            'button, [data-nitro] span, svg[viewBox="0 0 120 66"]',
          )) {
            const other = one.getBoundingClientRect()
            if (
              box.left < other.right &&
              other.left < box.right &&
              box.top < other.bottom &&
              other.top < box.bottom
            )
              found.push(`${name}: під «${one.textContent || one.tagName}»`)
          }
        }
        if (document.documentElement.scrollWidth > innerWidth)
          found.push('прокрутка вбік')
        return found
      })
      if (!when)
        await page.screenshot({
          path: `test-results/screens/race-place-${width}x${height}.png`,
        })
      problems.push(...found.map((one) => `${width}×${height}${when} ${one}`))
    }
  }
  await measure('')
  await play(page, '+++')
  await ready(page)
  await use(page, 'keyboard')
  await measure(' з нітро:')
  expect(problems).toEqual([])
})

test('подвійне натискання: одна відповідь, одне життя, наступне завдання ціле', async ({
  browser,
}) => {
  const context = await browser.newContext(phone)
  const page = await context.newPage()
  await startRace(page, raceUrl('count=4&speed=fast'))
  const lives = (left: number) =>
    expect(page.getByRole('img', { name: `Життя: ${left} з 3` })).toBeVisible()
  await options(page)
    .nth(await findOption(page, 'wrong'))
    .dblclick()
  await expect(next(page)).toBeVisible()
  await lives(2)

  // «Далі», і в ту саму мить — по відповіді нового завдання.
  const tried = await page.evaluate(async () => {
    ;[...document.querySelectorAll('button')]
      .find((one) => one.textContent === 'Далі')!
      .click()
    let clicks = 0
    const started = performance.now()
    while (performance.now() - started < 320) {
      await new Promise((done) => setTimeout(done, 20))
      const answer = document.querySelector<HTMLButtonElement>(
        '[data-answer="1"]:enabled',
      )
      if (answer) clicks++
      answer?.click()
    }
    return clicks
  })
  await expect(page.getByText('2 з 4')).toBeVisible()
  // Одразу, без очікування: похвала зникла б сама й сховала б відповідь.
  expect(await verdict(page).count()).toBe(0)
  await page.waitForTimeout(600)
  expect(await verdict(page).count()).toBe(0)
  await expect(page.getByText('2 з 4')).toBeVisible()
  await lives(2)
  // Кнопка справді була під «пальцем», просто ще не діяла.
  expect(tried).toBeGreaterThan(3)
  await context.close()
})

async function leave(page: Page) {
  await button(page, 'Вийти').click()
  await paused(page).getByRole('button', { name: 'Вийти' }).click()
}

/** Керований час: сам він не йде, тож межу 400 мс видно точно. */
async function frozenRace(page: Page, query: string) {
  await page.clock.install({ time: 0 })
  await page.goto(raceUrl(query))
  // Поле завантажується окремо, і React чекає на нього теж за часом.
  await button(page, 'Почати гру').click()
  await expect(options(page).first()).toBeVisible()
  await leave(page)
  await page.clock.pauseAt(600_000)
  await button(page, 'Почати гру').click()
  await expect(options(page).first()).toBeVisible()
}
const guarded = (page: Page) =>
  expect(page.locator('[data-race][data-ready]')).toHaveCount(0)

for (const pointer of ['mouse', 'touch', 'keyboard'] as Pointer[])
  for (const still of ['', '&still'])
    test(`перші 0,4 с: ${pointer}${still && ', без руху'}`, async ({
      browser,
    }) => {
      const context = await browser.newContext(pointer === 'touch' ? phone : {})
      const page = await context.newPage()
      const lives = page.getByRole('img', { name: /^Життя/ })
      const press = async (wanted: 'right' | 'wrong') => {
        const index = await findOption(page, wanted)
        if (pointer === 'keyboard') await page.keyboard.press(`${index + 1}`)
        else if (pointer === 'mouse') await options(page).nth(index).click()
        else await options(page).nth(index).tap()
      }
      // Перше завдання, наступне й повтор гри.
      const guard = async (left: string) => {
        await guarded(page)
        await press('wrong')
        await page.clock.runFor(380)
        await press('wrong')
        await guarded(page)
        await expect(verdict(page)).toHaveCount(0)
        await expect(lives).toHaveAccessibleName(left)
        await page.clock.runFor(40)
        await ready(page)
        await expect(verdict(page)).toHaveCount(0)
      }
      await frozenRace(page, `count=2&speed=fast${still}`)
      await guard('Життя: 3 з 3')
      // Друга клавіша в ту саму мить: зараховано лише першу.
      await press('wrong')
      if (pointer === 'keyboard')
        for (const key of ['1', '2', '3', '4']) await page.keyboard.press(key)
      await page.clock.runFor(1500)
      await expect(lives).toHaveAccessibleName('Життя: 2 з 3')
      await next(page).click()
      await expect(page.getByText('2 з 2')).toBeVisible()
      await guard('Життя: 2 з 3')
      await leave(page)
      await button(page, 'Почати гру').click()
      await expect(options(page).first()).toBeVisible()
      await guard('Життя: 3 з 3')
      await context.close()
    })

test('перші 0,4 с: пауза посеред відліку починає його знову', async ({
  page,
}) => {
  await frozenRace(page, 'count=2')
  await page.clock.runFor(300)
  await page.keyboard.press('Escape')
  await expect(paused(page)).toBeVisible()
  await page.clock.runFor(2000)
  await page.keyboard.press('Escape')
  await expect(paused(page)).toBeHidden()
  await page.clock.runFor(300)
  await guarded(page)
  await page.clock.runFor(120)
  await ready(page)
  // Відлік уже минув: наступна пауза його не повертає.
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expect(paused(page)).toBeHidden()
  await ready(page)
})

test('думати можна 5 хвилин: машини не міняються місцями, відстань та сама', async ({
  page,
}) => {
  test.setTimeout(60_000)
  const results: unknown[] = []
  for (const [speed, wait] of [
    ['calm', 300_000],
    ['normal', 0],
    ['fast', 0],
    ['fast&still', 0],
  ] as const) {
    await page.clock.install()
    await page.goto(raceUrl(`count=4&speed=${speed}&rivals=strong`))
    await page.getByRole('button', { name: 'Почати гру' }).click()
    const seen = []
    for (const wanted of ['right', 'wrong', 'right'] as const) {
      await page.clock.runFor(500)
      await ready(page)
      const before = await ways(page)
      const cars = await page
        .locator('[data-car]')
        .evaluateAll((all) => all.map((one) => one.getAttribute('transform')))
      await page.clock.runFor(wait)
      expect(await ways(page)).toEqual(before)
      expect(
        await page
          .locator('[data-car]')
          .evaluateAll((all) =>
            all.map((one) => one.getAttribute('transform')),
          ),
      ).toEqual(cars)
      await answerRace(page, wanted)
      // Рух завершено, а переходу ще немає.
      await expect
        .poll(async () => {
          await page.clock.runFor(100)
          return page.locator('[data-moving]').count()
        })
        .toBe(0)
      seen.push(await ways(page))
      if (wanted === 'wrong') await next(page).click()
      else await page.clock.runFor(1000)
    }
    results.push(seen)
  }
  // За 4 завдання: 90 % — усі 4 правильні, 70 % — три. Граємо перші три.
  expect(results[0]).toEqual([
    { blue: 4, red: 4, green: 2 },
    { blue: 6, red: 8, green: 6 },
    { blue: 10, red: 12, green: 10 },
  ])
  for (const one of results.slice(1)) expect(one).toEqual(results[0])
})

test('пауза посеред ривка спиняє все, і після неї ніщо не стрибає', async ({
  page,
}) => {
  await startRace(page, raceUrl('count=5&speed=calm'))
  await answerRace(page, 'right')
  await expect.poll(() => wayOf(page)).toBeGreaterThan(0.3)
  await page.keyboard.press('Escape')
  await expect(paused(page)).toBeVisible()
  const state = () =>
    page.evaluate(() => [
      ...[...document.querySelectorAll('[data-who]')].map((one) =>
        one.getAttribute('data-way'),
      ),
      ...[...document.querySelectorAll('[data-car]')].map((one) =>
        one.getAttribute('transform'),
      ),
      // Дорога, місто й колеса: справжнє положення, а не стиль.
      ...[...document.querySelectorAll('[data-flow], [data-car] g')].map(
        (one) => getComputedStyle(one).transform,
      ),
    ])
  // Chrome спиняє анімацію на кілька кадрів пізніше за появу вікна.
  let last = await state()
  await expect
    .poll(async () => {
      const before = JSON.stringify(last)
      // Два читання поспіль могли б потрапити в той самий кадр.
      await page.waitForTimeout(150)
      last = await state()
      return JSON.stringify(last) === before
    })
    .toBe(true)
  await page.waitForTimeout(2500)
  expect(await state()).toEqual(last)
  const stopped = await wayOf(page)
  expect(stopped).toBeLessThan(4)
  await page.keyboard.press('Escape')
  await expect(paused(page)).toBeHidden()
  const after = await wayOf(page)
  expect(after).toBeGreaterThanOrEqual(stopped)
  await expect.poll(() => wayOf(page)).toBe(4)
  await expect(page.getByText('2 з 5')).toBeVisible()
})

test('пауза до відповіді: нітро лишається, але ні воно, ні відповідь не діють', async ({
  page,
}) => {
  await startRace(page, raceUrl('count=5&speed=fast'))
  await play(page, '+++')
  await ready(page)
  await use(page, 'keyboard')
  await page.keyboard.press('Escape')
  await expect(paused(page)).toBeVisible()
  for (const key of ['KeyN', '1', '2']) await page.keyboard.press(key)
  await page.waitForTimeout(500)
  await expect(verdict(page)).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(nitro(page)).toHaveText('Нітро ввімкнено')
  await answerRace(page, 'right')
  await expect.poll(() => wayOf(page)).toBe(17)
})

test('поворот телефона: завдання, заряд, намір, відстані й порядок ті самі', async ({
  browser,
}) => {
  const context = await browser.newContext(phone)
  const page = await context.newPage()
  await startRace(page, raceUrl('count=6&speed=fast'))
  await play(page, '-+++')
  await ready(page)
  await use(page, 'touch')
  const state = async () => ({
    question: await question(page).innerText(),
    answers: await options(page).allInnerTexts(),
    nitro: await nitro(page).innerText(),
    ways: await ways(page),
    lives: await page
      .getByRole('img', { name: /^Життя/ })
      .getAttribute('aria-label'),
  })
  const before = await state()
  expect(before.nitro).toBe('Нітро ввімкнено')
  for (const [width, height] of [
    [640, 360],
    [360, 640],
    [568, 320],
  ]) {
    const old = (await options(page).first().boundingBox())!
    await page.setViewportSize({ width, height })
    await expect
      .poll(async () => (await options(page).first().boundingBox())!)
      .not.toEqual(old)
    expect(await state()).toEqual(before)
  }
  await answerRace(page, 'right', 'touch')
  // Поворот посеред ривка теж нічого не додає.
  await page.setViewportSize({ width: 360, height: 640 })
  await expect.poll(() => wayOf(page)).toBe(19)
  await context.close()
})

test('вихід, перезапуск і повтор помилок починають з нуля', async ({
  page,
}) => {
  test.setTimeout(60_000)
  await startRace(page, raceUrl('count=5&speed=fast&still'))
  await play(page, '+++')
  await ready(page)
  await use(page, 'keyboard')
  await page.getByRole('button', { name: 'Вийти' }).click()
  await paused(page).getByRole('button', { name: 'Вийти' }).click()
  await button(page, 'Почати гру').click()
  await ready(page)
  await expect(nitro(page)).toHaveText('Нітро 0 з 3')
  expect(await ways(page)).toEqual({ blue: 0, red: 0, green: 0 })

  await play(page, '+++P-')
  await skip(page).click()
  await button(page, /^Повторити 1 помилку$/).click()
  await ready(page)
  // Одне завдання: нітро не встигне, а гра йде.
  await expect(nitro(page)).toHaveCount(0)
  expect(await ways(page)).toEqual({ blue: 0, red: 0, green: 0 })
  await play(page, '+')
  await title(page, 'Фініш!')
  await skip(page).click()
  await button(page, 'Грати ще раз').click()
  await ready(page)
  await expect(page.getByText('1 з 5')).toBeVisible()
  await expect(nitro(page)).toHaveText('Нітро 0 з 3')
})

test('до відповіді кнопки різняться лише номером, місцем і текстом', async ({
  page,
}) => {
  test.setTimeout(60_000)
  const places = new Set<number>()
  for (let i = 0; i < 8; i++) {
    await startRace(page, raceUrl('count=1'))
    places.add(await findOption(page, 'right'))
    const looks = await options(page).evaluateAll((all) =>
      all.map((one) => {
        const copy = one.cloneNode(true) as HTMLElement
        for (const name of ['data-answer', 'style']) copy.removeAttribute(name)
        const walker = document.createTreeWalker(copy, NodeFilter.SHOW_TEXT)
        while (walker.nextNode()) walker.currentNode.nodeValue = ''
        return copy.outerHTML
      }),
    )
    expect(new Set(looks).size).toBe(1)
    const correct = await product(page)
    const html = await page.locator('[data-race]').innerHTML()
    expect(html.split(`>${correct}<`)).toHaveLength(2)
  }
  expect(places.size).toBeGreaterThan(1)
})

test('місце вимкнено: його немає ні на екрані, ні для зчитувача', async ({
  page,
}) => {
  test.setTimeout(60_000)
  const none = async () => {
    const text = await page.locator('main').evaluate((main) => {
      const labels = [...main.querySelectorAll('[aria-label]')].map(
        (one) => one.getAttribute('aria-label') ?? '',
      )
      return [main.textContent, ...labels].join(' ')
    })
    expect(text).not.toMatch(/місце|перш(і|ий|е)|останн/i)
  }
  await startRace(page, raceUrl('count=4&speed=fast'))
  await none()
  for (const one of ['+', '-', '+', '+']) {
    await answerRace(page, one === '+' ? 'right' : 'wrong')
    await expect(page.locator('[data-moving]')).toHaveCount(0)
    await none()
    if (one === '-') await next(page).click()
    else if (one) await expect(verdict(page)).toHaveCount(0)
  }
  await title(page, 'Фініш!')
  await expect(page.getByText('Найдовша серія: 2')).toBeVisible()
  await none()
})

test('місце ввімкнено: видно щоразу, нічия на користь учня', async ({
  page,
}) => {
  await startRace(page, raceUrl('count=4&speed=fast&place&rivals=even&still'))
  await expect(page.locator('[data-place]')).toHaveText('Місце 1 з 3')
  // Суперники за 4 завдання: 3 і 2 правильні. В учня 2: 12 проти 14 і 12.
  await play(page, '--++')
  await title(page, 'Фініш!')
  await expect(page.getByText('Ваше місце: 2 з 3')).toBeVisible()
  await expect(finale(page)).toHaveAttribute('data-finish', 'red blue green')
  const xs = await page
    .locator('[data-finish] [data-car]')
    .evaluateAll((all) =>
      Object.fromEntries(
        all.map((one) => [
          one.getAttribute('data-car'),
          Number(
            /translate\(([-\d.]+)/.exec(one.getAttribute('transform')!)![1],
          ),
        ]),
      ),
    )
  expect(xs.red).toBeGreaterThan(xs.blue!)
  expect(xs.blue).toBeGreaterThan(xs.green!)

  // Без суперників місця немає, хоч би що ввімкнули.
  await startRace(page, raceUrl('count=1&place&rivals=none&still'))
  await expect(page.locator('[data-place]')).toHaveCount(0)
  await expect(page.locator('[data-car]')).toHaveCount(1)
  await play(page, '+')
  await expect(page.getByText('Найдовша серія: 1')).toBeVisible()
})

test('нітро вирішує місце на фініші', async ({ page }) => {
  test.setTimeout(60_000)
  // 10 з 12 — це 44, суперник має 46. Два нітро дають нічию, тобто перемогу.
  const url = raceUrl('many=12&rivals=strong&speed=fast&still&place')
  for (const [text, outcome] of [
    ['+++P++P+++--', 'Ви перші!'],
    ['++++++++++--', 'Ваше місце: 2 з 3'],
  ]) {
    await startRace(page, url)
    await play(page, text)
    await title(page, 'Фініш!')
    await expect(page.locator('[data-outcome]')).toHaveText(outcome)
  }
})

test('дострокове завершення: коли фініш є, а коли ні', async ({ page }) => {
  test.setTimeout(60_000)
  const start = (query: string) =>
    startRace(page, raceUrl(`speed=fast&still&place&${query}`))
  // Життя скінчилися посередині.
  await start('count=5&lives=2')
  await play(page, '+--')
  await title(page, 'Життя скінчилися')
  await expect(page.getByText(/місце/i)).toHaveCount(0)
  await expect(button(page, /^Повторити 2 помилки$/)).toBeVisible()
  // Останнє життя — на останньому завданні.
  await start('count=3&lives=2')
  await play(page, '-+-')
  await title(page, 'Життя скінчилися')
  // Остання відповідь — помилка, але життя є.
  await start('count=3&lives=3')
  await play(page, '++-')
  await title(page, 'Фініш!')
  // Жодної правильної.
  await start('count=2&lives=3')
  await play(page, '--')
  await title(page, 'Гру пройдено!')
  await expect(page.getByText(/місце/i)).toHaveCount(0)
})

test('фініш: сам іде до підсумку, на паузі стоїть, «Без руху» чекає', async ({
  page,
}) => {
  await startRace(page, raceUrl('count=1&speed=fast'))
  await play(page, '+')
  await title(page, 'Фініш!')
  await title(page, 'Гру пройдено!')
  await startRace(page, raceUrl('count=1&speed=fast&still'))
  await play(page, '+')
  await title(page, 'Фініш!')
  await page.waitForTimeout(3500)
  await title(page, 'Фініш!')
  await skip(page).click()
  await title(page, 'Гру пройдено!')
})

test('фініш у прихованій вкладці чекає на «Продовжити»', async ({ page }) => {
  await startRace(page, raceUrl('count=1&speed=fast'))
  await play(page, '+')
  await title(page, 'Фініш!')
  const hide = (hidden: boolean) =>
    page.evaluate((value) => {
      Object.defineProperty(document, 'hidden', { configurable: true, value })
      document.dispatchEvent(new Event('visibilitychange'))
    }, hidden)
  await hide(true)
  await page.waitForTimeout(4000)
  await hide(false)
  await expect(paused(page)).toBeVisible()
  await expect(finale(page)).toHaveCount(1)
  await button(page, 'Продовжити').click()
  await title(page, 'Гру пройдено!')
})

test('без руху: дорога стоїть, машини одразу на місцях', async ({ page }) => {
  await startRace(page, raceUrl('count=3&still'))
  const moving = () =>
    page.evaluate(
      () =>
        document
          .querySelector('[data-race]')!
          .getAnimations({ subtree: true })
          .filter((one) => one.playState === 'running').length,
    )
  expect(await moving()).toBe(0)
  await answerRace(page, 'right')
  await expect(verdict(page)).toBeVisible()
  expect(await wayOf(page)).toBe(4)
  await expect(page.locator('[data-moving]')).toHaveCount(0)
  await startRace(page, raceUrl('count=3'))
  expect(await moving()).toBeGreaterThan(3)
})

test('2, 3 і 4 відповіді, 12 і 50 завдань', async ({ page }) => {
  test.setTimeout(60_000)
  await startRace(page, raceUrl('texts'))
  await expect(options(page)).toHaveCount(3)
  await options(page).filter({ hasText: '360 градусів' }).click()
  await expect(page.getByText('2 з 2')).toBeVisible()
  await expect(options(page)).toHaveCount(2)
  await startRace(page, '/play/race')
  await expect(options(page)).toHaveCount(4)
  for (const many of [12, 50]) {
    await startRace(page, raceUrl(`many=${many}&still&speed=fast`))
    for (let i = 0; i < many; i++) {
      await expect(page.getByText(`${i + 1} з ${many}`)).toBeVisible()
      await ready(page)
      const texts = await options(page).locator('[data-fit]').allInnerTexts()
      // Нітро щоразу, коли є: за прапор усе одно не виїде.
      await page.keyboard.press('KeyN')
      await page.keyboard.press(String(texts.indexOf(String(i + 1)) + 1))
      if (i === 11)
        expect(
          await page.locator('[data-who="blue"]').getAttribute('cx'),
        ).toBeTruthy()
      if (many === 50 && i === 14) break
    }
    if (many === 12) await title(page, 'Фініш!')
  }
})

test('зчитувач чує зміни на трасі', async ({ page }) => {
  test.setTimeout(60_000)
  await startRace(page, raceUrl('count=8&speed=fast&rivals=even'))
  const said = page.locator('[data-race] [role=status]')
  const answered = async (wanted: 'right' | 'wrong', text: string) => {
    await answerRace(page, wanted)
    await expect(page.locator('[data-moving]')).toHaveCount(1)
    await expect(page.locator('[data-moving]')).toHaveCount(0)
    await expect(said).toHaveText(text)
    if (wanted === 'wrong') await next(page).click()
  }
  // За 8 завдань: червона 6 правильних, зелена 4.
  await answered('wrong', '')
  await answered(
    'wrong',
    'Червона машина випередила вас. Зелена машина випередила вас.',
  )
  await answered('right', 'Ви випередили зелену машину.')
  await expect(options(page).first()).toHaveAccessibleName(/^Відповідь 1: \d/)
  await answered('right', '')
  await answered('right', 'Нітро заряджено. Ви випередили червону машину.')
})

for (const template of ['balloons', 'train', 'maze', 'race', 'mole'])
  test(`без обмеження життів: ${template}`, async ({ page }) => {
    await page.goto(
      harness(`template=${template}&count=4&lives=1&endless&still`),
    )
    await expect(page.getByText('Життя: без обмеження')).toBeVisible()
    await button(page, 'Почати гру').click()
    await expect(
      page.getByRole('img', { name: 'Без обмеження життів' }),
    ).toBeVisible()
    for (let i = 0; i < 4; i++) {
      await expect(page.getByText(`${i + 1} з 4`)).toBeVisible()
      await expect(page.locator('[data-fit]').first()).toBeVisible()
      await wrong[template as keyof typeof wrong](page)
      await expect(next(page)).toBeVisible()
      await expect(page.getByText('Життя скінчилися')).toHaveCount(0)
      await next(page).click()
    }
    await title(page, 'Гру пройдено!')
    await expect(page.getByText(/житт/i)).toHaveCount(0)
    await button(page, /^Повторити 4 помилки$/).click()
    await expect(
      page.getByRole('img', { name: 'Без обмеження життів' }),
    ).toBeVisible()
  })

for (const theme of ['light', 'dark'] as const)
  for (const [width, height] of [
    [360, 640],
    [390, 844],
    [768, 1024],
    [820, 1180],
    [1280, 800],
    [1440, 900],
    [1024, 768],
    [568, 320],
    [667, 375],
  ])
    test(`перегони ${width}×${height} ${theme}`, async ({ page }) => {
      test.setTimeout(60_000)
      const name = (screen: string) =>
        `race-${screen}-${width}x${height}-${theme}`
      await page.setViewportSize({ width, height })
      await page.emulateMedia({ colorScheme: theme })
      await page.goto('/play/race')
      await check(page, name('start'))
      await startRace(page, '/play/race')
      await check(page, name('game'), true)
      await answerRace(page, 'wrong')
      await expect(next(page)).toBeVisible()
      await check(page, name('mistake'), height > 400)
      await startRace(page, '/play/race-fractions')
      await expect(page.locator('[data-answer] .katex')).toHaveCount(4)
      await check(page, name('fractions'), true)
      await startRace(page, raceUrl('texts&still&place'))
      await check(page, name('texts'), height > 400)
      await startRace(page, raceUrl('count=4&still&place'))
      await play(page, '+++')
      await ready(page)
      await use(page, 'keyboard')
      await check(page, name('nitro'), true)
      await play(page, '+')
      await title(page, 'Фініш!')
      await expect(finale(page).locator('[data-car]')).toHaveCount(3)
      await check(page, name('finish'), true)
    })

test('справжнє місце під відповідь не менше за обіцяне конструкторові', async ({
  page,
}) => {
  test.setTimeout(60_000)
  for (const [width, height] of [
    [360, 640],
    [390, 844],
    [768, 1024],
    [1024, 768],
    [1280, 800],
    [568, 320],
    [667, 375],
    [844, 390],
  ]) {
    await page.setViewportSize({ width, height })
    await startRace(page, '/play/race')
    const boxes = await options(page)
      .locator('[data-fit]')
      .evaluateAll((all) =>
        all.map((one) => [one.clientWidth, one.clientHeight]),
      )
    for (const [w, h] of boxes)
      expect(
        (w >= 151 && h >= 47) || (w >= 118 && h >= 79),
        `${width}×${height}: ${w}×${h}`,
      ).toBe(true)
  }
})

test('викладач налаштовує перегони, і набір іде в чотирьох іграх', async ({
  page,
}) => {
  test.setTimeout(60_000)
  await create(page, 'Моя з формулами')
  await fillTask(page, {
    text: '√(16) + x^2, якщо x = 1. Скільки це від {10/1}?',
    correct: '{1/2}',
    wrong: ['√(5)', 'x^2 + 1', '{2/5}'],
    explanation: '4 + 1 = 5, а {5/10} = {1/2}',
  })
  await step(page, 'Шаблон')
  await page.getByRole('radio', { name: /^Перегони/ }).check({ force: true })
  await step(page, 'Правила')
  await expect(page.getByRole('radio', { name: 'Рівні' })).toBeChecked()
  await expect(page.getByRole('radio', { name: 'Вмикає учень' })).toBeChecked()
  const endless = page.getByRole('switch', { name: /^Без обмеження життів/ })
  await expect(endless).not.toBeChecked()
  await page.getByRole('radio', { name: 'Сильні' }).check({ force: true })
  await page.getByRole('switch', { name: /^Показувати місце/ }).click()
  await endless.click()
  // Порада для короткого набору гри не забороняє.
  await expect(page.getByText(/До 3 завдань нітро не зарядиться/)).toHaveCount(
    1,
  )
  await save(page)
  await page.reload()
  await step(page, 'Правила')
  await expect(page.getByRole('radio', { name: 'Сильні' })).toBeChecked()
  await expect(endless).toBeChecked()

  // Інша гра: правила перегонів лишаються, спільне діє й там.
  await step(page, 'Шаблон')
  await page.getByRole('radio', { name: /^Паровозик/ }).check({ force: true })
  await step(page, 'Правила')
  await expect(page.getByText('Суперники')).toHaveCount(0)
  await expect(endless).toBeChecked()
  await step(page, 'Шаблон')
  await page.getByRole('radio', { name: /^Перегони/ }).check({ force: true })
  await step(page, 'Правила')
  await expect(page.getByRole('radio', { name: 'Сильні' })).toBeChecked()

  await button(page, 'Запустити').click()
  await expect(page.getByText('Суперники: сильні')).toBeVisible()
  await expect(page.getByText('Життя: без обмеження')).toBeVisible()
  await button(page, 'Почати гру').click()
  await ready(page)
  await expect(question(page).locator('.katex')).not.toHaveCount(0)
  await options(page).filter({ hasText: '1/2' }).click()
  await title(page, 'Фініш!')
  await expect(page.getByText('Ви перші!')).toBeVisible()

  for (const name of ['Повітряні кульки', 'Паровозик', 'Лабіринт']) {
    await page.goto('/teach/games')
    await page
      .getByRole('button', { name: /^Ще дії/ })
      .first()
      .click()
    await page.getByText('Ще одна гра з цими завданнями').first().click()
    await page
      .getByRole('radio', { name: new RegExp(`^${name}`) })
      .check({ force: true })
    await button(page, 'Далі: завдання').click()
    await input(page, 'Назва гри').fill(name)
    await save(page)
    await step(page, 'Правила')
    await button(page, 'Запустити').click()
    await button(page, 'Почати гру').click()
    await expect(
      page
        .locator('main ul button, [data-track], [data-door]')
        .filter({ hasText: '1/2' }),
    ).toHaveCount(1)
  }
  const keys = await page.evaluate(() => Object.keys(localStorage))
  expect(keys.filter((key) => key.includes(':v1:set:'))).toHaveLength(1)
  expect(keys.filter((key) => key.includes(':v1:game:'))).toHaveLength(4)
})

test('копія гри й файл зберігають правила, невідомі стають звичайними', async ({
  page,
}) => {
  const old = savedGame('Стара', tasks, 'train')
  // Нітро згадано лише там, де воно встигне зарядитися: від 4 завдань.
  const odd = savedGame('Дивна', [...tasks, ...tasks].slice(0, 4), 'race')
  odd.game.templateSettings = { race: { rivals: 'надсильні', nitro: 'auto' } }
  const free = savedGame('Вільна', tasks, 'race')
  free.game.settings.endless = true
  await page.goto('/teach/games')
  await page.getByLabel('Відновити з файлу').setInputFiles({
    name: 'copy.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        format: 'math-studio-backup',
        version: 1,
        sets: [old.set, odd.set, free.set],
        games: [old.game, odd.game, free.game],
      }),
    ),
  })
  await button(page, 'Відновити').click()
  await status(page, 'Відновлено: ігор 3, наборів 3.')
  await page.goto(`/play/my/${old.game.id}`)
  await expect(page.getByText('Життів: 3. Помилка забирає одне')).toBeVisible()
  await page.goto(`/play/my/${odd.game.id}`)
  await expect(page.getByText('Суперники: рівні')).toBeVisible()
  await expect(page.getByText('Нітро: вмикає учень')).toBeVisible()
  await page.goto('/teach/games')
  await button(page, 'Ще дії: Вільна').click()
  await button(page, 'Дублювати').click()
  await status(page, 'Створено гру')
  await page
    .getByRole('article', { name: 'Вільна (копія)', exact: true })
    .getByRole('link', { name: /^Грати|^Запустити/ })
    .click()
  await expect(page.getByText('Життя: без обмеження')).toBeVisible()
})

test('завелику відповідь названо ще до гри', async ({ page }) => {
  const long = savedGame(
    'Довга',
    [{ text: 'Що це?', correct: 'а'.repeat(60), wrong: ['б', '', ''] }],
    'race',
  )
  await put(page, [long])
  await page.goto(`/teach/games/${long.game.id}`)
  await expect(
    page.getByText(/Не вміщається у грі «Перегони»/).first(),
  ).toBeVisible()
})

/** Помилитися в кожній грі її власним способом. */
const wrong = {
  balloons: (page: Page) => answer(page, 'wrong'),
  train: (page: Page) => deliver(page, 'wrong'),
  maze: (page: Page) => answerMaze(page, 'wrong'),
  race: (page: Page) => answerRace(page, 'wrong'),
  mole: (page: Page) => answerMole(page, 'wrong'),
}
