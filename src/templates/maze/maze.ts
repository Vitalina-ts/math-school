/**
 * Лабіринт і хода героя. Без React і без відповідей: генератор знає лише розмір
 * поля й випадкові числа, тож підказати правильні двері не може.
 */

export type Grid = { cols: number; rows: number }
/** Клітинки пронумеровано рядками. links — куди з кожної є прохід. */
export type Maze = Grid & { links: number[][] }
export type Direction = 'up' | 'down' | 'left' | 'right'

const vectors: Record<Direction, [number, number]> = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
}
export const vectorOf = (direction: Direction) => vectors[direction]

export const startOf = ({ cols, rows }: Grid) =>
  Math.floor(rows / 2) * cols + Math.floor(cols / 2)

/** Кути зліва направо, зверху вниз: у цьому порядку стоять цифри на дверях. */
const cornersOf = ({ cols, rows }: Grid) => [
  0,
  cols - 1,
  cols * (rows - 1),
  cols * rows - 1,
]
/** Клітинки біля дверей. Кут без дверей — звичайний глухий кут. */
export function doorsOf(grid: Grid, count: number) {
  const corners = cornersOf(grid)
  return count === 2 ? [corners[0], corners[3]] : corners.slice(0, count)
}

const cellAt = ({ cols, rows }: Grid, x: number, y: number) =>
  x >= 0 && x < cols && y >= 0 && y < rows ? y * cols + x : undefined
export const placeOf = ({ cols }: Grid, cell: number) => ({
  x: cell % cols,
  y: Math.floor(cell / cols),
})

/** Сусідня клітинка, якщо між ними немає стіни. */
export function neighbour(maze: Maze, cell: number, direction: Direction) {
  const { x, y } = placeOf(maze, cell)
  const [dx, dy] = vectors[direction]
  const next = cellAt(maze, x + dx, y + dy)
  return next !== undefined && maze.links[cell].includes(next)
    ? next
    : undefined
}

/** Єдиний шлях від клітинки до клітинки, разом з обома. */
export function route({ links }: Maze, from: number, to: number) {
  const before = new Map([[to, to]])
  const queue = [to]
  for (const cell of queue) {
    if (cell === from) break
    for (const next of links[cell])
      if (!before.has(next)) {
        before.set(next, cell)
        queue.push(next)
      }
  }
  const path = [from]
  while (path[path.length - 1] !== to)
    path.push(before.get(path[path.length - 1])!)
  return path
}

/** Усі сусіди кожної клітинки, ще без стін. */
const around = (grid: Grid) =>
  Array.from({ length: grid.cols * grid.rows }, (_, cell) => {
    const { x, y } = placeOf(grid, cell)
    return Object.values(vectors)
      .map(([dx, dy]) => cellAt(grid, x + dx, y + dy))
      .filter((one) => one !== undefined)
  })

/** Випадковий обхід: між будь-якими двома клітинками рівно один шлях. */
function carve(sides: number[][], random: () => number) {
  const links = sides.map((): number[] => [])
  const pick = (length: number) => Math.floor(random() * length)
  const open = [pick(sides.length)]
  const seen = new Uint8Array(sides.length)
  seen[open[0]] = 1
  while (open.length) {
    // Зрідка гілка починається не з кінця: так більше розвилок.
    const at = random() < 0.85 ? open.length - 1 : pick(open.length)
    const cell = open[at]
    const free = sides[cell].filter((one) => !seen[one])
    if (!free.length) {
      open.splice(at, 1)
      continue
    }
    const next = free[pick(free.length)]
    seen[next] = 1
    links[cell].push(next)
    links[next].push(cell)
    open.push(next)
  }
  return links
}

/** На скільки клітинок можуть відрізнятися шляхи до кутів. */
export const maxDifference = 2

/** Шляхи до всіх кутів майже однакові, і жоден не йде навпростець. */
function isFair(links: number[][], start: number, corners: Corner[]) {
  const steps = new Int16Array(links.length).fill(-1)
  steps[start] = 0
  const queue = [start]
  for (const cell of queue)
    for (const next of links[cell])
      if (steps[next] < 0) {
        steps[next] = steps[cell] + 1
        queue.push(next)
      }
  const lengths = corners.map(({ cell }) => steps[cell])
  return (
    Math.max(...lengths) - Math.min(...lengths) <= maxDifference &&
    corners.every(({ cell, straight }) => steps[cell] > straight)
  )
}
type Corner = { cell: number; straight: number }

function search(grid: Grid, random: () => number): Maze | undefined {
  const sides = around(grid)
  const start = startOf(grid)
  const from = placeOf(grid, start)
  const corners = cornersOf(grid).map((cell) => {
    const to = placeOf(grid, cell)
    return { cell, straight: Math.abs(from.x - to.x) + Math.abs(from.y - to.y) }
  })
  for (let i = 0; i < 3000; i++) {
    const links = carve(sides, random)
    if (isFair(links, start, corners)) return { ...grid, links }
  }
}

/** Повторювані випадкові числа. */
export function seeded(seed: number) {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
  }
}

/** Запасний лабіринт: що з цього числа він знайдеться, перевіряє тест. */
export const spareSeed = 1

export function createMaze(
  grid: Grid,
  random: () => number = Math.random,
): Maze {
  const maze = search(grid, random) ?? search(grid, seeded(spareSeed))
  if (!maze) throw new Error(`Немає лабіринту ${grid.cols}×${grid.rows}`)
  return maze
}

/**
 * Герой або стоїть у cell, або пройшов part шляху до queue[0]. Поза проходами
 * його бути не може, хоч би як швидко рухали палець.
 */
export type Walk = {
  cell: number
  queue: number[]
  part: number
  /** Пройдені проходи: «менша-більша» клітинка. */
  trail: string[]
}

export const standAt = (cell: number): Walk => ({
  cell,
  queue: [],
  part: 0,
  trail: [],
})

/** Новий намір. Розпочатий крок герой закінчує, а тоді повертає. */
export function goTo(walk: Walk, maze: Maze, target: number): Walk {
  return walk.part > 0
    ? { ...walk, queue: route(maze, walk.queue[0], target) }
    : { ...walk, queue: route(maze, walk.cell, target).slice(1) }
}

/** Куди герой прийде, якщо більше нічого не робити. */
export const endOf = ({ cell, queue }: Walk) => queue[queue.length - 1] ?? cell

/** held — затримана стрілка: дійшов до клітинки й іде далі туди само. */
export function advance(
  walk: Walk,
  maze: Maze,
  distance: number,
  held?: Direction,
): Walk {
  let { cell, part } = walk
  const queue = [...walk.queue]
  const trail = [...walk.trail]
  let left = distance
  while (queue.length && left > 0) {
    if (part + left < 1) {
      part += left
      break
    }
    left -= 1 - part
    part = 0
    const next = queue.shift()!
    const edge = `${Math.min(cell, next)}-${Math.max(cell, next)}`
    if (!trail.includes(edge)) trail.push(edge)
    cell = next
    const further =
      held && !queue.length ? neighbour(maze, cell, held) : undefined
    if (further !== undefined) queue.push(further)
  }
  return { cell, queue, part, trail }
}

/** Без руху: герой одразу на місці. */
export const jumpTo = (walk: Walk, maze: Maze, target: number) =>
  advance(goTo(walk, maze, target), maze, maze.links.length * 2)

/** Клітинка, до якої веде кнопка «Без руху»: поворот, розвилка або глухий кут. */
export function runFrom(maze: Maze, from: number, direction: Direction) {
  let cell = from
  for (;;) {
    const next = neighbour(maze, cell, direction)
    if (next === undefined) return cell
    cell = next
    if (maze.links[cell].length !== 2) return cell
  }
}

/** Палець веде героя лише туди, куди справді можна пройти, а не крізь стіну. */
export function canFollow(maze: Maze, from: number, to: number) {
  const [a, b] = [placeOf(maze, from), placeOf(maze, to)]
  return (
    route(maze, from, to).length - 1 ===
    Math.abs(a.x - b.x) + Math.abs(a.y - b.y)
  )
}

/** Радіус світла в тумані, у клітинках. */
export const lightRadius = 1.7

/** Що видно в тумані: поруч із героєм і вже пройдене. */
export function isLit(maze: Maze, { cell, trail }: Walk, target: number) {
  const [a, b] = [placeOf(maze, cell), placeOf(maze, target)]
  return (
    Math.hypot(a.x - b.x, a.y - b.y) <= lightRadius ||
    trail.some((edge) => edge.split('-').includes(String(target)))
  )
}
