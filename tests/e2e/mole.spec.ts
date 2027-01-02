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
  uploadCopy,
} from './editor.helpers'
import { check, next, question, type Pointer } from './helpers'
import {
  answerMole,
  field,
  findHole,
  frozenMole,
  holes,
  learn,
  moleUrl,
  more,
  pick,
  play,
  ready,
  run,
  startMole,
  states,
  texts,
  turnOf,
  until,
} from './mole.helpers'

const pointers: Pointer[] = ['mouse', 'touch', 'keyboard']
const phone = {
  viewport: { width: 360, height: 640 },
  hasTouch: true,
  isMobile: true,
}
const verdict = (page: Page) => page.getByText(/^(Правильно!|Неправильно)$/)
const dialog = (page: Page) => page.getByRole('dialog')
const lives = (page: Page, left: number) =>
  expect(page.getByRole('img', { name: `Життя: ${left} з 3` })).toBeVisible()
const title = (page: Page, name: string) =>
  expect(page.getByRole('heading', { level: 1, name })).toBeVisible({
    timeout: 8000,
  })
const skip = (page: Page) =>
  page.getByRole('button', { name: /^(Пропустити|До підсумку)$/ })
const hide = (page: Page, hidden: boolean) =>
  page.evaluate((value) => {
    Object.defineProperty(document, 'hidden', { configurable: true, value })
    document.dispatchEvent(new Event('visibilitychange'))
  }, hidden)
/** Усе, що видно в полі: хто стоїть, наскільки, що на табличках. */
const look = (page: Page) =>
  field(page).evaluate((one) => ({
    turn: one.getAttribute('data-turn'),
    states: [...one.querySelectorAll('[data-hole]')].map((hole) => [
      hole.getAttribute('data-state'),
      hole.querySelector('[data-fit]')?.textContent,
    ]),
    heights: [...one.querySelectorAll('[data-mole]')].map((mole) =>
      mole.getAttribute('data-height'),
    ),
    net: one.querySelector('[data-net]')?.getAttribute('transform'),
    carrot: one.querySelector('[data-carrot]')?.getAttribute('transform'),
  }))

for (const pointer of pointers)
  for (const query of ['', '&still', '&signs=two'])
    test(`гра від початку до кінця: ${pointer}${query}`, async ({
      browser,
    }) => {
      test.setTimeout(60_000)
      const context = await browser.newContext(pointer === 'touch' ? phone : {})
      const page = await context.newPage()
      await startMole(page, moleUrl(`count=4&speed=fast${query}`))
      await play(page, '+-++', pointer)
      await title(page, 'Урожай зібрано!')
      await expect(page.locator('[data-harvest]')).toHaveAttribute(
        'data-harvest',
        '3',
      )
      if (pointer === 'keyboard') await page.keyboard.press('Escape')
      else await skip(page).click()
      await title(page, 'Гру пройдено!')
      await expect(page.getByText('3 з 4')).toBeVisible()
      await context.close()
    })

for (const signs of ['all', 'two', 'one'])
  test(`думати можна 5 хвилин, швидкість нічого не змінює: ${signs}`, async ({
    page,
  }) => {
    test.setTimeout(90_000)
    const results: unknown[] = []
    const tick = () => run(page, 200)
    for (const [speed, wait] of [
      ['calm', 300_000],
      ['normal', 0],
      ['fast', 0],
    ] as const) {
      await frozenMole(page, `count=3&speed=${speed}&signs=${signs}`)
      await tick()
      await tick()
      await tick()
      const asked = await question(page).innerText()
      const known = await learn(page, tick)
      await run(page, wait, 500)
      // Минули десятки кіл: завдання, життя й відповіді в норах ті самі.
      await expect(question(page)).toHaveText(asked)
      await lives(page, 3)
      await expect(verdict(page)).toHaveCount(0)
      expect(await learn(page, tick)).toEqual(known)
      if (wait) expect(await turnOf(page)).toBeGreaterThan(20)
      const seen = []
      for (const wanted of ['right', 'wrong', 'right'] as const) {
        await run(page, 600)
        await pick(page, await findHole(page, wanted, tick), 'keyboard')
        await expect(verdict(page)).toBeVisible()
        seen.push([
          await verdict(page).innerText(),
          await page
            .getByRole('img', { name: /^Життя/ })
            .getAttribute('aria-label'),
        ])
        await run(page, 1300)
        if (wanted === 'wrong') await next(page).click()
        else await run(page, 700)
      }
      await title(page, 'Урожай зібрано!')
      await expect(page.getByText('Правильних відповідей: 2 з 3')).toBeVisible()
      results.push(seen)
    }
    expect(results[1]).toEqual(results[0])
    expect(results[2]).toEqual(results[0])
  })

for (const pointer of pointers)
  for (const signs of ['all', 'one'])
    test(`схованого крота можна обрати: ${pointer}, ${signs}`, async ({
      browser,
    }) => {
      const context = await browser.newContext(pointer === 'touch' ? phone : {})
      const page = await context.newPage()
      const tick = () => run(page, 100)
      await frozenMole(page, `count=2&signs=${signs}`)
      await run(page, 500)
      const hole = await findHole(page, 'right', tick)
      const mole = page.locator('[data-mole]').nth(hole)
      await until(page, async () => {
        await page.keyboard.press('KeyN')
        return (await mole.getAttribute('data-mole')) === 'down'
      })
      expect((await states(page))[hole]).toBe(
        signs === 'all' ? 'open' : 'hidden',
      )
      await pick(page, hole, pointer)
      await expect(verdict(page)).toHaveText('Правильно!')
      // Кріт визирає просто в сачок.
      await run(page, 700)
      await expect(mole).toHaveAttribute('data-height', '1')
      await expect(page.locator('[data-net]')).toHaveCount(1)
      await run(page, 1300)
      await expect(page.getByText('2 з 2')).toBeVisible()
      await context.close()
    })

test('сачок чекає: ні повтор, ні пауза, ні поворот не дають другої відповіді', async ({
  browser,
}) => {
  const context = await browser.newContext(phone)
  const page = await context.newPage()
  const tick = () => run(page, 100)
  await frozenMole(page, 'count=3&signs=one')
  await run(page, 500)
  const hole = await findHole(page, 'wrong', tick)
  await until(page, async () => {
    await page.keyboard.press('KeyN')
    return (await states(page))[hole] === 'hidden'
  })
  const spam = async () => {
    for (const key of ['1', '2', '3', '4', 'KeyN'])
      await page.keyboard.press(key)
    for (let i = 0; i < 4; i++) await holes(page).nth(i).dispatchEvent('click')
  }
  await pick(page, hole, 'touch')
  await spam()
  await run(page, 300)
  await spam()
  await lives(page, 2)
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toBeVisible()
  await run(page, 5000)
  await spam()
  await page.setViewportSize({ width: 640, height: 360 })
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toBeHidden()
  await run(page, 600)
  await spam()
  await expect(next(page)).toHaveCount(0)
  await run(page, 400)
  await expect(next(page)).toBeVisible()
  await lives(page, 2)
  await next(page).click()
  // Запізнілий кінець руху нового завдання не чіпає.
  await expect(page.getByText('2 з 3')).toBeVisible()
  await run(page, 3000)
  await expect(page.getByText('2 з 3')).toBeVisible()
  await expect(verdict(page)).toHaveCount(0)
  await lives(page, 2)
  await context.close()
})

test('нора без показаної таблички не відповідає', async ({ page }) => {
  for (const signs of ['all', 'two']) {
    await frozenMole(page, `count=2&signs=${signs}`)
    await run(page, 450)
    await ready(page)
    const now = await states(page)
    const empty = now.flatMap((state, i) => (state === 'none' ? [i] : []))
    expect(empty).toHaveLength(signs === 'all' ? 3 : 2)
    for (const hole of empty) {
      await expect(holes(page).nth(hole)).toHaveAccessibleName(
        `Нора ${hole + 1}, кріт ще не виходив`,
      )
      await page.keyboard.press(String(hole + 1))
      await holes(page).nth(hole).click({ force: true })
      await holes(page).nth(hole).focus()
      await page.keyboard.press('Enter')
      await page.keyboard.press('Space')
    }
    await expect(verdict(page)).toHaveCount(0)
    await lives(page, 3)
    // Фокус на норі лишається й тоді, коли кріт вийшов.
    await run(page, 4000)
    await expect(holes(page).nth(empty.at(-1)!)).toBeFocused()
  }
})

test('«Наступні» пускає інших, не відповідає й не проскакує групи', async ({
  page,
}) => {
  await frozenMole(page, 'count=2&signs=one&speed=calm')
  // Перші 0,4 с і рух: кнопка ще не діє.
  await more(page).click({ force: true })
  await run(page, 450)
  await page.keyboard.press('KeyN')
  await expect(more(page)).toHaveAttribute('aria-disabled', 'true')
  expect(await turnOf(page)).toBe(0)
  await run(page, 100)
  await expect(more(page)).toHaveAttribute('aria-disabled', 'false')
  await more(page).dblclick()
  expect(await turnOf(page)).toBe(1)
  await page.keyboard.press('KeyN')
  expect(await turnOf(page)).toBe(1)
  await run(page, 1050)
  // Пробіл на кнопці натискає її один раз, а поза кнопками — теж «Наступні».
  await more(page).focus()
  await page.keyboard.press('Space')
  expect(await turnOf(page)).toBe(2)
  await expect(more(page)).toBeFocused()
  await run(page, 1050)
  await question(page).focus()
  await page.keyboard.press('Space')
  expect(await turnOf(page)).toBe(3)
  for (let i = 0; i < 20; i++) {
    await run(page, 1050)
    await page.keyboard.press('KeyN')
  }
  expect(await turnOf(page)).toBe(23)
  await expect(verdict(page)).toHaveCount(0)
  await expect(page.getByText('1 з 2')).toBeVisible()
  await lives(page, 3)
  // «Завжди видно» й «Без руху» кнопки не мають.
  await page.clock.resume()
  await startMole(page, moleUrl('signs=all'))
  await expect(more(page)).toHaveCount(0)
  await startMole(page, moleUrl('signs=one&still'))
  await expect(more(page)).toHaveCount(0)
  expect(await states(page)).toEqual(['open', 'open', 'open', 'open'])
})

test('схованої таблички немає ні в розмітці, ні для зчитувача', async ({
  page,
}) => {
  await frozenMole(page, 'count=1&signs=two')
  const tick = () => run(page, 100)
  await run(page, 500)
  const known = await learn(page, tick)
  for (let i = 0; i < 24; i++) {
    await run(page, 300)
    const now = await states(page)
    const html = await field(page).evaluate((one) => one.outerHTML)
    expect(now.filter((state) => state === 'open').length).toBeLessThan(3)
    for (const [hole, state] of now.entries()) {
      const name = await holes(page)
        .nth(hole)
        .evaluate((one) => one.getAttribute('aria-label') ?? one.textContent)
      if (state === 'open') expect(name).toContain(`Відповідь ${hole + 1}: `)
      else {
        expect(name).toBe(`Нора ${hole + 1}, табличку сховано`)
        expect(html).not.toContain(`>${known[hole]}<`)
      }
    }
  }
})

test('до відповіді нори різняться лише номером, місцем і текстом', async ({
  page,
}) => {
  test.setTimeout(60_000)
  const places = new Set<number>()
  const first = new Set<number>()
  for (let i = 0; i < 10; i++) {
    await frozenMole(page, 'count=1')
    const begun = await states(page)
    await run(page, 3200)
    const right = await findHole(page, 'right')
    places.add(right)
    first.add(begun.indexOf('open'))
    const looks = await holes(page).evaluateAll((all) =>
      all.map((one) => {
        const copy = one.cloneNode(true) as HTMLElement
        for (const name of ['data-hole', 'style']) copy.removeAttribute(name)
        const walker = document.createTreeWalker(copy, NodeFilter.SHOW_TEXT)
        while (walker.nextNode()) walker.currentNode.nodeValue = ''
        return copy.outerHTML
      }),
    )
    expect(new Set(looks).size).toBe(1)
  }
  expect(places.size).toBeGreaterThan(1)
  expect(first.size).toBeGreaterThan(1)
})

test('розмір літер один на завдання, і кожна відповідь ціла', async ({
  page,
}) => {
  test.setTimeout(120_000)
  const problems: string[] = []
  for (const [width, height] of [
    [360, 640],
    [568, 320],
    [1280, 800],
  ]) {
    await page.setViewportSize({ width, height })
    for (const signs of ['one', 'all']) {
      const many = 4
      await frozenMole(page, `mixed&lives=9&speed=fast&signs=${signs}`)
      for (let task = 0; task < many; task++) {
        await run(page, 450)
        const sizes = new Set<string>()
        for (let i = 0; i < (signs === 'one' ? 13 : 4); i++) {
          // Вибірка — коли кроти вже стоять; «Наступні» — після неї.
          await run(page, signs === 'one' ? 700 : 550)
          const found = await page.locator('[data-fit]').evaluateAll((all) =>
            all.map((one) => {
              const text = one.firstElementChild as HTMLElement
              return {
                size: getComputedStyle(one).fontSize,
                big:
                  text.offsetHeight > one.clientHeight ||
                  one.scrollWidth > one.clientWidth,
                text: one.textContent,
              }
            }),
          )
          for (const { size, big, text } of found) {
            sizes.add(size)
            if (big) problems.push(`${width}×${height} ${signs}: ${text}`)
          }
          await page.keyboard.press('KeyN')
        }
        if (sizes.size !== 1)
          problems.push(`${width} ${signs} ${task}: ${[...sizes].join(' ')}`)
        expect(Number.parseFloat([...sizes][0])).toBeGreaterThanOrEqual(13)
        await page.screenshot({
          path: `test-results/screens/mole-mixed-${task}-${signs}-${width}.png`,
        })
        if (task === many - 1) break
        await page.keyboard.press('1')
        await expect(verdict(page)).toBeVisible()
        await run(page, 1300)
        if (await next(page).count()) await next(page).click()
        else await run(page, 700)
        await expect(page.getByText(`${task + 2} з ${many}`)).toBeVisible()
      }
    }
  }
  expect([...new Set(problems)]).toEqual([])
})

for (const how of ['ручна', 'фонова'])
  test(`пауза ${how}: рух, показ і результат стоять, а тоді йдуть далі`, async ({
    page,
  }) => {
    await frozenMole(page, 'count=2&signs=one&speed=calm')
    const stop = async () => {
      if (how === 'ручна') await page.keyboard.press('Escape')
      else await hide(page, true)
      await expect(dialog(page)).toBeVisible()
      const before = await look(page)
      await run(page, 20_000, 500)
      expect(await look(page)).toEqual(before)
      // CSS теж стоїть: земля й очі.
      expect(
        await field(page).evaluate(
          (one) =>
            one
              .getAnimations({ subtree: true })
              .filter(({ playState }) => playState === 'running').length,
        ),
      ).toBe(0)
      if (how === 'ручна') await page.keyboard.press('Escape')
      else {
        await hide(page, false)
        await button(page, 'Продовжити').click()
      }
      await expect(dialog(page)).toBeHidden()
      const after = await look(page)
      expect(after).toEqual(before)
    }
    // Поява: 0,5 с.
    await run(page, 250)
    await stop()
    await run(page, 300)
    await expect(field(page)).not.toHaveAttribute('data-moving')
    // Показ: 6 с і 0,05 с за кожен із двох знаків.
    await run(page, 4000)
    await stop()
    await run(page, 1800)
    expect(await turnOf(page)).toBe(0)
    await run(page, 400)
    expect(await turnOf(page)).toBe(1)
    // Зміна кротів: 1 с.
    await run(page, 300)
    await stop()
    await run(page, 900)
    // Результат: 1,2 с.
    const hole = (await states(page)).indexOf('open')
    await pick(page, hole, 'keyboard')
    await run(page, 500)
    await stop()
    await run(page, 500)
    await expect(field(page)).toHaveAttribute('data-result', '')
    await run(page, 300)
    await expect(field(page)).not.toHaveAttribute('data-result')
  })

test('час показу однаковий для коротких і довгих відповідей', async ({
  page,
}) => {
  await frozenMole(page, 'mixed&speed=fast&signs=one')
  const spent: number[] = []
  // Кроти виходять по одному: за коло тут є і «7», і майже 60 знаків.
  for (let turn = 0; turn < 4; turn++) {
    let ms = 0
    while ((await turnOf(page)) === turn) {
      await run(page, 50)
      ms += 50
      expect(ms).toBeLessThan(10_000)
    }
    spent.push(ms - (turn ? 600 : 300))
  }
  // 3 с і 0,05 с за кожен знак найдовшої; похибка — кадри й кроки часу.
  for (const ms of spent) {
    expect(ms).toBeGreaterThanOrEqual(5900)
    expect(ms).toBeLessThanOrEqual(6250)
  }
})

test('поворот телефона зберігає нори, чергу й показані таблички', async ({
  browser,
}) => {
  const context = await browser.newContext(phone)
  const page = await context.newPage()
  for (const signs of ['all', 'two']) {
    await page.setViewportSize({ width: 360, height: 640 })
    await frozenMole(page, `count=2&signs=${signs}`)
    // «Завжди видно»: вийшли двоє з чотирьох. По дві: перша пара.
    await run(page, 1450)
    const before = await look(page)
    expect(before.states.filter(([state]) => state === 'none')).toHaveLength(2)
    for (const [width, height] of [
      [640, 360],
      [360, 640],
      [568, 320],
    ]) {
      const old = await holes(page).first().boundingBox()
      await page.setViewportSize({ width, height })
      await expect
        .poll(() => holes(page).first().boundingBox())
        .not.toEqual(old)
      expect(await look(page)).toEqual(before)
    }
    // Далі йде той самий порядок, а показане лишається показаним.
    await run(page, signs === 'all' ? 3000 : 7000)
    expect(await states(page)).not.toContain('none')
    const open = before.states.findIndex(([state]) => state === 'open')
    await pick(page, open, 'touch')
    await expect(verdict(page)).toBeVisible()
  }
  await context.close()
})

test('вихід, перезапуск і повтор помилок починають з нуля', async ({
  page,
}) => {
  test.setTimeout(60_000)
  await startMole(page, moleUrl('count=3&speed=fast&signs=one'))
  await play(page, '+')
  await expect(page.getByText('2 з 3')).toBeVisible()
  await expect(page.locator('[data-harvest]')).toHaveAttribute(
    'data-harvest',
    '1',
  )
  await button(page, 'Вийти').click()
  await dialog(page).getByRole('button', { name: 'Вийти' }).click()
  await button(page, 'Почати гру').click()
  await ready(page)
  await expect(page.locator('[data-harvest]')).toHaveAttribute(
    'data-harvest',
    '0',
  )
  expect(await states(page)).toContain('none')
  await play(page, '+-+')
  await title(page, 'Урожай зібрано!')
  await skip(page).click()
  await button(page, /^Повторити 1 помилку$/).click()
  await ready(page)
  await expect(page.getByText('1 з 1')).toBeVisible()
  await play(page, '+')
  await title(page, 'Урожай зібрано!')
  await skip(page).click()
  await button(page, 'Грати ще раз').click()
  await expect(page.getByText('1 з 3')).toBeVisible()
  await lives(page, 3)
})

for (const pointer of pointers)
  for (const still of ['', '&still'])
    test(`подвійне натискання не зачіпає наступного завдання: ${pointer}${still}`, async ({
      browser,
    }) => {
      const context = await browser.newContext(pointer === 'touch' ? phone : {})
      const page = await context.newPage()
      const tick = () => run(page, 100)
      await frozenMole(page, `count=2&speed=fast${still}`)
      await run(page, 450)
      const hole = await findHole(page, 'wrong', tick)
      await pick(page, hole, pointer)
      if (pointer === 'keyboard') await pick(page, hole, pointer)
      else await holes(page).nth(hole).dispatchEvent('click')
      await lives(page, 2)
      await run(page, 1300)
      await next(page).click()
      await expect(page.getByText('2 з 2')).toBeVisible()
      // Чия табличка вже стоїть, та й під «пальцем».
      const open = (await states(page)).indexOf('open')
      expect(open).toBeGreaterThanOrEqual(0)
      await pick(page, open, pointer)
      await run(page, 380)
      await pick(page, open, pointer)
      await expect(verdict(page)).toHaveCount(0)
      await lives(page, 2)
      await run(page, 40)
      await ready(page)
      await pick(page, open, pointer)
      await expect(verdict(page)).toBeVisible()
      await context.close()
    })

test('2, 3 і 4 відповіді; 12 і 50 завдань до кінця', async ({ page }) => {
  test.setTimeout(90_000)
  await startMole(page, moleUrl('texts'))
  await expect(holes(page)).toHaveCount(3)
  await holes(page).filter({ hasText: '360 градусів' }).click()
  await expect(page.getByText('2 з 2')).toBeVisible()
  await expect(holes(page)).toHaveCount(2)
  await startMole(page)
  await expect(holes(page)).toHaveCount(4)
  for (const many of [12, 50]) {
    await frozenMole(page, `many=${many}&still&speed=fast`)
    for (let i = 0; i < many; i++) {
      await expect(page.getByText(`${i + 1} з ${many}`)).toBeVisible()
      await run(page, 450)
      await ready(page)
      const hole = (await texts(page)).indexOf(String(i + 1))
      await page.keyboard.press(String(hole + 1))
      await expect(verdict(page)).toHaveText('Правильно!')
      const then = i + 1 < many ? `${i + 2} з ${many}` : 'Урожай зібрано!'
      await until(page, async () => (await page.getByText(then).count()) > 0)
    }
    await title(page, 'Урожай зібрано!')
    await until(
      page,
      async () =>
        (await page.locator('[data-harvest] [data-mole]').count()) > 0,
    )
    await expect(page.locator('[data-harvest]')).toHaveAttribute(
      'data-harvest',
      String(many),
    )
    // Більше 15 морквин показує число.
    await expect(
      page.locator('[data-harvest] text', { hasText: String(many) }),
    ).toHaveCount(many > 15 ? 1 : 0)
    await page.screenshot({
      path: `test-results/screens/mole-harvest-${many}.png`,
    })
  }
})

test('фінал: коли він є, коли ні, і як завершується', async ({ page }) => {
  test.setTimeout(60_000)
  const start = (query: string) =>
    startMole(page, moleUrl(`speed=fast&still&${query}`))
  // Життя скінчилися.
  await start('count=3&lives=1')
  await play(page, '+-')
  await title(page, 'Життя скінчилися')
  // Жодної правильної.
  await start('count=2')
  await play(page, '--')
  await title(page, 'Гру пройдено!')
  // Остання — помилка, але життя є. «Без руху» чекає на учня.
  await start('count=2')
  await play(page, '+-')
  await title(page, 'Урожай зібрано!')
  await page.waitForTimeout(3500)
  await title(page, 'Урожай зібрано!')
  await skip(page).click()
  await title(page, 'Гру пройдено!')

  // З рухом — сам, а на паузі стоїть.
  await frozenMole(page, 'count=1&speed=fast')
  await run(page, 450)
  await pick(
    page,
    await findHole(page, 'right', () => run(page, 100)),
    'keyboard',
  )
  await run(page, 900)
  await run(page, 700)
  await title(page, 'Урожай зібрано!')
  await run(page, 1000)
  const scene = () =>
    page
      .locator('[data-harvest] svg')
      .last()
      .evaluate((one) => one.innerHTML)
  await hide(page, true)
  await expect(dialog(page)).toBeVisible()
  const stopped = await scene()
  await run(page, 20_000, 500)
  expect(await scene()).toBe(stopped)
  await hide(page, false)
  await button(page, 'Продовжити').click()
  await run(page, 1700)
  await title(page, 'Урожай зібрано!')
  await run(page, 500)
  await title(page, 'Гру пройдено!')
})

test('доки кроти стоять, поле не перемальовується', async ({ page }) => {
  await startMole(page, moleUrl('count=1&signs=one'))
  await expect(page.locator('[data-moving]')).toHaveCount(0)
  await page.waitForTimeout(300)
  const renders = () =>
    page.evaluate(
      () => (window as unknown as { renders: { count: number } }).renders.count,
    )
  const before = await renders()
  await page.waitForTimeout(3000)
  expect(await renders()).toBe(before)
})

test('помилка: видно обране, сачок і правильну табличку', async ({ page }) => {
  await frozenMole(page, 'count=2&signs=one')
  await run(page, 500)
  const tick = () => run(page, 100)
  const right = await findHole(page, 'right', tick)
  const wrong = await findHole(page, 'wrong', tick)
  await pick(page, wrong, 'keyboard')
  await run(page, 300)
  const marks = (hole: number) => holes(page).nth(hole).locator('[data-mark]')
  await expect(marks(wrong)).toHaveAttribute('data-mark', 'x')
  // Правильної ще не видно: її покаже кріт.
  await expect(marks(right)).toHaveCount(0)
  await run(page, 1000)
  await expect(marks(right)).toHaveAttribute('data-mark', 'check')
  expect((await states(page))[right]).toBe('open')
  await expect(page.locator('[data-mole]').nth(right)).toHaveAttribute(
    'data-height',
    '1',
  )
  await expect(page.locator('[data-mole]').nth(wrong)).toHaveAttribute(
    'data-height',
    '0',
  )
  await expect(page.locator('[data-harvest]')).toHaveAttribute(
    'data-harvest',
    '0',
  )
})

test('довідка перед грою каже про таблички й клавіші', async ({ page }) => {
  const help = page.locator('main li')
  const has = (text: string, times = 1) =>
    expect(help.filter({ hasText: text })).toHaveCount(times)
  await page.goto(moleUrl())
  await has('Таблички: завжди видно')
  await has('Поспішати не треба')
  await has('наступні кроти', 0)
  await page.goto(moleUrl('signs=two'))
  await has('Таблички: по дві')
  await has('N або пробіл — наступні кроти')
  // Учень лише читає: перемикача немає.
  await expect(page.getByRole('radio')).toHaveCount(0)
  await expect(page.getByRole('switch')).toHaveCount(1)
  await page.goto(moleUrl('signs=constructor'))
  await has('Таблички: завжди видно')
  await button(page, 'Почати гру').click()
  await ready(page)
  await expect(more(page)).toHaveCount(0)
})

for (const theme of ['light', 'dark'] as const)
  for (const [width, height] of [
    [360, 640],
    [390, 844],
    [768, 1024],
    [820, 1180],
    [1280, 800],
    [1440, 900],
    [568, 320],
    [667, 375],
  ])
    test(`кріт ${width}×${height} ${theme}`, async ({ page }) => {
      test.setTimeout(90_000)
      const name = (screen: string) =>
        `mole-${screen}-${width}x${height}-${theme}`
      await page.setViewportSize({ width, height })
      await page.emulateMedia({ colorScheme: theme })
      await page.goto('/play/mole')
      await check(page, name('start'))
      await startMole(page)
      await check(page, name('game'), true)
      await answerMole(page, 'right')
      await expect(page.locator('[data-carrot]')).toHaveCount(1)
      await page.screenshot({
        path: `test-results/screens/${name('caught')}.png`,
      })
      await expect(page.getByText('2 з 8')).toBeVisible()
      await answerMole(page, 'wrong')
      await expect(next(page)).toBeVisible()
      await check(page, name('mistake'), height > 400)
      await startMole(page, '/play/mole-fractions')
      await expect(page.locator('[data-hole] .katex')).toHaveCount(4)
      await check(page, name('fractions'), true)
      await startMole(page, moleUrl('texts&still'))
      await check(page, name('texts'), height > 400)
      for (const signs of ['two', 'one']) {
        await startMole(page, moleUrl(`count=1&signs=${signs}&speed=fast`))
        await findHole(page, 'right')
        await expect(page.locator('[data-moving]')).toHaveCount(0)
        await check(page, name(signs), true)
      }
      await startMole(page, moleUrl('count=4&still'))
      await check(page, name('still'), true)
      await play(page, '++++')
      await title(page, 'Урожай зібрано!')
      await expect(page.locator('[data-harvest] [data-mole]')).toHaveCount(
        width < 560 ? 2 : 4,
      )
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
  ])
    for (const signs of ['all', 'two']) {
      await page.setViewportSize({ width, height })
      await startMole(page, moleUrl(`count=1&speed=fast&signs=${signs}`))
      const size = () =>
        page
          .locator('[data-fit]')
          .first()
          .evaluate((one) => [one.clientWidth, one.clientHeight])
      const fits = ([w, h]: number[]) =>
        (w >= 155 && h >= 47) || (w >= 117 && h >= 67)
      const before = await size()
      expect(fits(before), `${width}×${height} ${signs}: ${before}`).toBe(true)
      await answerMole(page, 'wrong')
      await expect(next(page)).toBeVisible()
      const after = await size()
      expect(fits(after), `${width}×${height} ${signs} ✕: ${after}`).toBe(true)
    }
})

test('викладач налаштовує «Крота», і набір іде в пʼяти іграх', async ({
  page,
}) => {
  test.setTimeout(90_000)
  await create(page, 'Моя з формулами')
  await fillTask(page, {
    text: '√(16) + x^2, якщо x = 1. Скільки це від {10/1}?',
    correct: '{1/2}',
    wrong: ['√(5)', 'x^2 + 1', '{2/5}'],
    explanation: '4 + 1 = 5, а {5/10} = {1/2}',
  })
  await step(page, 'Шаблон')
  await page.getByRole('radio', { name: /^Кріт/ }).check({ force: true })
  await step(page, 'Правила')
  const radio = (name: string) => page.getByRole('radio', { name })
  await expect(radio('Завжди видно')).toBeChecked()
  await radio('По дві').check({ force: true })
  await save(page)
  await page.reload()
  await step(page, 'Правила')
  await expect(radio('По дві')).toBeChecked()

  // Інша гра й назад: правило «Крота» лишається.
  await step(page, 'Шаблон')
  await page.getByRole('radio', { name: /^Перегони/ }).check({ force: true })
  await step(page, 'Правила')
  await expect(page.getByText('Таблички', { exact: true })).toHaveCount(0)
  await step(page, 'Шаблон')
  await page.getByRole('radio', { name: /^Кріт/ }).check({ force: true })
  await step(page, 'Правила')
  await expect(radio('По дві')).toBeChecked()

  await button(page, 'Запустити').click()
  await expect(page.getByText('Таблички: по дві')).toBeVisible()
  await button(page, 'Почати гру').click()
  await ready(page)
  const right = holes(page).filter({ hasText: '1/2' })
  await expect
    .poll(async () => {
      await page.keyboard.press('KeyN')
      return right.count()
    })
    .toBe(1)
  await right.click()
  await title(page, 'Урожай зібрано!')

  for (const name of [
    'Повітряні кульки',
    'Паровозик',
    'Лабіринт',
    'Перегони',
  ]) {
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
        .locator('main ul button, [data-track], [data-door], [data-answer]')
        .filter({ hasText: '1/2' }),
    ).toHaveCount(1)
  }
  const keys = await page.evaluate(() => Object.keys(localStorage))
  expect(keys.filter((key) => key.includes(':v1:set:'))).toHaveLength(1)
  expect(keys.filter((key) => key.includes(':v1:game:'))).toHaveLength(5)
})

test('копія гри й файл зберігають «Таблички», невідоме стає звичайним', async ({
  page,
}) => {
  const own = savedGame('Памʼять', tasks, 'mole')
  own.game.templateSettings = { mole: { signs: 'one' } }
  const odd = savedGame('Дивна', tasks, 'mole')
  odd.game.templateSettings = { mole: { signs: 'constructor' } }
  const old = savedGame('Стара', tasks, 'balloons')
  const all = [own, odd, old]
  await page.goto('/teach/games')
  await uploadCopy(
    page,
    all.map(({ set }) => set),
    all.map(({ game }) => game),
  )
  await button(page, 'Відновити').click()
  await status(page, 'Відновлено: ігор 3, наборів 3.')
  await page.goto(`/play/my/${odd.game.id}`)
  await expect(page.getByText('Таблички: завжди видно')).toBeVisible()
  await page.goto('/teach/games')
  await button(page, 'Ще дії: Памʼять').click()
  await button(page, 'Дублювати').click()
  await status(page, 'Створено гру')
  await page
    .getByRole('article', { name: 'Памʼять (копія)', exact: true })
    .getByRole('link', { name: /^Грати|^Запустити/ })
    .click()
  await expect(page.getByText('Таблички: по одній')).toBeVisible()
})

test('завелику відповідь названо ще до гри', async ({ page }) => {
  const long = savedGame(
    'Довга',
    [{ text: 'Що це?', correct: 'ш'.repeat(60), wrong: ['б', '', ''] }],
    'mole',
  )
  await put(page, [long])
  await page.goto(`/teach/games/${long.game.id}`)
  await expect(
    page.getByText(/Не вміщається у грі «Кріт»/).first(),
  ).toBeVisible()
})
