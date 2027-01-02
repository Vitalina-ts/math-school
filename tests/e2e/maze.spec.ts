import { expect, test } from '@playwright/test'
import { doorsOf, placeOf, route, startOf } from '../../src/templates/maze/maze'
import { maze as template } from '../../src/templates/maze'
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
  stored,
} from './editor.helpers'
import {
  check,
  harness,
  moving,
  next,
  product,
  question,
  sizes,
  type Pointer,
} from './helpers'
import {
  answerMaze,
  doors,
  enter,
  field,
  findDoor,
  heroAt,
  lead,
  lives,
  outward,
  readMaze,
  ready,
  startMaze,
  verdict,
} from './maze.helpers'

const fast = (more = '') => harness(`template=maze&speed=fast&${more}`)
const phone = { hasTouch: true, isMobile: true }

for (const pointer of ['mouse', 'touch', 'keyboard'] as Pointer[])
  test.describe(`лабіринт, керування: ${pointer}`, () => {
    if (pointer === 'touch')
      test.use({ ...phone, viewport: { width: 390, height: 844 } })

    test('уся гра з однією помилкою й повтором', async ({ page }) => {
      test.setTimeout(60_000)
      const press = (name: string | RegExp, role: 'link' | 'button') => {
        const target = page.getByRole(role, { name })
        return pointer === 'mouse'
          ? target.click()
          : pointer === 'touch'
            ? target.tap()
            : target.press('Enter')
      }
      await page.goto('/')
      await press(/Таблиця множення.*Лабіринт/, 'link')
      await expect(page.getByText('Розмір лабіринту: середній')).toBeVisible()
      await page.goto(fast('count=3'))
      await press('Почати гру', 'button')
      await expect(doors(page)).toHaveCount(4)
      const wrong = await findDoor(page, 'wrong')
      await lead(page, wrong, pointer)
      await expect(verdict(page)).toHaveCount(0)
      await enter(page, wrong, pointer)
      await expect(page.getByText('Неправильно')).toBeVisible()
      await lives(page, 2)
      await expect(page.locator('[data-way]')).toHaveCount(1)
      await press('Далі', 'button')
      for (const number of [2, 3]) {
        await expect(page.getByText(`${number} з 3`)).toBeVisible()
        await expect(moving(page)).toHaveCount(0)
        const right = await findDoor(page, 'right')
        await lead(page, right, pointer)
        await enter(page, right, pointer)
        await expect(page.getByText('Правильно!')).toBeVisible()
      }
      await expect(question(page)).toHaveText('Гру пройдено!')
      await expect(page.getByText('2 з 3', { exact: true })).toBeVisible()
      await press('Повторити 1 помилку', 'button')
      await expect(question(page)).toHaveText('4 × 7 = ?')
      await lives(page, 3)
      await expect(page.locator('[data-room]')).toHaveCount(0)
    })
  })

test('цифра й Enter діють і тоді, коли фокус був на підказці', async ({
  page,
}) => {
  await startMaze(page, fast())
  await button(page, 'Підказка').press('Enter')
  await page.keyboard.press('2')
  await ready(page)
  await expect(doors(page).nth(1)).toBeFocused()
  // Затриманий Enter — ще не вибір.
  await page.keyboard.press('1')
  await page.keyboard.down('Enter')
  await ready(page)
  for (let i = 0; i < 4; i++) await page.keyboard.down('Enter')
  await expect(verdict(page)).toHaveCount(0)
  await page.keyboard.up('Enter')
  await page.keyboard.press('Enter')
  await expect(verdict(page)).toBeVisible()
})

test('дотик до дальніх дверей лише веде: відповідь — друга дія', async ({
  page,
}) => {
  await startMaze(page, fast())
  for (const door of [0, 3, 1]) {
    await doors(page).nth(door).click()
    await expect(verdict(page)).toHaveCount(0)
    await ready(page)
    await expect(
      page
        .getByRole('status')
        .getByText(`Герой біля дверей ${door + 1}. Натисніть ще раз`),
    ).toHaveCount(1)
  }
  await page.waitForTimeout(400)
  await expect(verdict(page)).toHaveCount(0)
  await lives(page, 3)
  await page.keyboard.press('Enter')
  await expect(verdict(page)).toBeVisible()
})

test('затримана стрілка доводить до дверей, але не заводить', async ({
  page,
}) => {
  await startMaze(page, fast())
  await page.keyboard.press('1')
  await ready(page)
  const key = await outward(page, 0)
  const { maze } = await readMaze(page)
  // Відходимо на крок і вертаємось, тримаючи стрілку назовні.
  const [corner] = doorsOf(maze, 4)
  const back = maze.links[corner][0]
  await page.keyboard.press(back === 1 ? 'ArrowRight' : 'ArrowDown')
  await expect.poll(async () => (await heroAt(page)).cell).toBe(back)
  await page.keyboard.press(back === 1 ? 'ArrowLeft' : 'ArrowUp')
  await page.keyboard.down(key)
  await ready(page)
  await page.waitForTimeout(500)
  // Справжня клавіатура повторює натиск, доки клавішу тримають.
  for (let i = 0; i < 5; i++) await page.keyboard.down(key)
  await expect(verdict(page)).toHaveCount(0)
  await page.keyboard.up(key)
  await page.keyboard.press(key)
  await expect(verdict(page)).toBeVisible()
})

test('стіни не пускають, глухий кут і повернення не коштують нічого', async ({
  page,
}) => {
  await startMaze(page, fast('size=large'))
  const { maze, middle } = await readMaze(page)
  // Крізь стіну: палець тягне навпростець через весь лабіринт.
  const start = middle(startOf(maze))
  for (const [dx, dy] of [
    [400, 0],
    [0, 200],
    [-400, -200],
  ]) {
    await page.mouse.move(start.x, start.y)
    await page.mouse.down()
    await page.mouse.move(start.x + dx, start.y + dy, { steps: 12 })
    for (let i = 0; i < 10; i++) {
      const { x, y } = await heroAt(page)
      const cells = [Math.floor(x + 0.001), Math.ceil(x - 0.001)].flatMap((a) =>
        [Math.floor(y + 0.001), Math.ceil(y - 0.001)].map(
          (b) => b * maze.cols + a,
        ),
      )
      const [a, b] = [...new Set(cells)]
      if (b !== undefined) expect(maze.links[a]).toContain(b)
    }
    await page.mouse.up()
  }
  const door = new Set(doorsOf(maze, 4))
  const dead = maze.links.findIndex(
    (links, cell) => links.length === 1 && !door.has(cell),
  )
  for (const cell of [dead, startOf(maze)]) {
    const { x, y } = middle(cell)
    await page.mouse.click(x, y)
    await expect
      .poll(async () => (await heroAt(page)).cell, { timeout: 9000 })
      .toBe(cell)
  }
  await lives(page, 3)
  await expect(page.getByText('1 з 3')).toBeVisible()
})

test('град натискань — одна відповідь і одне життя', async ({ page }) => {
  await startMaze(page, fast('still'))
  const wrong = await findDoor(page, 'wrong')
  const other = (wrong + 1) % 4
  await page.keyboard.press(String(wrong + 1))
  await ready(page)
  await page.evaluate(
    ([a, b]) => {
      const buttons =
        document.querySelectorAll<HTMLButtonElement>('[data-door]')
      for (let i = 0; i < 5; i++) {
        buttons[a].click()
        buttons[b].click()
        for (const key of ['Enter', String(a + 1), String(b + 1)])
          window.dispatchEvent(new KeyboardEvent('keydown', { key }))
      }
    },
    [wrong, other],
  )
  await lives(page, 2)
  await next(page).evaluate((one: HTMLButtonElement) => {
    one.click()
    one.click()
  })
  await expect(page.getByText('2 з 3')).toBeVisible()
  await page.waitForTimeout(400)
  await expect(page.getByText('2 з 3')).toBeVisible()
  await lives(page, 2)
  const { maze } = await readMaze(page)
  expect((await heroAt(page)).cell).toBe(startOf(maze))
})

test('другий палець під час ведення нічого не вирішує', async ({ browser }) => {
  const context = await browser.newContext({
    ...phone,
    viewport: { width: 390, height: 844 },
  })
  const page = await context.newPage()
  await startMaze(page, fast())
  const { maze, middle } = await readMaze(page)
  const path = route(maze, startOf(maze), doorsOf(maze, 4)[0])
  const touch = await context.newCDPSession(page)
  const [a, far] = [middle(path[0]), middle(doorsOf(maze, 4)[3])]
  const send = (
    type: 'touchStart' | 'touchMove' | 'touchEnd',
    points: object[],
  ) =>
    touch.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: points as { x: number; y: number }[],
    })
  await send('touchStart', [{ ...a, id: 1 }])
  await send('touchStart', [
    { ...a, id: 1 },
    { ...far, id: 2 },
  ])
  await send('touchMove', [
    { ...middle(path[1]), id: 1 },
    { ...far, id: 2 },
  ])
  await send('touchEnd', [])
  await expect.poll(async () => (await heroAt(page)).cell).toBe(path[1])
  await page.waitForTimeout(300)
  expect((await heroAt(page)).cell).toBe(path[1])
  await expect(verdict(page)).toHaveCount(0)
  await context.close()
})

test('пауза спиняє героя між клітинками, а тоді він іде далі', async ({
  page,
}) => {
  await startMaze(page, harness('template=maze'))
  await page.keyboard.press('4')
  await expect.poll(async () => (await heroAt(page)).cell).toBeUndefined()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeVisible()
  const { x, y } = await heroAt(page)
  await expect(moving(page)).toHaveCount(0)
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('1')
  await page.waitForTimeout(600)
  expect(await heroAt(page)).toMatchObject({ x, y })
  await page.keyboard.press('Escape')
  // Далі — з того самого місця й до тих самих дверей.
  await expect(page.getByRole('dialog')).toBeHidden()
  const after = await heroAt(page)
  expect(Math.hypot(after.x - x, after.y - y)).toBeLessThan(1.5)
  await ready(page)
  await expect(
    page.getByRole('button', { name: /^Увійти у двері 4/ }),
  ).toBeVisible()

  // Рух після відповіді теж чекає.
  await page.keyboard.press('4')
  await expect(page.locator('[data-moving]')).toHaveCount(1)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(1600)
  await expect(next(page)).toHaveCount(0)
  await expect(page.getByText('1 з 3')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('[data-moving]')).toHaveCount(0)
})

test('затиснуту до паузи стрілку після неї забуто', async ({ page }) => {
  await startMaze(page, harness('template=maze&size=large'))
  const { maze } = await readMaze(page)
  const start = startOf(maze)
  const names = { 1: 'ArrowRight', [-1]: 'ArrowLeft', [maze.cols]: 'ArrowDown' }
  const to = maze.links[start][0]
  await page.keyboard.down(
    (names as Record<number, string>)[to - start] ?? 'ArrowUp',
  )
  await expect.poll(async () => (await heroAt(page)).cell).toBeUndefined()
  await page.keyboard.press('Escape')
  await page.waitForTimeout(100)
  await page.keyboard.press('Escape')
  await expect(moving(page)).toHaveCount(0)
  const { cell } = await heroAt(page)
  await page.waitForTimeout(500)
  expect((await heroAt(page)).cell).toBe(cell)
})

test('поворот телефона: те саме завдання, життя, рахунок і порядок', async ({
  browser,
}) => {
  const context = await browser.newContext({
    ...phone,
    viewport: { width: 390, height: 844 },
  })
  const page = await context.newPage()
  await startMaze(page, harness('template=maze'))
  await answerMaze(page, 'wrong')
  await next(page).click()
  await expect(page.getByText('2 з 3')).toBeVisible()
  const state = async () => ({
    question: await question(page).innerText(),
    answers: await doors(page).allInnerTexts(),
    lives: await page
      .getByRole('img', { name: /^Життя/ })
      .getAttribute('aria-label'),
  })
  const before = await state()
  const size = () => field(page).getAttribute('data-maze')
  expect(await size()).toBe('7×7')
  await page.keyboard.press('4')
  await expect.poll(async () => (await heroAt(page)).cell).toBeUndefined()

  await page.setViewportSize({ width: 844, height: 390 })
  await expect.poll(size).toBe('7×4')
  expect(await state()).toEqual(before)
  await expect(page.getByText('2 з 3')).toBeVisible()
  const { maze, side } = await readMaze(page)
  expect(side).toBeGreaterThanOrEqual(44)
  expect((await heroAt(page)).cell).toBe(startOf(maze))
  await expect(verdict(page)).toHaveCount(0)

  // Адресний рядок сховався: лабіринт той самий, герой на місці.
  await page.keyboard.press(String((await findDoor(page, 'right')) + 1))
  await ready(page)
  const links = JSON.stringify((await readMaze(page)).maze.links)
  // Порівнюємо лише після перебудови поля, а не раніше за неї.
  const resize = async (width: number, height: number) => {
    const old = (await field(page).boundingBox())!.height
    await page.setViewportSize({ width, height })
    await expect
      .poll(async () => (await field(page).boundingBox())!.height)
      .not.toBe(old)
    await page.waitForTimeout(300)
    expect(JSON.stringify((await readMaze(page)).maze.links)).toBe(links)
    await ready(page)
  }
  await resize(844, 360)
  // Прямо вмістився б і 7×7, але 7×4 не завузький, тож лишається.
  await resize(390, 844)
  await resize(844, 360)

  await answerMaze(page, 'wrong')
  await expect(next(page)).toBeVisible()
  const answeredLinks = JSON.stringify((await readMaze(page)).maze.links)
  const height = (await field(page).boundingBox())!.height
  await page.setViewportSize({ width: 390, height: 844 })
  await expect
    .poll(async () => (await field(page).boundingBox())!.height)
    .not.toBe(height)
  expect(JSON.stringify((await readMaze(page)).maze.links)).toBe(answeredLinks)
  await expect(next(page)).toBeVisible()
  await context.close()
})

test('без руху: кнопки-стрілки проводять від початку до дверей', async ({
  page,
}) => {
  await startMaze(page, fast('still'))
  const { maze } = await readMaze(page)
  const goal = doorsOf(maze, 4)[2]
  for (let i = 0; i < 40; i++) {
    const { cell } = await heroAt(page)
    // Кожен стан — нерухомий, проміжних немає.
    expect(cell).toBeDefined()
    if (cell === goal) break
    const [, to] = route(maze, cell!, goal)
    const names: Record<number, string> = {
      1: 'Праворуч',
      [-1]: 'Ліворуч',
      [maze.cols]: 'Вниз',
      [-maze.cols]: 'Вгору',
    }
    await button(page, names[to - cell!]).click()
    await expect(moving(page)).toHaveCount(0)
  }
  await ready(page)
  await button(page, /^Увійти у двері 3/).click()
  await expect(verdict(page)).toBeVisible()
  await expect(moving(page)).toHaveCount(0)
})

test('туман ховає далеке, але не відповіді; дотик у темряву не веде', async ({
  page,
}) => {
  await startMaze(page, fast('fog&size=large'))
  await expect(page.locator('[data-fog]')).toHaveCount(1)
  for (const door of await doors(page).all()) {
    await expect(door).toBeInViewport({ ratio: 1 })
    // Поверх таблички нічого немає.
    expect(
      await door.evaluate((one) => {
        const { left, top, width, height } = one.getBoundingClientRect()
        const seen = document.elementFromPoint(
          left + width / 2,
          top + height / 2,
        )
        return one.contains(seen)
      }),
    ).toBe(true)
  }
  const { maze, middle } = await readMaze(page)
  const far = middle(doorsOf(maze, 4)[0])
  await page.mouse.click(far.x, far.y)
  await page.waitForTimeout(400)
  expect((await heroAt(page)).cell).toBe(startOf(maze))
  const near = maze.links[startOf(maze)][0]
  await page.mouse.click(middle(near).x, middle(near).y)
  await expect.poll(async () => (await heroAt(page)).cell).toBe(near)
  await answerMaze(page, 'wrong')
  // Після помилки правильну дорогу видно всю.
  await expect(page.locator('[data-fog]')).toHaveCount(0)
})

test('«Герой іде сам»: одна дія, і до дверей вибір можна змінити', async ({
  page,
}) => {
  await startMaze(page, fast('auto'))
  const [wrong, right] = [
    await findDoor(page, 'wrong'),
    await findDoor(page, 'right'),
  ]
  await doors(page).nth(wrong).click()
  await expect(moving(page)).toHaveCount(1)
  await expect(verdict(page)).toHaveCount(0)
  await doors(page).nth(right).click()
  await expect(page.getByText('Правильно!')).toBeVisible({ timeout: 9000 })
  await lives(page, 3)
})

test('до відповіді двері різняться лише номером, місцем і текстом', async ({
  page,
}) => {
  await startMaze(page, fast())
  for (let round = 0; round < 3; round++) {
    const looks = await doors(page).evaluateAll((all) =>
      all.map((one, i) => {
        const text = one.querySelector<HTMLElement>('[data-fit]')!.innerText
        return one.outerHTML
          .replace(/(left|top): [^;]+;/g, '')
          .replaceAll(text.trim(), 'ТЕКСТ')
          .replace(`data-door="${i + 1}"`, '')
          .replace(`Двері ${i + 1}:`, '')
          .replace(`>${i + 1}<`, '><')
      }),
    )
    expect(new Set(looks).size).toBe(1)
    const html = await page.locator('main').innerHTML()
    expect(html).not.toMatch(/correct|правильн(а|ий) відповідь:/i)
    if (round < 2) {
      await answerMaze(page, 'right')
      await expect(page.getByText(`${round + 2} з 3`)).toBeVisible()
    }
  }
})

test('дверей стільки, скільки відповідей: 2, 3 і 4', async ({ page }) => {
  await startMaze(page, fast('texts&still'))
  await expect(doors(page)).toHaveCount(3)
  const right = page.getByRole('button', { name: /360 градусів/ })
  await right.click()
  await right.click()
  await expect(page.getByText('2 з 2')).toBeVisible()
  await expect(doors(page)).toHaveCount(2)
  await page.keyboard.press('2')
  await ready(page)
  const { maze } = await readMaze(page)
  expect((await heroAt(page)).cell).toBe(doorsOf(maze, 2)[1])
})

test('вихід посеред руху й новий початок не лишають старого', async ({
  page,
}) => {
  await startMaze(page, harness('template=maze'))
  await page.keyboard.press('1')
  await expect(moving(page)).toHaveCount(1)
  await page.getByRole('button', { name: 'Вийти', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Вийти' }).click()
  await page.getByRole('button', { name: 'Почати гру' }).click()
  await expect(doors(page)).toHaveCount(4)
  const { maze } = await readMaze(page)
  expect((await heroAt(page)).cell).toBe(startOf(maze))
  await page.waitForTimeout(600)
  expect((await heroAt(page)).cell).toBe(startOf(maze))
  await lives(page, 3)
})

test('стрілки не гортають сторінки, а на паузі не перехоплені', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 500 })
  await startMaze(page, fast('long'))
  const prevented = (key: string) =>
    page.evaluate((key) => {
      const event = new KeyboardEvent('keydown', {
        key,
        code: key,
        cancelable: true,
      })
      return !window.dispatchEvent(event)
    }, key)
  expect(await prevented('ArrowDown')).toBe(true)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeVisible()
  expect(await prevented('ArrowDown')).toBe(false)
})

test('справжнє місце під відповідь не менше за обіцяне конструкторові', async ({
  page,
}) => {
  for (const [i, [width, height]] of [
    [360, 640],
    [568, 320],
  ].entries()) {
    await page.setViewportSize({ width, height })
    await startMaze(page, fast('still'))
    const least = template.limits.answers[i]
    const measure = async () => {
      for (const box of await page.locator('[data-fit]').all()) {
        const { w, h } = await box.evaluate((one) => {
          const style = getComputedStyle(one)
          return {
            w:
              one.clientWidth -
              parseFloat(style.paddingLeft) -
              parseFloat(style.paddingRight),
            h: one.clientHeight,
          }
        })
        expect(w).toBeGreaterThanOrEqual(least.width)
        expect(h).toBeGreaterThanOrEqual(least.height)
      }
    }
    await measure()
    await answerMaze(page, 'wrong')
    await expect(next(page)).toBeVisible()
    await measure()
  }
})

test('дроби видно повністю на найвужчих екранах', async ({ page }) => {
  for (const [width, height] of [
    [360, 640],
    [568, 320],
    [667, 375],
  ]) {
    await page.setViewportSize({ width, height })
    await startMaze(page, '/play/maze-fractions')
    await expect(page.locator('[data-door] .katex')).toHaveCount(4)
    await page.evaluate(() => document.fonts.ready)
    const found = await page.locator('[data-door]').evaluateAll((all) =>
      all.map((door) => {
        const body = door.getBoundingClientRect()
        return [...door.querySelectorAll('.mfrac .mord .mord')].map((one) => {
          const size = parseFloat(getComputedStyle(one).fontSize)
          const range = document.createRange()
          range.selectNodeContents(one)
          const box = range.getBoundingClientRect()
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
        expect(size, `${width}×${height}`).toBeGreaterThanOrEqual(18)
        expect(inside).toBe(true)
      }
    }
  }
})

for (const theme of ['light', 'dark'] as const)
  for (const [width, height] of [...sizes, [667, 375], [568, 320]])
    test(`лабіринт ${width}×${height} ${theme}`, async ({ page }) => {
      test.setTimeout(60_000)
      const name = (screen: string) => `maze-${screen}-${width}-${theme}`
      await page.setViewportSize({ width, height })
      await page.emulateMedia({ colorScheme: theme })
      await page.goto('/play/maze-fractions')
      await check(page, name('start'))
      await startMaze(page, '/play/maze-fractions')
      await expect(page.locator('[data-door] .katex')).toHaveCount(4)
      await page.waitForTimeout(400)
      await check(page, name('fractions'), true)
      expect((await readMaze(page)).side).toBeGreaterThanOrEqual(44)

      await startMaze(page, fast('size=large'))
      await page.waitForTimeout(400)
      expect((await readMaze(page)).side).toBeGreaterThanOrEqual(44)
      const wrong = await findDoor(page, 'wrong')
      await page.keyboard.press(String(wrong + 1))
      await ready(page)
      await check(page, name('ready'), true)
      await page.keyboard.press(String(wrong + 1))
      await expect(next(page)).toBeVisible()
      await check(page, name('mistake'))
      const { maze } = await readMaze(page)
      const cell = doorsOf(maze, 4)[wrong]
      expect((await heroAt(page)).cell).toBe(cell)
      expect(placeOf(maze, cell)).toBeDefined()
      await next(page).click()
      await page.waitForTimeout(400)
      await page.keyboard.press('Escape')
      await check(page, name('pause'), true)
      await page.keyboard.press('Escape')
      await answerMaze(page, 'right')
      await expect(page.getByText('3 з 3')).toBeVisible()
      await page.waitForTimeout(400)
      await check(page, name('room'), true)

      await startMaze(page, fast('fog&still&size=large'))
      await check(page, name('fog-still'), true)
      await startMaze(page, fast('texts&still'))
      await check(page, name('texts'), height > 400)
    })

test('викладач налаштовує лабіринт, і той самий набір іде в трьох іграх', async ({
  page,
}) => {
  test.setTimeout(60_000)
  await create(page, 'Моя з формулами')
  await fillTask(page, {
    text: '√(16) + x^2, якщо x = 1. Скільки це від {10/1}?',
    correct: '{1/2}',
    wrong: ['√(5)', 'x^2 + 1', '{2/5}'],
    hint: '√(16) = 4',
    explanation: '4 + 1 = 5, а {5/10} = {1/2}',
  })
  await step(page, 'Шаблон')
  await page.getByRole('radio', { name: /^Лабіринт/ }).check({ force: true })
  await step(page, 'Правила')
  await expect(page.getByRole('radio', { name: 'Середній' })).toBeChecked()
  await page.getByRole('radio', { name: 'Малий' }).check({ force: true })
  await page.getByRole('switch', { name: /^Туман/ }).click()
  await page.getByRole('radio', { name: 'Швидка' }).check({ force: true })
  await save(page)
  await page.reload()
  await step(page, 'Правила')
  await expect(page.getByRole('radio', { name: 'Малий' })).toBeChecked()
  await expect(page.getByRole('switch', { name: /^Туман/ })).toBeChecked()
  await expect(
    page.getByRole('switch', { name: /^Герой іде сам/ }),
  ).not.toBeChecked()

  // Інший шаблон не має цих правил, а повернення їх не губить.
  await step(page, 'Шаблон')
  await page.getByRole('radio', { name: /^Паровозик/ }).check({ force: true })
  await step(page, 'Правила')
  await expect(page.getByText('Розмір лабіринту')).toHaveCount(0)
  await step(page, 'Шаблон')
  await page.getByRole('radio', { name: /^Лабіринт/ }).check({ force: true })
  await step(page, 'Правила')
  await expect(page.getByRole('radio', { name: 'Малий' })).toBeChecked()

  await button(page, 'Запустити').click()
  await expect(page.getByText('Розмір лабіринту: малий')).toBeVisible()
  await expect(page.getByText(/^Туман:/)).toBeVisible()
  await button(page, 'Почати гру').click()
  await expect(page.locator('[data-fog]')).toHaveCount(1)
  await expect(question(page).locator('.katex')).not.toHaveCount(0)
  await expect(page.locator('[data-door] .katex')).not.toHaveCount(0)
  const right = doors(page).filter({ hasText: '1/2' })
  await right.click()
  await ready(page)
  await right.click()
  await expect(question(page)).toHaveText('Гру пройдено!')

  // Ще дві гри з тими самими завданнями: набір лишається один.
  for (const name of ['Повітряні кульки', 'Паровозик']) {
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
      page.locator('main ul button, [data-track]').filter({ hasText: '1/2' }),
    ).toHaveCount(1)
  }
  const records = await stored(page)
  expect(records.filter(([key]) => key.includes(':set:'))).toHaveLength(1)
  expect(records.filter(([key]) => key.includes(':game:'))).toHaveLength(3)
})

test('стара копія без лабіринту й копія з невідомим розміром відкриваються', async ({
  page,
}) => {
  const old = savedGame('Стара', undefined, 'train')
  old.game.templateSettings = { train: { schedule: true } }
  const odd = savedGame('Дивна', undefined, 'maze')
  odd.game.templateSettings = { maze: { size: 'гігантський', fog: 'так' } }
  await page.goto('/teach/games')
  await page.getByLabel('Відновити з файлу').setInputFiles({
    name: 'copy.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        format: 'math-studio-backup',
        version: 1,
        sets: [old.set, odd.set],
        games: [old.game, odd.game],
      }),
    ),
  })
  await button(page, 'Відновити').click()
  await status(page, 'Відновлено: ігор 2, наборів 2.')
  await page.goto(`/play/my/${old.game.id}`)
  await expect(page.getByText(/^Вчасно/)).toBeVisible()
  await page.goto(`/play/my/${odd.game.id}`)
  await expect(page.getByText('Розмір лабіринту: середній')).toBeVisible()
  await button(page, 'Почати гру').click()
  await expect(field(page)).toHaveAttribute('data-maze', '9×5')
  await expect(page.locator('[data-fog]')).toHaveCount(0)
})

test('гра з одного завдання й завелика відповідь', async ({ page }) => {
  const one = savedGame(
    'Одне',
    [{ text: '2 × 3 = ?', correct: '6', wrong: ['5', '', ''] }],
    'maze',
  )
  const wide = savedGame(
    'Завелика',
    [
      {
        text: 'x',
        correct: `{${'9'.repeat(28)}/${'8'.repeat(28)}}`,
        wrong: ['5', '', ''],
      },
    ],
    'maze',
  )
  await put(page, [one, wide])
  await startMaze(page, `/play/my/${one.game.id}`)
  await expect(doors(page)).toHaveCount(2)
  expect(await product(page)).toBe('6')
  await answerMaze(page, 'right')
  await expect(question(page)).toHaveText('Гру пройдено!')
  await page.goto(`/play/my/${wide.game.id}`)
  await expect(page.getByText(/не вміщається у грі «Лабіринт»/)).toBeVisible()
})

test('дотик одразу після швидкого ведення пальцем не губиться', async ({
  browser,
}) => {
  test.setTimeout(60_000)
  const context = await browser.newContext({
    ...phone,
    viewport: { width: 390, height: 844 },
  })
  const page = await context.newPage()
  for (const door of [0, 1, 2, 3, 0, 1, 2, 3]) {
    await startMaze(page, fast('size=small&count=1'))
    await lead(page, door, 'touch')
    await enter(page, door, 'touch')
    // Відповідь дано: двері рухаються або вже видно розбір.
    await expect(
      page.locator('[data-moving]').or(verdict(page)).first(),
    ).toBeVisible({ timeout: 1500 })
  }
  await context.close()
})

test('карта походу довша за місце: решта числом', async ({ page }) => {
  test.setTimeout(60_000)
  await startMaze(page, fast('still&many=9'))
  for (let i = 1; i <= 8; i++) {
    const right = page.getByRole('button', {
      name: new RegExp(`двері \\d: ${i}$`, 'i'),
    })
    await right.click()
    await right.click()
    if (i < 8) await expect(page.getByText(`${i + 1} з 9`)).toBeVisible()
  }
  await expect(page.getByText('Пройдено кімнат: 8')).toHaveCount(1)
  await expect(page.locator('[data-room]')).toHaveCount(5)
  await expect(page.getByText('+3', { exact: true })).toBeVisible()
  await check(page, 'maze-rooms', true)
})
