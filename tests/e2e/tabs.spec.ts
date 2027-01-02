import { expect, test, type Page } from '@playwright/test'
import type { GameWithSet } from '../../src/authoring/model'
import type { Library } from '../../src/authoring/repository'
import {
  button,
  field,
  put,
  save,
  savedGame,
  status,
  stored,
} from './editor.helpers'

const harness = 'http://localhost:5175/tests/harness/index.html'
const epoch = 'math-studio:v1:epoch'

/** Дія просто зі сховищем: результат або назва проблеми. */
const act = (tab: Page, data: GameWithSet, hint: number) =>
  tab.evaluate(
    async ({ data: { game, set }, hint }) => {
      const path: string = '/src/data/localRepository.ts'
      const { createLocalRepository } = (await import(
        /* @vite-ignore */ path
      )) as typeof import('../../src/data/localRepository')
      const [first] = set.questions
      const result = await createLocalRepository().save(
        hint
          ? {
              game: { ...game, title: 'Велика' },
              set: {
                ...set,
                questions: [{ ...first, hint: 'x'.repeat(hint) }],
              },
            }
          : { game: { ...game, title: 'Стара' } },
      )
      return result.ok ? 'ok' : result.problem
    },
    { data, hint },
  )

test('великий запис: сусідня вкладка не стирає його за старою версією', async ({
  page,
  context,
}) => {
  test.setTimeout(60_000)
  const [writer, other] = [await context.newPage(), await context.newPage()]
  for (const tab of [page, writer, other]) await tab.goto(harness)
  const waiting = (count: number) =>
    expect
      .poll(() =>
        page.evaluate(
          async () => (await navigator.locks.query()).pending?.length,
        ),
      )
      .toBe(count)
  for (let round = 0; round < 6; round++) {
    const data = savedGame('Гра')
    await put(page, [data])
    const before = await stored(page)
    for (const tab of [writer, other])
      await expect.poll(() => stored(tab)).toEqual(before)
    // Обидві вкладки стають у чергу, тож другий запис іде одразу за першим.
    await page.evaluate(() => {
      const open = new Promise<void>((done) =>
        document.addEventListener('open-gate', () => done(), { once: true }),
      )
      return new Promise<void>((ready) => {
        void navigator.locks.request('math-studio:v1:library', () => {
          ready()
          return open
        })
      })
    })
    const big = act(writer, data, 3_000_000)
    await waiting(1)
    const stale = act(other, data, 0)
    await waiting(2)
    await page.evaluate(() => document.dispatchEvent(new Event('open-gate')))
    expect(await Promise.all([big, stale])).toEqual(['ok', 'conflict'])
    await page.evaluate(
      (keys) => keys.forEach((key) => localStorage.removeItem(key)),
      before.map(([key]) => key),
    )
  }
})

test('записів іншої вкладки не видно: пояснення, текст лишається, далі можна', async ({
  page,
  context,
}) => {
  const mine = savedGame('Моя')
  await put(page, [mine])
  const url = `/teach/games/${mine.game.id}`
  await page.goto(url)
  const other = await context.newPage()
  await other.goto(url)
  await field(other, 'Умова').fill('Сусідня правка')
  await save(other)
  await field(page, 'Умова').fill('Моя правка')
  await button(page, 'Зберегти').click()
  await expect(page.getByRole('dialog')).toContainText('в іншій вкладці')
  // Сусідня вкладка зберегла ще раз, а тут її номера не видно.
  await field(other, 'Умова').fill('Сусідня правка 2')
  await save(other)
  const mark = (tab: Page) =>
    tab.evaluate((key) => localStorage.getItem(key), epoch)
  await expect
    .poll(async () => (await mark(page)) === (await mark(other)))
    .toBe(true)
  await page.evaluate((key) => localStorage.removeItem(key), epoch)
  const before = await stored(page)
  await button(page, 'Замінити').click()
  // Дописуємо, поки вкладка чекає.
  await page.keyboard.press('Escape')
  await field(page, 'Умова').fill('Моя правка дописана')
  await expect(
    page.getByRole('alert').filter({ hasText: 'Інша вкладка ще записує' }),
  ).toBeVisible({ timeout: 10_000 })
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(field(page, 'Умова')).toHaveValue('Моя правка дописана')
  await status(page, /Чернетку записано/)
  expect(await stored(page)).toEqual(before)
  // Ту вкладку закрили — згоду питаємо знову й зберігаємо.
  await other.close()
  await button(page, 'Зберегти').click()
  await button(page, 'Замінити').click()
  await status(page, /^Збережено/)
  const now = (await stored(page)).map(([, value]) => value).join()
  expect(now).toContain('Моя правка дописана')
  expect(now).not.toContain('Сусідня правка')
})

test('номер останнього запису — не гра: його немає серед зламаних і в копії', async ({
  page,
}) => {
  await page.goto(harness)
  expect(await act(page, savedGame('Нова'), 0)).toBe('conflict')
  const library = await page.evaluate(async () => {
    const path: string = '/src/data/localRepository.ts'
    const { createLocalRepository } = (await import(
      /* @vite-ignore */ path
    )) as typeof import('../../src/data/localRepository')
    return (await createLocalRepository().load()) as Library
  })
  expect(
    await page.evaluate((key) => localStorage.getItem(key), epoch),
  ).toMatch(/^\d{12}:/)
  expect(library).toEqual({ games: [], sets: [], broken: [] })
})
