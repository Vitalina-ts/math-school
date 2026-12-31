import assert from 'node:assert/strict'
import { test } from 'node:test'
import { build } from 'vite'

const cabinetPage =
  /\/src\/pages\/(Admin|Teacher|Student|CabinetHome|Library|Notifications|WorkingHours)\w*\.tsx$/

test('Відвідувач без входу не завантажує сторінок кабінетів', async () => {
  const { output } = await build({
    logLevel: 'silent',
    build: { write: false },
  })
  const chunks = new Map(
    output
      .filter(({ type }) => type === 'chunk')
      .map((chunk) => [chunk.fileName, chunk]),
  )
  const pagesOf = (chunk) =>
    Object.keys(chunk.modules)
      .map((path) => path.replaceAll('\\', '/'))
      .filter((path) => cabinetPage.test(path))

  // Стартовий файл і все, що браузер завантажує разом із ним.
  const start = new Set()
  const add = (chunk) => {
    if (start.has(chunk)) return
    start.add(chunk)
    chunk.imports.forEach((name) => add(chunks.get(name)))
  }
  add([...chunks.values()].find(({ isEntry }) => isEntry))

  assert.deepEqual([...start].flatMap(pagesOf), [])
  // Самі сторінки у збірці є: інакше перевірка вище нічого не означала б.
  assert.ok([...chunks.values()].flatMap(pagesOf).length > 15)
})
