import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { check, harness, question, sizes } from './helpers'
import {
  button,
  field,
  product,
  put,
  save,
  savedGame,
  status,
  step,
  stored,
  tasks,
} from './editor.helpers'

const menu = async (page: Page, title: string, item: string) => {
  await button(page, `Ще дії: ${title}`).click()
  // Однойменна кнопка є й у закритому вікні, тож шукаємо лише видиме.
  await page
    .getByRole('button', { name: item, exact: true })
    .or(page.getByRole('link', { name: item, exact: true }))
    .click()
}
const card = (page: Page, name: string) =>
  page.getByRole('article', { name, exact: true })

test('дублікат незалежний, видалення питає згоди й не губить фокуса', async ({
  page,
}) => {
  const data = savedGame('Гра')
  await put(page, [data])
  await page.goto('/teach/games')
  await menu(page, 'Гра', 'Дублювати')
  await status(page, 'Створено гру «Гра (копія)»')
  await page.getByRole('link', { name: /^Змінити\s*: Гра \(копія\)$/ }).click()
  await expect(page.getByText('Ці завдання спільні')).toHaveCount(0)
  await field(page, 'Умова').fill('Лише в копії')
  await save(page)
  await page.goto(`/teach/games/${data.game.id}`)
  await expect(field(page, 'Умова')).toHaveValue('6 × 9 = ?')

  await page.goto('/teach/games')
  await menu(page, 'Гра (копія)', 'Видалити')
  await expect(page.getByRole('dialog')).toContainText('«Гра (копія)»')
  await button(page, 'Скасувати').click()
  await expect(button(page, 'Ще дії: Гра (копія)')).toBeFocused()
  await expect(page.getByRole('article')).toHaveCount(2)
  await menu(page, 'Гра (копія)', 'Видалити')
  await page.getByRole('checkbox').check()
  await button(page, 'Видалити').click()
  await status(page, 'Гру «Гра (копія)» видалено.')
  await expect(page.getByRole('status').first()).toBeFocused()
  await expect(page.getByRole('article')).toHaveCount(1)
  expect(await stored(page)).toHaveLength(2)

  // Без галочки завдання лишаються в наборах.
  await menu(page, 'Гра', 'Видалити')
  await expect(page.getByRole('checkbox')).not.toBeChecked()
  await button(page, 'Видалити').click()
  // Саме ця назва: напис про попереднє видалення ще на екрані.
  await status(page, 'Гру «Гра» видалено.')
  expect(await stored(page)).toHaveLength(1)
})

test('спільний набір: попередження, вплив на іншу гру, окрема копія', async ({
  page,
}) => {
  const data = savedGame('Перша')
  await put(page, [data])
  await page.goto('/teach/games')
  await menu(page, 'Перша', 'Ще одна гра з цими завданнями')
  await expect(page.getByRole('radio', { name: /Перша/ })).toBeChecked()
  await page.locator('label', { hasText: 'Паровозик' }).click()
  await button(page, 'Далі: завдання').click()
  await expect(page.getByText('Ці завдання спільні')).toBeVisible()
  await expect(page.getByText('«Перша»')).toBeVisible()
  await field(page, 'Назва гри').fill('Друга')
  await save(page)
  expect(await stored(page)).toHaveLength(3)

  await field(page, 'Умова').fill('Спільна зміна')
  await save(page)
  await page.goto(`/teach/games/${data.game.id}`)
  await expect(field(page, 'Умова')).toHaveValue('Спільна зміна')
  await button(page, 'Зробити окрему копію').click()
  await expect(page.getByText('Ці завдання спільні')).toHaveCount(0)
  await field(page, 'Умова').fill('Лише в першій')
  await save(page)
  expect(await stored(page)).toHaveLength(4)
  await page.goto('/teach/games')
  await page.getByRole('link', { name: /^Змінити\s*: Друга$/ }).click()
  await expect(field(page, 'Умова')).toHaveValue('Спільна зміна')
})

test('гра з готового набору запускається без жодної зміни', async ({
  page,
}) => {
  const data = savedGame('Перша')
  await put(page, [data])
  await page.goto(`/teach/games/new?set=${data.set.id}`)
  await page.locator('label', { hasText: 'Паровозик' }).click()
  await button(page, 'Далі: завдання').click()
  await step(page, 'Правила')
  await button(page, 'Зберегти й запустити').click()
  await expect(button(page, 'Почати гру')).toBeVisible()
  expect(await stored(page)).toHaveLength(3)
})

test('набір окремо від гри: створити, змінити, зайнятий не видалити', async ({
  page,
}) => {
  await page.goto('/teach/sets')
  await button(page, 'Створити набір').click()
  await expect(field(page, 'Назва набору')).toBeFocused()
  await field(page, 'Назва набору').fill('Мій набір')
  await field(page, 'Умова').fill('6 × 9 = ?')
  await field(page, 'Правильна').fill('54')
  await page.getByLabel(/^Неправильна 1/).fill('63')
  await button(page, 'Створити гру').click()
  await expect(page.getByRole('radio', { name: /Мій набір/ })).toBeChecked()
  await button(page, 'Далі: завдання').click()
  await expect(field(page, 'Умова')).toHaveValue('6 × 9 = ?')
  await save(page)

  await page.goto('/teach/sets')
  await menu(page, 'Мій набір', 'Видалити')
  await expect(page.getByRole('dialog')).toContainText('є в іграх: «Мій набір»')
  await expect(button(page, 'Видалити')).toHaveCount(0)
  await button(page, 'Зрозуміло').click()

  await page.getByRole('link', { name: /^Змінити\s*: Мій набір$/ }).click()
  await expect(page.getByText('Ці завдання спільні')).toBeVisible()
  await field(page, 'Умова').fill('Змінено в наборі')
  await save(page)
  await page.goto('/teach/sets')
  await menu(page, 'Мій набір', 'Дублювати')
  await status(page, 'Створено набір «Мій набір (копія)».')
  await menu(page, 'Мій набір (копія)', 'Видалити')
  await button(page, 'Видалити').click()
  await status(page, 'видалено')
  await page.goto('/teach/games')
  await page.getByRole('link', { name: /^Змінити\s*: Мій набір$/ }).click()
  await expect(field(page, 'Умова')).toHaveValue('Змінено в наборі')
})

test('зламаний запис видно окремо, решта ігор працює', async ({ page }) => {
  await put(page, [savedGame('Ціла')])
  await page.evaluate(() =>
    localStorage.setItem('math-studio:v1:game:zlamana', '{"id":'),
  )
  await page.goto('/teach/games')
  await expect(page.getByText('Пошкоджених записів: 1')).toBeVisible()
  await expect(
    card(page, 'Ціла').getByRole('link', { name: /Запустити/ }),
  ).toBeVisible()
  await button(page, 'Видалити пошкоджені').click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Видалити' })
    .click()
  await status(page, 'Пошкоджені записи видалено.')
  expect(await stored(page)).toHaveLength(2)
})

const upload = (page: Page, text: string) =>
  page.getByLabel('Відновити з файлу').setInputFiles({
    name: 'copy.json',
    mimeType: 'application/json',
    buffer: Buffer.from(text),
  })

test('копія у файл відновлюється в чистому браузері', async ({
  page,
  browser,
}) => {
  const data = savedGame(
    'Дроби',
    [
      {
        text: '{1/2} + √(4) = ?',
        correct: '{5/2}',
        wrong: ['2', '', ''],
        hint: 'x^2',
        explanation: 'a_1',
      },
    ],
    'train',
  )
  data.game.settings.lives = 7
  data.game.templateSettings = { train: { schedule: true } }
  await put(page, [data])
  await page.goto('/teach/games')
  const loading = page.waitForEvent('download')
  await button(page, 'Завантажити копію').click()
  const file = await loading
  expect(file.suggestedFilename()).toMatch(
    /^math-studio-\d{4}-\d\d-\d\d\.json$/,
  )
  const text = readFileSync(await file.path(), 'utf8')

  const context = await browser.newContext({ baseURL: 'http://localhost:4174' })
  const clean = await context.newPage()
  // Гра з іншого браузера: зрозуміло, чому її немає.
  await clean.goto(`/play/${data.game.id}`)
  await expect(question(clean)).toHaveText('Гру не знайдено')
  await expect(clean.getByText(/в тому браузері, де її зробили/)).toBeVisible()
  await clean.goto(`/teach/games/${data.game.id}`)
  await expect(question(clean)).toHaveText('Гру не знайдено')
  await clean.goto('/teach/games')
  await expect(button(clean, 'Завантажити копію')).toHaveCount(0)
  await upload(clean, text)
  await expect(clean.getByRole('dialog')).toContainText('Ігри: нових 1')
  expect(await stored(clean)).toEqual([])
  await button(clean, 'Відновити').click()
  await status(clean, 'Відновлено: ігор 1, наборів 1.')
  await clean.getByRole('link', { name: /^Запустити\s*: Дроби$/ }).click()
  await expect(clean.getByText('Життів: 7')).toBeVisible()
  await expect(clean.getByText(/^Вчасно/)).toBeVisible()
  await button(clean, 'Почати гру').click()
  await expect(question(clean).locator('.katex')).not.toHaveCount(0)

  await clean.goto('/teach/games')
  await upload(clean, text)
  await expect(clean.getByRole('dialog')).toContainText('Записувати нічого')
  await context.close()
})

test('відновлення не замінює мого без згоди, а поганий файл нічого не змінює', async ({
  page,
}) => {
  const mine = savedGame('Моя версія')
  await put(page, [mine, savedGame('Інша гра')])
  const before = await stored(page)
  await page.goto('/teach/games')
  const file = (part: object = {}) =>
    JSON.stringify({
      format: 'math-studio-backup',
      version: 1,
      sets: [mine.set],
      games: [{ ...mine.game, title: 'Версія з файлу' }],
      ...part,
    })
  for (const [text, message] of [
    ['сміття', 'пошкоджено'],
    ['{}', 'не копія Math Studio'],
    [file({ version: 9 }), 'новішою версією'],
    [file({ games: 5 }), 'бракує частини'],
    [' '.repeat(10 * 1024 * 1024 + 1), 'завеликий'],
  ]) {
    await upload(page, text)
    await expect(page.getByRole('alert')).toContainText(message)
  }
  expect(await stored(page)).toEqual(before)

  await upload(page, file())
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('інших 1')
  await button(page, 'Скасувати').click()
  expect(await stored(page)).toEqual(before)

  await upload(page, file())
  await dialog.getByText('Замінити моїми з файлу').click()
  await button(page, 'Відновити').click()
  await expect(dialog).toContainText('Повернути їх не вийде')
  await expect(dialog).toContainText('«Версія з файлу»')
  expect(await stored(page)).toEqual(before)
  await button(page, 'Скасувати').click()

  await upload(page, file())
  await button(page, 'Відновити').click()
  await status(page, 'Відновлено')
  await expect(page.getByRole('article')).toHaveCount(3)
  await expect(card(page, 'Моя версія')).toBeVisible()

  await upload(page, file())
  await dialog.getByText('Замінити моїми з файлу').click()
  await button(page, 'Відновити').click()
  await button(page, 'Замінити').click()
  await status(page, 'Відновлено')
  await expect(card(page, 'Моя версія')).toHaveCount(0)
  await expect(card(page, 'Версія з файлу')).toBeVisible()
  await expect(card(page, 'Інша гра')).toBeVisible()
})

test('місце скінчилося посеред відновлення — усе як було', async ({ page }) => {
  await put(page, [savedGame('Моя')])
  await page.goto('/teach/games')
  const before = await stored(page)
  await page.evaluate(() => {
    const setItem = Storage.prototype.setItem
    let left = 2
    Storage.prototype.setItem = function (key, value) {
      if (left-- === 0) throw new DOMException('full', 'QuotaExceededError')
      setItem.call(this, key, value)
    }
  })
  const items = [savedGame('А'), savedGame('Б'), savedGame('В')]
  await upload(
    page,
    JSON.stringify({
      format: 'math-studio-backup',
      version: 1,
      sets: items.map(({ set }) => set),
      games: items.map(({ game }) => game),
    }),
  )
  await button(page, 'Відновити').click()
  await expect(page.getByRole('alert')).toContainText('Нічого не змінено')
  expect(await stored(page)).toEqual(before)
})

test('напис про цей браузер є у списку й біля запуску', async ({ page }) => {
  const data = savedGame('Гра')
  await put(page, [data])
  const notice = page.getByText('Ігри доступні лише в цьому браузері.')
  await page.goto('/teach/games')
  await expect(notice).toBeVisible()
  await page.goto(`/teach/games/${data.game.id}`)
  await step(page, 'Правила')
  await expect(notice).toBeVisible()
  await expect(button(page, 'Запустити')).toBeVisible()
})

for (const [place, prepare] of [
  ['/', ''],
  ['/teach/games', ''],
  ['/teach/games/new', ''],
  ['/teach/sets', ''],
  ['набір', ''],
  ['гра', ''],
  ['гра', 'Шаблон'],
  ['гра', 'Правила'],
])
  test(`кожна кнопка щось робить: ${place} ${prepare}`, async ({ page }) => {
    // Сторінку відкриваємо заново для кожної кнопки.
    test.setTimeout(90_000)
    const data = savedGame('Гра')
    const view = () =>
      page.evaluate(() =>
        JSON.stringify([
          location.href,
          document.body.innerHTML,
          [...document.querySelectorAll('dialog')].map((one) => one.open),
          [...document.querySelectorAll('input, textarea')].map((one) => [
            (one as HTMLInputElement).value,
            (one as HTMLInputElement).checked,
          ]),
          [...document.querySelectorAll('*')].indexOf(document.activeElement!),
          Object.entries(localStorage),
        ]),
      )
    const url =
      {
        набір: `/teach/sets/${data.set.id}`,
        гра: `/teach/games/${data.game.id}`,
      }[place] ?? place
    {
      const open = async () => {
        await page.goto('/kimnaty')
        await page.evaluate(() => localStorage.clear())
        await put(page, [data])
        await page.goto(url)
        await page.getByRole('heading', { level: 1 }).waitFor()
        if (url !== '/' && url !== '/teach/games/new')
          await expect(page.getByText('Гра').first()).toBeVisible()
        if (prepare) await step(page, prepare)
        await page.waitForLoadState('networkidle')
      }
      await open()
      const buttons = () =>
        page.locator(
          'button:visible:not([aria-disabled="true"]):not([aria-current])',
        )
      const total = await buttons().count()
      expect(total).toBeGreaterThan(0)
      for (let i = 0; i < total; i++) {
        if (i) await open()
        const target = buttons().nth(i)
        const name = await target.evaluate(
          (one) => one.ariaLabel ?? one.textContent,
        )
        const before = await view()
        let downloaded = false
        page.once('download', () => (downloaded = true))
        await target.click()
        await expect
          .poll(async () => downloaded || (await view()) !== before, {
            message: `${url}: ${name}`,
          })
          .toBe(true)
      }
    }
  })

for (const theme of ['light', 'dark'] as const)
  for (const [width, height] of [...sizes, [667, 375], [568, 320]])
    test(`конструктор ${width}×${height} ${theme}`, async ({ page }) => {
      test.setTimeout(60_000)
      await page.setViewportSize({ width, height })
      await page.emulateMedia({ colorScheme: theme })
      const long = 'Дуже довга назва гри для сьомого класу з усіма дробами'
      const data = savedGame(long, [
        {
          text: '{1/2} + √(16) + (x_1 + x_2)^2 : {5/7} = ?',
          correct: '{3/4}',
          wrong: ['{2/6}', '√(5)', 'x^2'],
          hint: 'Зведіть {1/2} до спільного знаменника',
          explanation: 'Бо {2/4} + {1/4} = {3/4}',
        },
        product(6, 9),
        { text: 'Без відповіді' },
        ...Array.from({ length: 9 }, (_, i) => product(i + 2, 7)),
      ])
      const good = savedGame('Готова', tasks, 'train')
      await put(page, [data, good])
      const look = (name: string) =>
        check(page, `editor-${name}-${width}x${height}-${theme}`)

      await page.goto('/')
      await look('home')
      await page.goto('/teach/games')
      await expect(page.getByText('Не завершено')).toBeVisible()
      await look('games')
      await button(page, 'Ще дії: Готова').click()
      await look('menu')
      await button(page, 'Видалити').click()
      await look('delete')
      await page.goto('/teach/sets')
      await expect(card(page, 'Готова')).toBeVisible()
      await look('sets')
      await page.goto(`/teach/games/new?set=${data.set.id}`)
      await expect(page.getByRole('radio', { name: /Готова/ })).toBeVisible()
      await look('new')
      await page.goto(`/teach/games/${data.game.id}`)
      await expect(page.locator('main .katex').first()).toBeVisible()
      for (const title of ['Підказка', 'Пояснення'])
        await page.locator('summary', { hasText: title }).click()
      await look('question')
      await button(page, 'Переглянути').click()
      await expect(page.getByRole('alert')).toContainText('Завдання 3')
      await look('errors')
      await step(page, 'Шаблон')
      await look('template')
      await step(page, 'Правила')
      await look('rules')
      await page.goto(`/teach/sets/${good.set.id}`)
      await field(page, 'Назва набору').waitFor()
      await look('set')
      await page.goto(`/teach/games/${good.game.id}`)
      await button(page, 'Переглянути').click()
      await button(page, 'Почати гру').waitFor()
      await look('preview')
    })

for (const template of ['balloons', 'train', 'maze'])
  for (const [width, height] of [
    [360, 640],
    [568, 320],
  ])
    test(`найдовші формули в грі ${template} ${width}×${height}`, async ({
      page,
    }) => {
      test.setTimeout(60_000)
      await page.setViewportSize({ width, height })
      await page.goto(harness(`template=${template}&long&still&lives=9`))
      await button(page, 'Почати гру').click()
      const answers = page.locator(
        { train: '[data-track]', maze: '[data-door]' }[template] ??
          'main ul button',
      )
      for (;;) {
        await expect(answers.first()).toBeVisible()
        await page.evaluate(() => document.fonts.ready)
        // Відповідь ціла: ні прокрутки всередині, ні обрізаних країв.
        await expect
          .poll(() =>
            page.locator('[data-fit]').evaluateAll((all) =>
              all
                .filter((one) => {
                  const text = one.firstElementChild as HTMLElement
                  return (
                    one.scrollWidth > one.clientWidth + 1 ||
                    text.offsetHeight > one.clientHeight + 1
                  )
                })
                .map((one) => one.textContent),
            ),
          )
          .toEqual([])
        const wide = () =>
          page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
        expect(await wide()).toBeLessThanOrEqual(0)
        const hint = button(page, 'Підказка')
        if (await hint.count()) await hint.click()
        expect(await wide()).toBeLessThanOrEqual(0)
        await page.keyboard.press('1')
        if (template !== 'balloons') await page.keyboard.press('Enter')
        await expect(
          page.getByText(/^(Правильно!|Неправильно)$/).first(),
        ).toBeVisible()
        expect(await wide()).toBeLessThanOrEqual(0)
        const go = page.getByRole('button', { name: /^(Далі|До підсумку)$/ })
        await go.click({ timeout: 1500 }).catch(() => undefined)
        await page.waitForTimeout(1200)
        // Далі або підсумок, або сцена відправлення: завдань більше немає.
        if (!(await answers.count())) break
      }
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - innerWidth,
        ),
      ).toBeLessThanOrEqual(0)
    })
