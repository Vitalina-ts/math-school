import { expect, test, type Page } from '@playwright/test'
import {
  button,
  drafts,
  field,
  put,
  save,
  savedGame,
  status,
  stored,
  tasks,
} from './editor.helpers'
import { question } from './helpers'

/** Дефекти, знайдені незалежним рев'ю конструктора. */

const upload = (page: Page, sets: unknown[], games: unknown[]) =>
  page.getByLabel('Відновити з файлу').setInputFiles({
    name: 'copy.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({ format: 'math-studio-backup', version: 1, sets, games }),
    ),
  })
const accept = (page: Page) =>
  page.on('dialog', (dialog) => void dialog.accept())

test('набір видалили, поки вікно відкрите: гра без завдань не зʼявляється', async ({
  page,
  context,
}) => {
  const mine = savedGame('Є тут')
  const added = { ...savedGame('З файлу').game, setId: mine.set.id }
  await put(page, [mine])
  await page.goto('/teach/games')
  await upload(page, [], [added])
  await expect(page.getByRole('dialog')).toContainText('нових 1')
  const other = await context.newPage()
  await other.goto('/kimnaty')
  await other.evaluate(
    (keys) => keys.forEach((key) => localStorage.removeItem(key)),
    [
      `math-studio:v1:game:${mine.game.id}`,
      `math-studio:v1:set:${mine.set.id}`,
    ],
  )
  await expect(page.getByRole('article', { includeHidden: true })).toHaveCount(
    0,
  )
  await button(page, 'Відновити').click()
  await expect(page.getByRole('alert')).toContainText('Нічого не змінено')
  expect(await stored(page)).toEqual([])
})

test('власна гра з номером прикладу відкриває саме себе', async ({ page }) => {
  const own = savedGame('Моя, не приклад')
  own.game.id = 'demo'
  const old = savedGame('Старе посилання')
  await put(page, [own, old])
  await page.goto(`/play/${old.game.id}`)
  await expect(question(page)).toHaveText('Старе посилання')
  await page.goto('/teach/games')
  await page.getByRole('link', { name: /^Запустити\s*: Моя/ }).click()
  await expect(question(page)).toHaveText('Моя, не приклад')
  await page.goto('/teach/games/demo')
  await page
    .getByRole('navigation', { name: 'Кроки' })
    .getByRole('button', { name: 'Правила' })
    .click()
  await button(page, 'Запустити').click()
  await expect(question(page)).toHaveText('Моя, не приклад')
  // А приклад із головної лишається прикладом.
  await page.goto('/')
  await page
    .getByRole('link', { name: /^Таблиця множення/ })
    .first()
    .click()
  await expect(question(page)).toHaveText('Таблиця множення')
})

test('дві вкладки не затирають чернеток одна одної', async ({
  page,
  context,
}) => {
  const data = savedGame('Гра')
  await put(page, [data])
  const other = await context.newPage()
  const url = `/teach/games/${data.game.id}`
  await page.goto(url)
  await other.goto(url)
  await field(page, 'Умова').fill('Перша вкладка')
  await status(page, /Чернетку записано/)
  await field(other, 'Умова').fill('Друга вкладка')
  await status(other, /Чернетку записано/)
  expect(await drafts(page)).toHaveLength(2)

  // Третя відкидає чужу чернетку, але жива вкладка записує її знову.
  const third = await context.newPage()
  await third.goto(url)
  await button(third, 'Відкинути').click()
  await expect(third.getByRole('dialog')).toBeVisible()
  await expect.poll(() => drafts(page)).toHaveLength(2)
  await third.close()

  accept(page)
  accept(other)
  await page.close({ runBeforeUnload: false })
  await other.close({ runBeforeUnload: false })
  const back = await context.newPage()
  accept(back)
  await back.goto(url)
  const found: string[] = []
  await button(back, 'Відновити').click()
  found.push(await field(back, 'Умова').inputValue())
  await save(back)
  // Друга чернетка не зникла разом із першою.
  expect(await drafts(back)).toHaveLength(1)
  await back.reload()
  await button(back, 'Відновити').click()
  found.push(await field(back, 'Умова').inputValue())
  expect(found.sort()).toEqual(['Друга вкладка', 'Перша вкладка'])
  // Вона давніша за збережену гру, тож мовчки поверх неї не лягає.
  await button(back, 'Зберегти').click()
  await expect(back.getByRole('dialog')).toContainText('в іншій вкладці')
  await button(back, 'Замінити').click()
  await status(back, /^Збережено/)
  expect(await drafts(back)).toEqual([])
})

test('пропущені записи копії названо разом із причиною ще до згоди', async ({
  page,
}) => {
  const good = savedGame('Ціла')
  const lives = savedGame('Забагато життів')
  lives.game.settings.lives = 99
  const orphan = savedGame('Без набору')
  const long = savedGame('Довга умова', [tasks[0], { text: 'я'.repeat(201) }])
  await page.goto('/teach/games')
  await upload(
    page,
    [good.set, lives.set, long.set, good.set],
    [good.game, lives.game, orphan.game, long.game],
  )
  const dialog = page.getByRole('dialog')
  for (const [name, reason] of [
    ['Гра «Забагато життів»', 'правила'],
    ['Гра «Без набору»', 'завдань немає'],
    ['Гра «Довга умова»', 'набір теж пропущено'],
    ['Набір «Довга умова»', 'завдання 2'],
    ['Набір «Ціла»', 'повторює номер'],
  ])
    await expect(
      dialog.getByRole('listitem').filter({ hasText: name }),
    ).toContainText(reason)
  expect(await stored(page)).toEqual([])
  await button(page, 'Відновити').click()
  await status(page, 'Відновлено: ігор 1, наборів 2.')
})

test('вікно, відкрите одразу після закритого, не зникає саме', async ({
  page,
}) => {
  const data = savedGame('Гра')
  await put(page, [data])
  await page.goto('/teach/games')
  await page.getByRole('link', { name: /^Змінити/ }).click()
  await field(page, 'Умова').fill('Нове')
  await page.getByRole('link', { name: 'Мої ігри' }).first().click()
  for (let i = 0; i < 6; i++) {
    // «Залишитися» й одразу «Назад» браузера: швидше за людину.
    await button(page, 'Залишитися').evaluate((one: HTMLButtonElement) => {
      one.click()
      history.back()
    })
    await page.waitForTimeout(150)
    await expect(button(page, 'Залишитися')).toBeVisible()
  }
})

test('підтверджений імпорт зберігає новішу правку з іншої вкладки', async ({
  page,
  context,
}) => {
  const mine = savedGame('Початкова')
  await put(page, [mine])
  await page.goto('/teach/games')
  await upload(page, [], [{ ...mine.game, title: 'З файлу' }])
  await page.getByRole('radio', { name: /Замінити моїми/ }).check()
  await button(page, 'Відновити').click()
  await expect(page.getByRole('dialog')).toContainText('Початкова')
  const other = await context.newPage()
  await other.goto('/teach/games')
  await put(other, [
    {
      ...mine,
      game: { ...mine.game, title: 'Новіша', revision: mine.game.revision + 1 },
    },
  ])
  await expect(page.getByText('Новіша', { exact: true })).toBeAttached()
  await button(page, 'Замінити').click()
  await expect(page.getByRole('alert')).toContainText('Нічого не змінено')
  expect(JSON.stringify(await stored(page))).toContain('Новіша')
})
