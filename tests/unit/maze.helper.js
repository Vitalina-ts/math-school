import assert from 'node:assert/strict'
import { test } from 'node:test'
import { allGrids } from '../../src/templates/maze/layout.ts'
import {
  createMaze,
  doorsOf,
  maxDifference,
  placeOf,
  route,
  seeded,
  startOf,
} from '../../src/templates/maze/maze.ts'

export const grids = [
  ...new Map(
    allGrids.map((grid) => [`${grid.cols}×${grid.rows}`, grid]),
  ).entries(),
]
const lengthsOf = (maze) =>
  doorsOf(maze, 4).map((door) => route(maze, startOf(maze), door).length - 1)

export function assertGood(maze, note) {
  const cells = maze.cols * maze.rows
  // Дерево: до кожної клітинки є шлях, і лише один.
  const seen = new Set([0])
  for (const cell of seen) for (const next of maze.links[cell]) seen.add(next)
  assert.equal(seen.size, cells, note)
  assert.equal(maze.links.flat().length, (cells - 1) * 2, note)
  maze.links.forEach((links, cell) => {
    const a = placeOf(maze, cell)
    for (const next of links) {
      const b = placeOf(maze, next)
      assert.equal(Math.abs(a.x - b.x) + Math.abs(a.y - b.y), 1, note)
      assert.ok(maze.links[next].includes(cell), note)
    }
  })
  const lengths = lengthsOf(maze)
  assert.ok(Math.max(...lengths) - Math.min(...lengths) <= maxDifference, note)
  const from = placeOf(maze, startOf(maze))
  doorsOf(maze, 4).forEach((door, i) => {
    const to = placeOf(maze, door)
    const straight = Math.abs(from.x - to.x) + Math.abs(from.y - to.y)
    assert.ok(lengths[i] > straight, `${note}: навпростець`)
  })
}

/** Чотири файли — чотири процеси: разом це 90 000 лабіринтів. */
export function checkSeeds(part) {
  grids.forEach(([name, grid], i) => {
    if (i % 4 !== part) return
    test(`10 000 лабіринтів ${name}: усі двері досяжні, шляхи майже рівні`, () => {
      const different = new Set()
      for (let seed = 1; seed <= 10_000; seed++) {
        const maze = createMaze(grid, seeded(seed))
        assertGood(maze, `${name}, seed ${seed}`)
        if (seed <= 500) different.add(JSON.stringify(maze.links))
      }
      assert.ok(different.size > 400, `різних ${different.size}`)
    })
  })
}
