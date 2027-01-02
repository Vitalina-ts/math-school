import { expect, type Page } from '@playwright/test'
import {
  newGame,
  newQuestion,
  newSet,
  type GameWithSet,
  type SetQuestion,
} from '../../src/authoring/model'
import type { Pointer } from './helpers'

export type Task = Partial<SetQuestion>
export const product = (a: number, b: number): Task => ({
  text: `${a} × ${b} = ?`,
  correct: String(a * b),
  wrong: [String(a * b + 1), String(a * b + 10), ''],
})
export const tasks = [product(6, 9), product(7, 8), product(4, 7)]

/** Готова збережена гра, щоб не вводити її в кожному тесті. */
export function savedGame(
  title: string,
  questions: Task[] = tasks,
  template = 'balloons',
): GameWithSet {
  const at = new Date().toISOString()
  const saved = { title, revision: 1, createdAt: at, updatedAt: at }
  const set = {
    ...newSet(),
    ...saved,
    questions: questions.map((task) => ({ ...newQuestion(), ...task })),
  }
  return { set, game: { ...newGame(template, set.id), ...saved } }
}

const key = (kind: string, id: string) => `math-studio:v1:${kind}:${id}`

export async function put(page: Page, items: GameWithSet[]) {
  if (!page.url().startsWith('http')) await page.goto('/kimnaty')
  await page.evaluate(
    (records) => records.forEach(([k, v]) => localStorage.setItem(k, v)),
    items.flatMap(({ game, set }) => [
      [key('set', set.id), JSON.stringify(set)],
      [key('game', game.id), JSON.stringify(game)],
    ]),
  )
}

/** Усе збережене без чернеток. */
export const stored = (page: Page) =>
  page.evaluate(() =>
    Object.entries(localStorage)
      .filter(([k]) => /^math-studio:v1:(set|game):/.test(k))
      .sort()
      .map(([k, v]) => [k, v as string]),
  )
export const drafts = (page: Page) =>
  page.evaluate(() =>
    Object.keys(localStorage).filter((k) => k.includes(':draft:')),
  )

export const field = (page: Page, name: string | RegExp) =>
  page.getByLabel(name, { exact: true })
export const wrong = (page: Page, n: number) =>
  page.getByLabel(new RegExp(`^Неправильна ${n}`))
export const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: true })
export const status = (page: Page, text: string | RegExp) =>
  expect(page.getByRole('status').filter({ hasText: text })).toBeVisible()

export async function fillTask(page: Page, task: Task) {
  await field(page, 'Умова').fill(task.text ?? '')
  await field(page, 'Правильна').fill(task.correct ?? '')
  for (const [i, value] of (task.wrong ?? []).entries())
    await wrong(page, i + 1).fill(value)
  for (const [title, label, value] of [
    ['Підказка', 'Учень відкриє її сам', task.hint],
    ['Пояснення', 'Учень побачить після помилки', task.explanation],
  ] as const) {
    if (!value) continue
    if (!(await field(page, label).isVisible()))
      await page.locator('summary', { hasText: title }).click()
    await field(page, label).fill(value)
  }
}

export const presser =
  (page: Page, pointer: Pointer) =>
  async (
    name: string | RegExp,
    role: 'link' | 'button' | 'radio' = 'button',
  ) => {
    const target = page.getByRole(role, { name }).first()
    if (pointer === 'keyboard') {
      await target.press(role === 'radio' ? 'Space' : 'Enter')
    } else if (role === 'radio') {
      const label = page.locator('label', { has: target })
      await (pointer === 'mouse' ? label.click() : label.tap())
    } else await (pointer === 'mouse' ? target.click() : target.tap())
  }

export const step = (page: Page, name: string) =>
  page
    .getByRole('navigation', { name: 'Кроки' })
    .getByRole('button', { name })
    .click()

/** Нова гра, готова до введення. */
export async function create(page: Page, title = 'Моя гра') {
  await page.goto('/teach/games/new')
  await button(page, 'Далі: завдання').click()
  await field(page, 'Назва гри').fill(title)
}
export async function save(page: Page) {
  await button(page, 'Зберегти').click()
  await status(page, /^Збережено/)
}

/** Обрати файл резервної копії. */
export const uploadCopy = (page: Page, sets: unknown[], games: unknown[]) =>
  page.getByLabel('Відновити з файлу').setInputFiles({
    name: 'copy.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({ format: 'math-studio-backup', version: 1, sets, games }),
    ),
  })
