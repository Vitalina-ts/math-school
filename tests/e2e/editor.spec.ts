import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import {
  answer,
  balloons,
  deliver,
  harness,
  mistake,
  next,
  question,
  right,
  tracks,
  wagonsInTrain,
  type Pointer,
} from './helpers'
import {
  button,
  create,
  drafts,
  field,
  fillTask,
  presser,
  product,
  put,
  save,
  savedGame,
  status,
  step,
  stored,
  tasks,
  wrong,
} from './editor.helpers'

for (const pointer of ['mouse', 'touch', 'keyboard'] as Pointer[]) {
  test.describe(`створення: ${pointer}`, () => {
    if (pointer === 'touch')
      test.use({
        hasTouch: true,
        isMobile: true,
        viewport: { width: 390, height: 844 },
      })

    test('від «Створити гру» до проходження в обох шаблонах', async ({
      page,
    }) => {
      test.setTimeout(60_000)
      const press = presser(page, pointer)
      await page.goto('/')
      await press('Створити гру', 'link')
      await press('Далі: завдання')
      await expect(field(page, 'Назва гри')).toBeFocused()
      await page.keyboard.type('Множення')
      const own = [
        { ...tasks[0], hint: 'Десять разів по шість мінус шість' },
        { ...tasks[1], explanation: 'Сім разів по вісім — 56' },
        tasks[2],
      ]
      for (const [i, task] of own.entries()) {
        if (i) {
          await press('Додати завдання')
          await expect(field(page, 'Умова')).toBeFocused()
        }
        await fillTask(page, task)
      }
      await press('Далі: правила')
      await press('Життя: більше')
      await expect(page.locator('output')).toHaveText('4')
      await press(/^Зберегти й запустити/)

      // Учень бачить саме введене.
      await expect(question(page)).toHaveText('Множення')
      await press('Почати гру')
      await expect(question(page)).toHaveText('6 × 9 = ?')
      const url = page.url()
      await press('Підказка')
      await expect(page.getByText(own[0].hint!)).toBeVisible()
      await right(page, pointer)
      await mistake(page, pointer)
      await expect(page.getByText(own[1].explanation!)).toBeVisible()
      await expect(
        page.getByRole('img', { name: 'Життя: 3 з 4' }),
      ).toBeVisible()
      await next(page).press('Enter')
      await answer(page, 'right', pointer)
      await expect(page.getByText('2 з 3', { exact: true })).toBeVisible()

      // Після оновлення гра на місці. Інший шаблон — без нового введення.
      await page.reload()
      await expect(question(page)).toHaveText('Множення')
      await page.goto('/teach/games')
      await press(/^Змінити\s*: Множення$/, 'link')
      await press('Шаблон')
      await press(/^Паровозик/, 'radio')
      await press('Правила')
      await page.getByRole('switch', { name: /Вчасно/ }).press('Space')
      await press('Шаблон')
      await press(/^Повітряні кульки/, 'radio')
      await press('Правила')
      await expect(page.getByRole('switch', { name: /Вчасно/ })).toHaveCount(0)
      await press('Шаблон')
      await press(/^Паровозик/, 'radio')
      await press('Правила')
      await expect(page.getByRole('switch', { name: /Вчасно/ })).toBeChecked()
      await expect(page.locator('output')).toHaveText('4')
      await press(/^Зберегти й запустити/)
      await expect(page).toHaveURL(url)
      await expect(page.getByText(/^Вчасно: /)).toBeVisible()
      await expect(page.getByText('Поспішати не треба')).toHaveCount(0)
      await press('Почати гру')
      await expect(tracks(page).first()).toBeVisible()
      await expect(page.getByRole('timer')).toBeVisible()
      await deliver(page, 'right', pointer)
      await expect(question(page)).toHaveText('7 × 8 = ?')
      await deliver(page, 'wrong', pointer)
      await expect(page.getByText(own[1].explanation!)).toBeVisible()
      await next(page).press('Enter')
      await expect(question(page)).toHaveText('4 × 7 = ?')
      await deliver(page, 'right', pointer)
      await expect(page.getByText('2 з 3', { exact: true })).toBeVisible({
        timeout: 15_000,
      })
    })
  })
}

test('формули працюють в умові, відповідях, підказці й поясненні обох ігор', async ({
  page,
}) => {
  await create(page, 'Дроби')
  await fillTask(page, {
    text: '√(16) + x_1^2 = ?',
    correct: '{3/4}',
    wrong: ['x^2', 'a_1', '√(5)'],
    hint: 'Згадайте {1/2} і √(9)',
    explanation: 'Бо x^2 = {9/4}',
  })
  await expect(page.locator('main .katex')).not.toHaveCount(0)
  await expect(page.locator('main .katex-error')).toHaveCount(0)
  for (const template of ['Повітряні кульки', 'Паровозик']) {
    await step(page, 'Шаблон')
    await page.locator('label', { hasText: template }).click()
    for (const play of ['перегляд', 'гра']) {
      if (play === 'гра') {
        await step(page, 'Правила')
        await button(page, /запустити/i).click()
      } else await button(page, 'Переглянути').click()
      await button(page, 'Почати гру').click()
      await expect(question(page).locator('.katex')).not.toHaveCount(0)
      const answers = page
        .locator('main ul button, [data-track]')
        .filter({ has: page.locator('.katex') })
      await expect(answers).toHaveCount(4)
      await button(page, 'Підказка').click()
      const hint = page.getByText('Згадайте').locator('xpath=ancestor::*[2]')
      await expect(hint.locator('.katex')).not.toHaveCount(0)
      const right = await page
        .locator('main ul button, [data-track]')
        .evaluateAll((all) =>
          all.findIndex((one) => one.querySelector('.mfrac')),
        )
      expect(right).toBeGreaterThanOrEqual(0)
      const other = (right + 1) % 4
      await page.keyboard.press(String(other + 1))
      if (template === 'Паровозик') await page.keyboard.press('Enter')
      await expect(page.getByText('Неправильно', { exact: true })).toBeVisible()
      await expect(
        page
          .getByText('Бо', { exact: false })
          .locator('xpath=ancestor-or-self::*[3]')
          .locator('.katex')
          .first(),
      ).toBeVisible()
      if (play === 'гра') await page.goBack()
      else {
        await button(page, 'Вийти').click()
        await page
          .getByRole('dialog')
          .getByRole('button', { name: 'Вийти' })
          .click()
        await button(page, 'Закрити перегляд').click()
      }
    }
  }
})

test('знак стає туди, де курсор, замість виділеного, і межу не переходить', async ({
  page,
}) => {
  await create(page)
  const text = field(page, 'Умова')
  await text.fill('2 +  = ?')
  await text.evaluate((one: HTMLInputElement) => one.setSelectionRange(4, 4))
  await button(page, 'Дріб').click()
  await expect(text).toHaveValue('2 + {1/2} = ?')
  await expect(text).toBeFocused()
  // Чисельник уже виділено: друкуємо поверх.
  await page.keyboard.type('7')
  await expect(text).toHaveValue('2 + {7/2} = ?')
  await text.evaluate((one: HTMLInputElement) => one.setSelectionRange(0, 1))
  await button(page, 'Пі').click()
  await expect(text).toHaveValue('π + {7/2} = ?')

  const correct = field(page, 'Правильна')
  await correct.fill('1'.repeat(58))
  await button(page, 'Дріб').click()
  await expect(correct).toHaveValue('1'.repeat(58))
  await button(page, 'Градус').click()
  await expect(correct).toHaveValue('1'.repeat(58) + '°')
})

test('недописане зберігається, але не запускається, і помилка веде до поля', async ({
  page,
}) => {
  await create(page)
  await fillTask(page, tasks[0])
  await button(page, 'Додати завдання').click()
  await fillTask(page, { text: '5 × 5 = ?', wrong: ['10'] })
  await button(page, 'Додати завдання').click()
  await fillTask(page, tasks[1])
  await button(page, 'Переглянути').click()
  await expect(page.getByRole('alert')).toContainText('Завдання 2')
  await expect(field(page, 'Правильна')).toBeFocused()
  await expect(field(page, 'Умова')).toHaveValue('5 × 5 = ?')
  await save(page)
  const id = page.url().match(/games\/([\w-]+)/)![1]

  await step(page, 'Правила')
  await expect(button(page, /запустити/i)).toHaveCount(0)
  await button(page, /^Завдання 2, правильна/).click()
  await expect(field(page, 'Правильна')).toBeFocused()

  await page.goto('/teach/games')
  const card = page.getByRole('article', { name: 'Моя гра' })
  await expect(card).toContainText('Не завершено')
  await expect(card).toContainText('Завдання 2')
  await expect(card.getByRole('link', { name: /Запустити/ })).toHaveCount(0)

  // І за прямою адресою теж.
  await page.goto(`/play/my/${id}`)
  await expect(question(page)).toHaveText('Гру ще не завершено')
  await expect(page.getByText(/^Завдання 2, правильна/)).toBeVisible()
  await page.getByRole('link', { name: 'Виправити' }).click()
  await field(page, 'Назва гри').waitFor()
  await page
    .getByRole('navigation', { name: 'Завдання' })
    .getByRole('button')
    .nth(1)
    .click()
  await field(page, 'Правильна').fill('25')
  await step(page, 'Правила')
  await button(page, 'Зберегти й запустити').click()
  await expect(button(page, 'Почати гру')).toBeVisible()
})

test('завелика для кульки відповідь і зламана формула мають пояснення', async ({
  page,
}) => {
  await create(page)
  await fillTask(page, {
    text: '1 + 1 = ?',
    correct: '2',
    wrong: ['дуже довга відповідь, яка точно ніде не вміститься цілком'],
  })
  await expect(page.getByText('Є задовгі відповіді').first()).toBeVisible()
  await button(page, 'Переглянути').click()
  await expect(wrong(page, 1)).toBeFocused()
  await expect(page.getByText(/^Не вміщається у грі/)).toBeVisible()
  await wrong(page, 1).fill('$\\frac{1$')
  await expect(
    page.getByText('Формулу не вдалося показати. Перевірте запис.', {
      exact: true,
    }),
  ).toBeVisible()
  await button(page, 'Переглянути').click()
  await expect(wrong(page, 1)).toBeFocused()
  await wrong(page, 1).fill('3')
  await button(page, 'Переглянути').click()
  await expect(button(page, 'Почати гру')).toBeVisible()
})

test('завдання додаємо, копіюємо, міняємо місцями, видаляємо й повертаємо клавіатурою', async ({
  page,
}) => {
  const data = savedGame('Гра')
  await put(page, [data])
  await page.goto(`/teach/games/${data.game.id}`)
  const list = page
    .getByRole('navigation', { name: 'Завдання' })
    .getByRole('listitem')
  const order = async (texts: string[]) => {
    await expect(list).toHaveCount(texts.length)
    for (const [i, text] of texts.entries())
      await expect(list.nth(i)).toContainText(text)
  }
  const [a, b, c] = ['6 × 9', '7 × 8', '4 × 7']
  await order([a, b, c])
  await button(page, 'Перемістити нижче').press('Enter')
  await order([b, a, c])
  await expect(button(page, 'Перемістити нижче')).toBeFocused()
  await status(page, 'Тепер це завдання № 2.')
  await button(page, 'Перемістити вище').press('Enter')
  await button(page, 'Перемістити вище').press('Enter')
  await order([a, b, c])
  await button(page, 'Дублювати завдання').press('Enter')
  await order([a, a, b, c])
  await expect(field(page, 'Умова')).toBeFocused()
  await field(page, 'Умова').fill('Копія')
  await order([a, 'Копія', b, c])
  await button(page, 'Видалити завдання').press('Enter')
  await order([a, b, c])
  await expect(button(page, 'Повернути')).toBeFocused()
  await page.keyboard.press('Enter')
  await order([a, 'Копія', b, c])
  await expect(field(page, 'Умова')).toBeFocused()
  // Останнє завдання лишається.
  for (let i = 0; i < 5; i++)
    await button(page, 'Видалити завдання').press('Enter')
  await expect(list).toHaveCount(1)
})

test('перегляд: без збереження, з паузою й виходом, редактор лишається', async ({
  page,
}) => {
  await create(page)
  await fillTask(page, tasks[0])
  await button(page, 'Додати завдання').click()
  await fillTask(page, tasks[1])
  await status(page, /Чернетку записано/)
  const before = await page.evaluate(() => JSON.stringify(localStorage))
  await button(page, 'Переглянути').click()
  await expect(page.getByText('Перегляд: так бачить учень')).toBeVisible()
  await button(page, 'Почати гру').click()
  await expect(balloons(page).first()).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeHidden()
  await right(page)
  await answer(page, 'right')
  await expect(question(page)).toHaveText('Гру пройдено!')
  expect(await page.evaluate(() => JSON.stringify(localStorage))).toBe(before)
  expect(await stored(page)).toEqual([])
  await button(page, 'Закрити перегляд').click()
  await expect(button(page, 'Переглянути')).toBeFocused()
  await expect(field(page, 'Умова')).toHaveValue('7 × 8 = ?')
  // «Назад» телефона під час перегляду теж повертає до редактора.
  await button(page, 'Переглянути').click()
  await expect(button(page, 'Почати гру')).toBeVisible()
  await page.goBack()
  await expect(field(page, 'Умова')).toHaveValue('7 × 8 = ?')
  await expect(page.getByRole('dialog')).toBeHidden()
})

test('перехід питає про незбережене: залишитися, не зберігати, зберегти', async ({
  page,
}) => {
  const data = savedGame('Гра')
  await put(page, [data])
  await page.goto('/teach/games')
  await page.getByRole('link', { name: /^Змінити\s*: Гра$/ }).click()
  await expect(field(page, 'Умова')).toBeVisible()
  // Без змін — без запитань.
  await page.goBack()
  await page.getByRole('link', { name: /^Змінити\s*: Гра$/ }).click()
  await field(page, 'Умова').fill('Нове')
  const leave = () =>
    page.getByRole('link', { name: 'Мої ігри' }).first().click()
  await leave()
  await expect(page.getByRole('dialog')).toContainText('не збережено')
  await button(page, 'Залишитися').click()
  await expect(field(page, 'Умова')).toHaveValue('Нове')
  await page.goBack()
  await button(page, 'Не зберігати').click()
  await expect(page).toHaveURL(/\/teach\/games$/)
  expect(await drafts(page)).toEqual([])
  await page.getByRole('link', { name: /^Змінити\s*: Гра$/ }).click()
  await expect(field(page, 'Умова')).toHaveValue('6 × 9 = ?')
  await field(page, 'Умова').fill('Інше')
  await leave()
  await button(page, 'Зберегти й вийти').click()
  await expect(page).toHaveURL(/\/teach\/games$/)
  await expect(page.getByRole('dialog')).toBeHidden()
  expect(await drafts(page)).toEqual([])
  expect(JSON.stringify(await stored(page))).toContain('Інше')
})

test('чернетка переживає закриття: відновити або відкинути', async ({
  page,
}) => {
  const warnings: string[] = []
  page.on('dialog', (dialog) => {
    warnings.push(dialog.type())
    void dialog.accept()
  })
  await create(page, 'Чернетка')
  await fillTask(page, tasks[0])
  await status(page, /Чернетку записано/)
  await page.reload()
  expect(warnings).toEqual(['beforeunload'])
  await expect(page.getByRole('dialog')).toContainText('Є незбережені зміни')
  // Вікно не закривається випадково.
  await page.keyboard.press('Escape')
  await page.mouse.click(3, 3)
  await expect(page.getByRole('dialog')).toBeVisible()
  await button(page, 'Відновити').click()
  await expect(field(page, 'Назва гри')).toHaveValue('Чернетка')
  await expect(field(page, 'Правильна')).toHaveValue('54')

  // Її видно й у списку, хоча гру ще не збережено.
  await status(page, /Чернетку записано/)
  await page.goto('/teach/games')
  await page.getByRole('link', { name: /^Продовжити\s*: Чернетка$/ }).click()
  await button(page, 'Відкинути').click()
  await expect(field(page, 'Назва гри')).toHaveValue('')
  expect(await drafts(page)).toEqual([])
  await page.goto('/teach/games')
  await expect(page.getByText('Тут будуть ваші ігри')).toBeVisible()
})

test('відновлена й одразу збережена чернетка більше не пропонується', async ({
  page,
}) => {
  const data = savedGame('Гра')
  await put(page, [data])
  await page.goto(`/teach/games/${data.game.id}`)
  await field(page, 'Умова').fill('Нове')
  await status(page, /Чернетку записано/)
  page.on('dialog', (dialog) => void dialog.accept())
  await page.reload()
  await button(page, 'Відновити').click()
  await button(page, 'Зберегти').click()
  await status(page, /^Збережено/)
  await page.reload()
  await expect(field(page, 'Умова')).toHaveValue('Нове')
  await expect(page.getByRole('dialog')).toBeHidden()
})

test('дві вкладки: копія зберігає обидві версії, заміна — лише за згодою', async ({
  page,
  context,
}) => {
  const data = savedGame('Гра')
  await put(page, [data])
  const other = await context.newPage()
  const url = `/teach/games/${data.game.id}`
  await page.goto(url)
  await other.goto(url)
  await field(other, 'Умова').fill('З іншої')
  await save(other)
  await field(page, 'Умова').fill('Моя')
  await button(page, 'Зберегти').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('в іншій вкладці')
  expect(JSON.stringify(await stored(page))).not.toContain('Моя')
  await button(page, 'Скасувати').click()
  await expect(field(page, 'Умова')).toHaveValue('Моя')
  await button(page, 'Зберегти').click()
  await button(page, 'Зберегти як копію').click()
  await expect(page).not.toHaveURL(url)
  await expect(field(page, 'Умова')).toHaveValue('Моя')
  await expect(dialog).toBeHidden()
  expect(JSON.stringify(await stored(page))).toContain('З іншої')
  expect(await stored(page)).toHaveLength(4)

  // Список у першій вкладці оновлюється сам.
  await page.goto('/teach/games')
  await expect(page.getByRole('article')).toHaveCount(2)
  await field(other, 'Назва гри').fill('Перейменована')
  await save(other)
  await expect(
    page.getByRole('article', { name: 'Перейменована' }),
  ).toBeVisible()

  await page.goto(url)
  await field(page, 'Умова').fill('Замінена')
  await field(other, 'Умова').fill('Ще одна')
  await save(other)
  await button(page, 'Зберегти').click()
  await button(page, 'Замінити').click()
  await status(page, /^Збережено/)
  expect(JSON.stringify(await stored(page))).toContain('Замінена')
})

test('подвійне «Зберегти» створює одну гру', async ({ page }) => {
  await create(page)
  await fillTask(page, tasks[0])
  await button(page, 'Зберегти').evaluate((one: HTMLButtonElement) => {
    one.click()
    one.click()
  })
  await status(page, /^Збережено/)
  await button(page, 'Зберегти').dblclick()
  await status(page, /^Збережено/)
  await expect(page.getByRole('dialog')).toBeHidden()
  expect(await stored(page)).toHaveLength(2)
})

test('переповнене сховище: текст лишається, повтор зберігає', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const setItem = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if ((window as { full?: boolean }).full)
        throw new DOMException('full', 'QuotaExceededError')
      setItem.call(this, key, value)
    }
  })
  await create(page)
  const full = (value: boolean) =>
    page.evaluate((value) => Object.assign(window, { full: value }), value)
  await full(true)
  await fillTask(page, tasks[0])
  await status(page, /Чернетку записати не вдалося/)
  await button(page, 'Зберегти').click()
  await expect(page.getByRole('alert')).toContainText('скінчилося місце')
  await expect(field(page, 'Умова')).toHaveValue('6 × 9 = ?')
  expect(await stored(page)).toEqual([])
  await full(false)
  await save(page)
  await expect(
    page.getByRole('alert').filter({ hasText: 'місце' }),
  ).toHaveCount(0)
  expect(await stored(page)).toHaveLength(2)
})

test('заборонене сховище: приклади працюють, конструктор пояснює', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.addInitScript(() =>
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('denied', 'SecurityError')
      },
    }),
  )
  for (const url of [
    '/teach/games',
    '/teach/games/new',
    '/teach/sets',
    '/teach/games/a?template=train',
    '/teach/sets/a?new=1',
  ]) {
    await page.goto(url)
    await expect(page.getByRole('alert')).toContainText('не дає зберігати')
  }
  await page.goto('/play/a')
  await expect(question(page)).toHaveText('Гру не знайдено')
  await page.goto('/play/demo')
  await expect(button(page, 'Почати гру')).toBeVisible()
  expect(errors).toEqual([])
})

test('новий шаблон зʼявляється в редакторі без змін у ньому', async ({
  page,
}) => {
  await page.goto(harness('page=editor'))
  await field(page, 'Умова').waitFor()
  await expect(page.getByText('Пробний шаблон')).toBeVisible()
  await step(page, 'Шаблон')
  // Чотири справжні й пробний.
  // Усі ігри з реєстру й пробна.
  const games = await page.evaluate(
    () => (window as unknown as { templates: unknown[] }).templates.length,
  )
  await expect(page.getByRole('radio')).toHaveCount(games + 1)
  await page.locator('label', { hasText: 'Пробний шаблон' }).click()
  await button(page, 'Переглянути').click()
  await button(page, 'Почати гру').click()
  await expect(question(page)).toHaveText('6 × 9 = ?')
})

test('шкідливий текст у кожному полі лишається текстом', async ({ page }) => {
  const evil = '<img src=x onerror=window.hacked=1>'
  const link = '$\\href{javascript:window.hacked=1}{x}$'
  const data = savedGame(`${evil}`, [
    {
      text: evil + link,
      correct: '5',
      wrong: ['<b>1</b>', '6', ''],
      hint: evil + link,
      explanation: evil + link,
    },
  ])
  await put(page, [data])
  for (const url of [
    '/teach/games',
    '/teach/sets',
    '/teach/games/new',
    `/teach/games/${data.game.id}`,
    `/teach/sets/${data.set.id}`,
  ]) {
    await page.goto(url)
    await expect(page.getByText(evil).first()).toBeVisible()
  }
  await page.goto(`/play/my/${data.game.id}`)
  await button(page, 'Почати гру').click()
  await button(page, 'Підказка').click()
  await expect(page.getByText(evil).first()).toBeVisible()
  await expect(
    page.locator('main img, main a[href^="javascript"]'),
  ).toHaveCount(0)
  expect(await page.evaluate(() => 'hacked' in window)).toBe(false)
})

test('50 найдовших завдань: редактор відповідає, гра зберігається', async ({
  page,
}) => {
  test.setTimeout(60_000)
  const data = savedGame(
    'Велика',
    Array.from({ length: 50 }, (_, i) => ({
      text: `${i} {1/2} ${'слово '.repeat(40)}`.slice(0, 200),
      correct: String(i),
      wrong: [String(i + 100), String(i + 200), String(i + 300)],
      hint: `{1/3} ${'підказка '.repeat(60)}`.slice(0, 500),
      explanation: `√(5) ${'пояснення '.repeat(60)}`.slice(0, 500),
    })),
  )
  await put(page, [data])
  await page.goto(`/teach/games/${data.game.id}`)
  const text = field(page, 'Умова')
  await text.waitFor()
  await expect(button(page, 'Додати завдання')).toHaveAttribute(
    'aria-disabled',
    'true',
  )
  await button(page, 'Додати завдання').press('Enter')
  await expect(page.getByRole('listitem')).not.toHaveCount(0)
  await expect(page.getByText('50 з 50')).toBeVisible()
  await text.fill('')
  const began = Date.now()
  await text.pressSequentially('123456789012345678901234567890')
  // Запас великий: ловимо лише редактор, що завмирає на кожній літері.
  expect(Date.now() - began).toBeLessThan(6000)
  await save(page)
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    ),
  ).toBeLessThanOrEqual(0)
  expect(JSON.stringify(await stored(page))).toContain(
    '123456789012345678901234567890',
  )
})

test('сторінка учня не завантажує конструктора', async ({ page }) => {
  const data = savedGame('Гра')
  await put(page, [data])
  const files = new Set<string>()
  page.on('request', (request) => {
    const { pathname } = new URL(request.url())
    if (pathname.endsWith('.js')) files.add(pathname)
  })
  for (const url of ['/play/demo', `/play/my/${data.game.id}`, '/']) {
    await page.goto(url)
    await page.waitForLoadState('networkidle')
  }
  expect(files.size).toBeGreaterThan(3)
  expect(
    [...files].map((file) => readFileSync(`dist${file}`, 'utf8')).join('\n'),
  ).not.toMatch(/Зробити окрему копію|Додати завдання|Відновити з файлу/)
})

test('правильної відповіді власної гри не видно в розмітці', async ({
  page,
}) => {
  const data = savedGame('Гра', [product(6, 9)])
  for (const template of ['balloons', 'train']) {
    data.game.template = template
    await put(page, [data])
    const looks = new Set<string>()
    for (let i = 0; i < 6; i++) {
      await page.goto(`/play/my/${data.game.id}`)
      await button(page, 'Почати гру').click()
      const choices = page.locator(
        template === 'train' ? '[data-track]' : 'main ul button',
      )
      await expect(choices).toHaveCount(3)
      const html = await choices.evaluateAll((all) =>
        all.map((one) => [
          one.textContent!.includes('54'),
          one.getAttributeNames().sort().join(),
          one.outerHTML.includes('correct'),
        ]),
      )
      for (const [, names, told] of html) {
        looks.add(String(names))
        expect(told).toBe(false)
      }
      expect(html.filter(([yes]) => yes)).toHaveLength(1)
    }
    expect(looks.size, 'усі варіанти мають однакові атрибути').toBe(1)
  }
  await expect(wagonsInTrain(page)).toHaveCount(0)
})
