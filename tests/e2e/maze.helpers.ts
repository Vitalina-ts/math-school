import { expect, type Page } from '@playwright/test'
import {
  doorsOf,
  placeOf,
  route,
  startOf,
  type Direction,
  type Maze,
} from '../../src/templates/maze/maze'
import { product, type Pointer } from './helpers'

export const doors = (page: Page) => page.locator('[data-door]')
export const field = (page: Page) => page.locator('[data-maze]')
export const verdict = (page: Page) =>
  page.getByText(/^(Правильно!|Неправильно)$/)
export const lives = (page: Page, count: number, of = 3) =>
  expect(
    page.getByRole('img', { name: `Життя: ${count} з ${of}` }),
  ).toBeVisible()

export async function startMaze(page: Page, url = '/play/maze') {
  await page.goto(url)
  await page.getByRole('button', { name: 'Почати гру' }).click()
  await expect(doors(page).first()).toBeVisible()
}

/** Лабіринт, прочитаний зі стін на екрані, як його бачить учень. */
export async function readMaze(page: Page) {
  const { size, width, d, left, top } = await field(page).evaluate((one) => {
    const box = one.querySelector('[data-corridors]')!.getBoundingClientRect()
    return {
      size: (one as HTMLElement).dataset.maze!,
      width: box.width,
      left: box.left,
      top: box.top,
      d: one.querySelector('[data-walls]')!.getAttribute('d')!,
    }
  })
  const [cols, rows] = size.split('×').map(Number)
  const side = width / cols
  const walls = new Set<string>()
  for (const [, x, y, kind] of d.matchAll(/M([\d.]+) ([\d.]+)([VH])[\d.]+/g)) {
    const [a, b] = [Math.round(+x / side), Math.round(+y / side)]
    // V — стіна праворуч від клітинки, H — під нею.
    walls.add(
      kind === 'V'
        ? `${b * cols + a - 1}-${b * cols + a}`
        : `${(b - 1) * cols + a}-${b * cols + a}`,
    )
  }
  const maze: Maze = {
    cols,
    rows,
    links: Array.from({ length: cols * rows }, (_, cell) => {
      const { x, y } = placeOf({ cols, rows }, cell)
      const free = (a: number, b: number) => !walls.has(`${a}-${b}`)
      return [
        ...(x > 0 && free(cell - 1, cell) ? [cell - 1] : []),
        ...(x < cols - 1 && free(cell, cell + 1) ? [cell + 1] : []),
        ...(y > 0 && free(cell - cols, cell) ? [cell - cols] : []),
        ...(y < rows - 1 && free(cell, cell + cols) ? [cell + cols] : []),
      ]
    }),
  }
  const middle = (cell: number) => {
    const { x, y } = placeOf(maze, cell)
    return { x: left + (x + 0.5) * side, y: top + (y + 0.5) * side }
  }
  return { maze, side, middle }
}

/** Де герой зараз, у клітинках: ціле — стоїть посередині. */
export async function heroAt(page: Page) {
  const { maze, side } = await readMaze(page)
  const [x, y] = (await page
    .locator('[data-corridors] [data-hero]')
    .getAttribute('transform'))!
    .match(/-?[\d.]+/g)!
    .map(Number)
  const [a, b] = [x / side - 0.5, y / side - 0.5]
  const near = (value: number) => Math.abs(value - Math.round(value)) < 0.01
  return {
    x: a,
    y: b,
    cell:
      near(a) && near(b)
        ? Math.round(b) * maze.cols + Math.round(a)
        : undefined,
  }
}

export async function findDoor(page: Page, wanted: 'right' | 'wrong') {
  const correct = await product(page)
  const texts = await doors(page)
    .locator('[data-fit]')
    .evaluateAll((all) =>
      all.map((one) => (one as HTMLElement).innerText.trim()),
    )
  expect(texts).toContain(correct)
  return texts.findIndex((text) => (text === correct) === (wanted === 'right'))
}

export const ready = (page: Page) =>
  expect(page.getByRole('button', { name: /^Увійти у двері/ })).toBeVisible({
    timeout: 9000,
  })

const arrows: Record<Direction, string> = {
  up: 'ArrowUp',
  down: 'ArrowDown',
  left: 'ArrowLeft',
  right: 'ArrowRight',
}
const between = (maze: Maze, from: number, to: number): Direction =>
  to === from + 1
    ? 'right'
    : to === from - 1
      ? 'left'
      : to === from + maze.cols
        ? 'down'
        : 'up'

export async function outward(page: Page, door: number) {
  const { maze } = await readMaze(page)
  const cell = doorsOf(maze, await doors(page).count())[door]
  const box = (await doors(page).nth(door).boundingBox())!
  const inner = (await page.locator('[data-corridors]').boundingBox())!
  const sides = box.x + box.width <= inner.x || box.x >= inner.x + inner.width
  const { x, y } = placeOf(maze, cell)
  return arrows[sides ? (x === 0 ? 'left' : 'right') : y === 0 ? 'up' : 'down']
}

/** Довести героя до дверей коридорами: стрілками, кліком або пальцем. */
export async function lead(page: Page, door: number, pointer: Pointer) {
  const { maze, middle } = await readMaze(page)
  const cell = doorsOf(maze, await doors(page).count())[door]
  const path = route(maze, startOf(maze), cell)
  if (pointer === 'mouse') {
    const { x, y } = middle(cell)
    await page.mouse.click(x, y)
  } else if (pointer === 'touch') {
    const touch = await page.context().newCDPSession(page)
    const send = (
      type: 'touchStart' | 'touchMove' | 'touchEnd',
      points: { x: number; y: number }[],
    ) => touch.send('Input.dispatchTouchEvent', { type, touchPoints: points })
    await send('touchStart', [middle(path[0])])
    for (const one of path.slice(1)) await send('touchMove', [middle(one)])
    await send('touchEnd', [])
  } else {
    for (const [i, one] of path.slice(1).entries()) {
      await page.keyboard.press(arrows[between(maze, path[i], one)])
      await expect.poll(async () => (await heroAt(page)).cell).toBe(one)
    }
  }
  await ready(page)
}

export async function enter(page: Page, door: number, pointer: Pointer) {
  if (pointer === 'keyboard')
    await page.keyboard.press(await outward(page, door))
  else if (pointer === 'mouse') await doors(page).nth(door).click()
  else await doors(page).nth(door).tap()
}

/** Найкоротший спосіб відповісти: двічі та сама цифра. */
export async function answerMaze(page: Page, wanted: 'right' | 'wrong') {
  const door = await findDoor(page, wanted)
  await page.keyboard.press(String(door + 1))
  await ready(page)
  await page.keyboard.press(String(door + 1))
  return door
}
