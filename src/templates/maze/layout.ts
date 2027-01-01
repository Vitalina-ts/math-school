import type { Direction, Grid } from './maze.ts'

/** Де стоїть лабіринт і таблички. Без React, щоб перевіряти числами. */

export type Size = 'small' | 'medium' | 'large'
/** sides — таблички збоку, ends — зверху й знизу. */
export type Layout = {
  doors: 'sides' | 'ends'
  grid: Grid
  cell: number
  maze: { x: number; y: number; width: number; height: number }
  plate: { width: number; height: number }
  /** Місце для пройдених кімнат. undefined — на цьому екрані його немає. */
  rooms?: { x: number; y: number; width: number }
}

/** Вужчим коридором пальцем уже не провести. */
export const minCell = 44
const maxCell = 110
const edge = 8
const gap = 6

const grid = (cols: number, rows: number): Grid => ({ cols, rows })
/** Від найбільшого. Не вміщається обране — беремо наступне. */
const grids = {
  low: [grid(8, 4), grid(7, 4), grid(5, 4)],
  wide: [grid(11, 7), grid(9, 5), grid(7, 5), grid(5, 5), grid(5, 4)],
  tall: [grid(9, 7), grid(7, 7), grid(7, 5), grid(5, 5), grid(5, 4)],
}
const order: Size[] = ['large', 'medium', 'small']
/** Скільки найбільших пропустити для цього розміру. */
const skip = {
  low: [0, 1, 2],
  wide: [0, 1, 2],
  tall: [0, 1, 3],
}
export const allGrids = Object.values(grids).flat()

type Kind = keyof typeof grids
const kindOf = (width: number, height: number): Kind =>
  height < 300 && width > height
    ? 'low'
    : width >= 700 && width > height * 1.2
      ? 'wide'
      : 'tall'

const clamp = (least: number, value: number, most: number) =>
  Math.round(Math.max(least, Math.min(value, most)))

function place(kind: Kind, width: number, height: number, one: Grid): Layout {
  const { cols, rows } = one
  if (kind === 'tall') {
    const plateHeight = clamp(52, height * 0.12, 88)
    const strip = height >= 480 ? 32 : 0
    const space = {
      width: width - edge * 2,
      height: height - (plateHeight + gap + edge) * 2 - strip,
    }
    const cell = Math.min(
      maxCell,
      Math.floor(space.width / cols),
      Math.floor(space.height / rows),
    )
    const maze = { width: cell * cols, height: cell * rows }
    const x = Math.round((width - maze.width) / 2)
    const total = maze.height + (plateHeight + gap) * 2 + strip
    const top = Math.round((height - total) / 2)
    const plateWidth = Math.floor(
      (Math.min(space.width, Math.max(maze.width, 340)) - gap) / 2,
    )
    return {
      doors: 'ends',
      grid: one,
      cell,
      maze: { x, y: top + plateHeight + gap, ...maze },
      plate: { width: plateWidth, height: plateHeight },
      ...(strip && {
        rooms: { x: edge, y: top + total - 26, width: width - edge * 2 },
      }),
    }
  }
  const low = kind === 'low'
  const plate = low
    ? { width: 110, height: clamp(56, (height - 60) / 2, 84) }
    : {
        width: clamp(150, width * 0.16, 220),
        height: clamp(76, height * 0.18, 112),
      }
  const cell = Math.min(
    maxCell,
    Math.floor((width - (plate.width + gap + edge) * 2) / cols),
    Math.floor((height - edge * 2) / rows),
  )
  const maze = { width: cell * cols, height: cell * rows }
  const x = Math.round((width - maze.width) / 2)
  const y = Math.round((height - maze.height) / 2)
  return {
    doors: 'sides',
    grid: one,
    cell,
    maze: { x, y, ...maze },
    plate,
    ...(!low && {
      rooms: {
        x: x - gap - plate.width,
        y: y + maze.height / 2 - 24,
        width: plate.width,
      },
    }),
  }
}

/**
 * kept — лабіринт цього завдання: доки коридор не вузький, він лишається той
 * самий. frozen — відповідь уже дано, тож поле лише масштабуємо.
 */
export function planField(
  width: number,
  height: number,
  size: Size,
  kept?: Grid,
  frozen = false,
): Layout {
  const kind = kindOf(width, height)
  if (kept) {
    const same = place(kind, width, height, kept)
    if (frozen || same.cell >= minCell) return same
  }
  const found = grids[kind]
    .slice(skip[kind][order.indexOf(size)])
    .map((one) => place(kind, width, height, one))
  return found.find(({ cell }) => cell >= minCell) ?? found[found.length - 1]
}

/** Двері в кутку: номер кутка, бік лабіринту й місце таблички. */
export function doorAt({ doors, grid, maze, plate }: Layout, door: number) {
  const left = door % grid.cols === 0
  const top = door < grid.cols
  const out: Direction =
    doors === 'sides' ? (left ? 'left' : 'right') : top ? 'up' : 'down'
  const middle = maze.x + maze.width / 2
  return {
    out,
    left,
    top,
    plate:
      doors === 'sides'
        ? {
            x: left ? maze.x - gap - plate.width : maze.x + maze.width + gap,
            y: top ? maze.y : maze.y + maze.height - plate.height,
          }
        : {
            x: left ? middle - gap / 2 - plate.width : middle + gap / 2,
            y: top ? maze.y - gap - plate.height : maze.y + maze.height + gap,
          },
  }
}
