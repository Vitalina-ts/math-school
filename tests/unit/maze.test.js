import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  knownSettings,
  newGame,
  newSet,
  toGame,
} from '../../src/authoring/model.ts'
import { demoGame } from '../../src/data/demoGame.ts'
import { startSession } from '../../src/engine/session.ts'
import { assertGood, grids } from './maze.helper.js'
import { doorAt, minCell, planField } from '../../src/templates/maze/layout.ts'
import {
  advance,
  canFollow,
  createMaze,
  doorsOf,
  goTo,
  isLit,
  jumpTo,
  neighbour,
  route,
  runFrom,
  seeded,
  standAt,
  startOf,
} from '../../src/templates/maze/maze.ts'

test('невдала випадковість дає запасний лабіринт, а не зависання', () => {
  for (const [name, grid] of grids)
    for (const random of [() => 0, () => 0.999999])
      assertGood(createMaze(grid, random), name)
})

test('ні місце дверей, ні довжина шляху правильної відповіді не видають', () => {
  const random = seeded(2027)
  const count = 10_000
  for (const answers of [2, 3, 4]) {
    const places = Array(answers).fill(0)
    let shortest = 0
    const questions = [demoGame.questions[0]].map((question) => ({
      ...question,
      options: question.options.slice(0, answers),
    }))
    for (let i = 0; i < count; i++) {
      // Той самий ланцюжок, що й у грі: ядро перемішує, лабіринт не знає як.
      const { options } = startSession({ ...demoGame, questions }, 0, random)
        .questions[0]
      const place = options.findIndex(({ correct }) => correct)
      places[place]++
      const maze = createMaze({ cols: 7, rows: 5 }, random)
      const lengths = doorsOf(maze, answers).map(
        (door) => route(maze, startOf(maze), door).length,
      )
      const least = Math.min(...lengths)
      if (lengths[place] === least)
        shortest += 1 / lengths.filter((one) => one === least).length
    }
    for (const share of [...places, shortest].map((one) => one / count))
      assert.ok(
        Math.abs(share - 1 / answers) < 0.015,
        `${answers} відповіді: ${share}`,
      )
  }
})

test('кути дверей: 2, 3 і 4 відповіді', () => {
  const grid = { cols: 7, rows: 5 }
  assert.deepEqual(doorsOf(grid, 2), [0, 34])
  assert.deepEqual(doorsOf(grid, 3), [0, 6, 28])
  assert.deepEqual(doorsOf(grid, 4), [0, 6, 28, 34])
})

/** Герой між двома клітинками лише тоді, коли між ними є прохід. */
function assertInside(walk, maze) {
  let from = walk.cell
  for (const next of walk.queue) {
    assert.ok(maze.links[from].includes(next), `стіна ${from}→${next}`)
    from = next
  }
  assert.ok(walk.part >= 0 && walk.part < 1)
  if (walk.part) assert.ok(walk.queue.length)
  for (const edge of walk.trail) {
    const [a, b] = edge.split('-').map(Number)
    assert.ok(maze.links[a].includes(b))
  }
}

test('хоч як смикати пальцем і клавішами, крізь стіну герой не йде', () => {
  const directions = ['up', 'down', 'left', 'right', undefined]
  for (let seed = 1; seed <= 400; seed++) {
    const random = seeded(seed)
    const maze = createMaze(grids[seed % grids.length][1], random)
    const any = (length) => Math.floor(random() * length)
    let walk = standAt(startOf(maze))
    for (let i = 0; i < 150; i++) {
      const target = any(maze.links.length)
      const end = walk.queue.at(-1) ?? walk.cell
      if (random() < 0.3 || canFollow(maze, end, target))
        walk = goTo(walk, maze, target)
      assertInside(walk, maze)
      walk = advance(walk, maze, random() * 2.5, directions[any(5)])
      assertInside(walk, maze)
    }
  }
})

const straight = {
  // 0─1─2─3
  // │   │
  // 4   6─7   5 — окремо, від 4
  cols: 4,
  rows: 2,
  links: [[1, 4], [0, 2], [1, 3, 6], [2], [0, 5], [4], [2, 7], [6]],
}
test('новий намір: розпочатий крок закінчується, тоді герой повертає', () => {
  let walk = goTo(standAt(0), straight, 3)
  assert.deepEqual(walk.queue, [1, 2, 3])
  walk = advance(walk, straight, 0.5)
  assert.deepEqual([walk.cell, walk.part], [0, 0.5])
  walk = goTo(walk, straight, 4)
  assert.deepEqual(walk.queue, [1, 0, 4])
  walk = advance(walk, straight, 10)
  assert.deepEqual(walk, {
    cell: 4,
    queue: [],
    part: 0,
    trail: ['0-1', '0-4'],
  })
})
test('затримана стрілка веде далі, відпущена — ні, у стіну не йде', () => {
  const first = goTo(standAt(0), straight, 1)
  assert.equal(advance(first, straight, 1.5).queue.length, 0)
  const held = advance(first, straight, 1.5, 'right')
  assert.deepEqual([held.cell, held.queue, held.part], [1, [2], 0.5])
  assert.equal(advance(first, straight, 20, 'right').cell, 3)
  assert.equal(neighbour(straight, 1, 'down'), undefined)
  assert.equal(neighbour(straight, 3, 'right'), undefined)
})
test('без руху: одразу на місці, кнопка веде до розвилки чи повороту', () => {
  assert.equal(jumpTo(standAt(5), straight, 7).cell, 7)
  assert.equal(jumpTo(standAt(5), straight, 7).trail.length, 6)
  assert.equal(runFrom(straight, 0, 'right'), 2)
  assert.equal(runFrom(straight, 2, 'left'), 0)
  assert.equal(runFrom(straight, 2, 'right'), 3)
  assert.equal(runFrom(straight, 0, 'up'), 0)
})
test('палець крізь стіну не веде, а в тумані далеке приховано', () => {
  assert.ok(canFollow(straight, 0, 3))
  assert.ok(!canFollow(straight, 5, 1))
  assert.ok(isLit(straight, standAt(0), 5))
  assert.ok(!isLit(straight, standAt(0), 3))
  assert.ok(isLit(straight, jumpTo(standAt(3), straight, 0), 3))
})

const screens = [
  [360, 394],
  [390, 598],
  [568, 208],
  [667, 263],
  [844, 270],
  [768, 769],
  [820, 925],
  [1024, 520],
  [1280, 545],
  [1440, 645],
]
test('поле вміщається на кожному екрані, коридор не вужчий за 44', () => {
  for (const [width, height] of screens) {
    let cells = 0
    for (const size of ['small', 'medium', 'large']) {
      const layout = planField(width, height, size)
      const note = `${width}×${height} ${size}`
      assert.ok(layout.cell >= minCell, note)
      const count = layout.grid.cols * layout.grid.rows
      assert.ok(count >= cells, `${note}: менший за попередній`)
      cells = count
      const plates = doorsOf(layout.grid, 4).map(
        (door) => doorAt(layout, door).plate,
      )
      const boxes = [
        layout.maze,
        ...plates.map((plate) => ({ ...plate, ...layout.plate })),
      ]
      for (const box of boxes) {
        assert.ok(box.x >= 0 && box.x + box.width <= width, note)
        assert.ok(box.y >= 0 && box.y + box.height <= height, note)
      }
      boxes.forEach((a, i) =>
        boxes.slice(i + 1).forEach((b) => {
          const apart =
            a.x + a.width <= b.x ||
            b.x + b.width <= a.x ||
            a.y + a.height <= b.y ||
            b.y + b.height <= a.y
          assert.ok(apart, `${note}: накладаються`)
        }),
      )
    }
  }
})
test('лабіринт завдання лишається, доки вміщається, а після відповіді — завжди', () => {
  const first = planField(390, 598, 'medium')
  assert.deepEqual(first.grid, { cols: 7, rows: 7 })
  assert.equal(planField(390, 560, 'medium', first.grid).grid, first.grid)
  const turned = planField(844, 270, 'medium', first.grid)
  assert.notEqual(turned.grid, first.grid)
  assert.ok(turned.cell >= minCell)
  assert.equal(planField(844, 270, 'medium', first.grid, true).grid, first.grid)
})

test('правило з варіантами: обране, невідоме й відсутнє', () => {
  const rules = {
    switches: [{ key: 'fog' }],
    picks: [
      {
        key: 'size',
        options: [{ value: 'small' }, { value: 'medium' }],
        initial: 'medium',
      },
    ],
  }
  assert.deepEqual(knownSettings({ size: 'small', fog: true, x: 1 }, rules), {
    size: 'small',
    fog: true,
  })
  for (const size of ['величезний', true, 5, undefined])
    assert.equal(knownSettings({ size }, rules).size, 'medium')
  assert.deepEqual(knownSettings(undefined, rules), {
    size: 'medium',
    fog: false,
  })
  // Гра, збережена до появи варіантів, лишається такою самою.
  const set = newSet()
  const game = newGame('train', set.id)
  game.templateSettings = { train: { schedule: true } }
  const old = { switches: [{ key: 'schedule' }] }
  assert.deepEqual(toGame({ game, set }, old).templateSettings, {
    schedule: true,
  })
})
