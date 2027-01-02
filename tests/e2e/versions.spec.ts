import { expect, test, type Page } from '@playwright/test'
import {
  button,
  field,
  put,
  savedGame,
  status,
  stored,
  uploadCopy,
} from './editor.helpers'

/** Стара вкладка не чіпає того, чого людина не бачила. */

const dialog = (page: Page) => page.getByRole('dialog')
const text = async (page: Page) => JSON.stringify(await stored(page))
type Data = ReturnType<typeof savedGame>

/** У другій вкладці: видалити гру із завданнями й відновити інші з файлу. */
async function restoreElsewhere(other: Page, { game, set }: Data) {
  await other.goto('/teach/games')
  await button(other, `Ще дії: ${game.title}`).click()
  await button(other, 'Видалити').click()
  await dialog(other).getByRole('checkbox').check()
  await dialog(other).getByRole('button', { name: 'Видалити' }).click()
  await status(other, 'видалено.')
  const questions = [{ ...set.questions[0], text: 'З файлу' }]
  await uploadCopy(
    other,
    [{ ...set, title: 'Відновлений набір', questions }],
    [{ ...game, title: 'Відновлена гра' }],
  )
  await button(other, 'Відновити').click()
  await status(other, 'Відновлено: ігор 1, наборів 1.')
}

for (const kind of ['games', 'sets'] as const)
  test(`відновлене не перезаписує редактор, відкритий раніше: ${kind}`, async ({
    page,
    context,
  }) => {
    const mine = savedGame('Моя')
    await put(page, [mine])
    const id = kind === 'games' ? mine.game.id : mine.set.id
    await page.goto(`/teach/${kind}/${id}`)
    await expect(field(page, 'Умова')).toBeVisible()
    await restoreElsewhere(await context.newPage(), mine)
    const before = await stored(page)
    await field(page, 'Умова').fill('Стара вкладка')
    await button(page, 'Зберегти').click()
    await expect(dialog(page)).toContainText('Змінено в іншій вкладці')
    expect(await stored(page)).toEqual(before)
    // Усвідомлена заміна далі працює.
    await button(page, 'Замінити').click()
    await status(page, /^Збережено/)
    expect(await text(page)).toContain('Стара вкладка')
    expect(await text(page)).not.toContain('З файлу')
  })

test('вікна видалення й заміни, відкриті до відновлення, питають знову', async ({
  page,
  context,
}) => {
  const mine = savedGame('Моя')
  await put(page, [mine])
  await page.goto('/teach/games')
  await button(page, 'Ще дії: Моя').click()
  await button(page, 'Видалити').click()
  const other = await context.newPage()
  await restoreElsewhere(other, mine)
  const before = await stored(page)
  const confirm = dialog(page).getByRole('button', { name: 'Видалити' })
  await confirm.click()
  await expect(dialog(page)).toContainText('змінили в іншій вкладці')
  await expect(dialog(page)).toContainText('«Відновлена гра»')
  expect(await stored(page)).toEqual(before)
  await button(page, 'Скасувати').click()

  const file = { ...mine.game, title: 'Третя' }
  await uploadCopy(page, [], [file])
  await page.getByRole('radio', { name: /Замінити моїми/ }).check()
  await button(page, 'Відновити').click()
  await expect(dialog(page)).toContainText('«Відновлена гра»')
  await restoreElsewhere(other, {
    ...mine,
    game: { ...mine.game, title: 'Відновлена гра' },
  })
  const again = await stored(page)
  await button(page, 'Замінити').click()
  await expect(page.getByRole('alert')).toContainText('Нічого не змінено')
  expect(await stored(page)).toEqual(again)
})

for (const kind of ['games', 'sets'] as const)
  test(`«Замінити» стосується лише тієї версії, про яку питали: ${kind}`, async ({
    page,
    context,
  }) => {
    const mine = savedGame('Моя')
    await put(page, [mine])
    const path =
      kind === 'games'
        ? `/teach/games/${mine.game.id}`
        : `/teach/sets/${mine.set.id}`
    const other = await context.newPage()
    await other.goto(path)
    await page.goto(path)
    const saveElsewhere = async (value: string) => {
      await field(other, 'Умова').fill(value)
      await button(other, 'Зберегти').click()
      await expect.poll(() => text(other)).toContain(value)
      await status(other, /^Збережено/)
    }
    await saveElsewhere('Друга версія')
    await field(page, 'Умова').fill('Моя правка')
    await button(page, 'Зберегти').click()
    await expect(dialog(page)).toContainText('Змінено в іншій вкладці')

    await saveElsewhere('Третя версія')
    await button(page, 'Замінити').click()
    await expect(dialog(page)).toContainText('змінили ще раз')
    expect(await text(page)).toContain('Третя версія')
    expect(await text(page)).not.toContain('Моя правка')

    await button(page, 'Замінити').click()
    await status(page, /^Збережено/)
    await expect(dialog(page)).toBeHidden()
    expect(await text(page)).toContain('Моя правка')
    await expect(field(page, 'Умова')).toHaveValue('Моя правка')
  })

test('«Замінити» повертає видалене, але не чіпає відновленого потім', async ({
  page,
  context,
}) => {
  const mine = savedGame('Моя')
  await put(page, [mine])
  await page.goto(`/teach/games/${mine.game.id}`)
  await field(page, 'Умова').fill('Моя правка')
  const other = await context.newPage()
  await other.goto('/teach/games')
  await other.evaluate(() => localStorage.clear())
  await button(page, 'Зберегти').click()
  await expect(dialog(page)).toContainText('Змінено в іншій вкладці')
  await uploadCopy(other, [{ ...mine.set, title: 'З файлу' }], [mine.game])
  await button(other, 'Відновити').click()
  await status(other, 'Відновлено')
  await button(page, 'Замінити').click()
  await expect(dialog(page)).toContainText('змінили ще раз')
  expect(await text(page)).not.toContain('Моя правка')
  await other.evaluate(() => localStorage.clear())
  await button(page, 'Замінити').click()
  await expect(dialog(page)).toContainText('змінили ще раз')
  await button(page, 'Замінити').click()
  await status(page, /^Збережено/)
  expect(await text(page)).toContain('Моя правка')
})

for (const [what, hint, title] of [
  ['набір', 500, 4],
  // Набір уже записано, тож його треба повернути.
  ['гра', 50, 4000],
] as const)
  test(`справжня нестача місця, не вміщається ${what}: усе лишається, як було`, async ({
    page,
    context,
  }) => {
    test.setTimeout(60_000)
    const url = 'http://localhost:5175/tests/harness/index.html'
    await page.goto(url)
    const other = await context.newPage()
    await other.goto(url)
    // Лишаємо 5000 знаків: набір чи гра не вміститься.
    await page.evaluate(() => {
      let size = 5_242_880
      for (;;)
        try {
          localStorage.setItem('чуже', 'x'.repeat(size))
          break
        } catch {
          size -= 1000
        }
      localStorage.setItem('чуже', 'x'.repeat(size - 5000))
    })
    const act = (tab: Page, data: Data, start: number, write: boolean) =>
      tab.evaluate(
        async ({ data: { game, set }, start, write, hint, title }) => {
          const path: string = '/src/data/localRepository.ts'
          const { createLocalRepository } = (await import(
            /* @vite-ignore */ path
          )) as typeof import('../../src/data/localRepository')
          const repository = createLocalRepository()
          const questions = Array.from({ length: 50 }, (_, i) => ({
            ...set.questions[0],
            id: `q${i}`,
            hint: 'x'.repeat(hint),
          }))
          await new Promise((go) => setTimeout(go, start - Date.now()))
          const problems: string[] = []
          for (let i = 0; i < 10; i++) {
            const result = await (write
              ? repository.save({
                  game: { ...game, title: 'x'.repeat(title) },
                  set: { ...set, questions },
                })
              : repository.removeSet(set))
            problems.push(result.ok ? 'ok' : result.problem)
          }
          return [...new Set(problems)]
        },
        { data, start, write, hint, title },
      )
    for (let round = 0; round < 8; round++) {
      const data = savedGame('Гра')
      await put(page, [data])
      const before = await stored(page)
      await expect.poll(() => stored(other)).toEqual(before)
      const start = Date.now() + 300
      const [writer, neighbour] = await Promise.all([
        act(page, data, start, true),
        act(other, data, start, false),
      ])
      expect(writer).toEqual(['full'])
      expect(neighbour).toEqual(['used'])
      await expect.poll(() => stored(other)).toEqual(before)
      await page.evaluate(
        (keys) => keys.forEach((key) => localStorage.removeItem(key)),
        before.map(([key]) => key),
      )
    }
  })
