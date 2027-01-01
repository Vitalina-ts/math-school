import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ESLint } from 'eslint'

const eslint = new ESLint()
const refused = async (filePath, code) => {
  const [{ messages }] = await eslint.lintText(code, { filePath })
  return messages.some(({ ruleId }) =>
    /^(no-restricted-|local\/)/.test(ruleId ?? ''),
  )
}
const from = (path) => `import * as x from '${path}'\nexport default x\n`

const forbidden = [
  ['src/engine/a.ts', 'react'],
  ['src/engine/a.ts', '../data/games'],
  ['src/engine/a.ts', '../math/parseMath'],
  ['src/math/a.ts', '../engine/game'],
  ['src/ui/a.tsx', '../engine/game'],
  ['src/ui/a.tsx', '../data/games'],
  ['src/templates/balloons/a.tsx', '../../data/games'],
  ['src/templates/balloons/a.tsx', '../../play/GamePlayer'],
  ['src/templates/balloons/a.tsx', '../maze/Maze'],
  ['src/templates/balloons/a.tsx', '../registry'],
  ['src/play/a.tsx', '../data/games'],
  ['src/play/a.tsx', '../templates/balloons/Balloons'],
  ['src/play/a.tsx', '../templates/registry'],
  ['src/play/a.tsx', '../pages/PlayPage'],
  ['src/data/a.ts', 'react'],
  ['src/data/a.ts', '../editor/GameEditor'],
  ['src/authoring/a.ts', 'react'],
  ['src/authoring/a.ts', '../math/MathText'],
  ['src/authoring/a.ts', '../data/localRepository'],
  ['src/editor/a.tsx', '../data/localRepository'],
  ['src/editor/a.tsx', '../templates/registry'],
  ['src/editor/a.tsx', '../templates/train/Train'],
  ['src/play/a.tsx', '../authoring/model'],
  ['src/play/a.tsx', '../editor/GameEditor'],
  ['src/templates/balloons/a.tsx', '../../authoring/model'],
  ['src/engine/a.ts', '../authoring/model'],
  ['src/data/a.ts', '../ui/Button'],
]
const allowed = [
  ['src/engine/a.ts', './game'],
  ['src/math/a.ts', 'katex/dist/katex.min.css'],
  ['src/templates/balloons/a.tsx', '../../engine/game'],
  ['src/templates/balloons/a.tsx', '../template'],
  ['src/play/a.tsx', '../templates/template'],
  ['src/play/a.tsx', '../engine/session'],
  ['src/data/a.ts', '../engine/game'],
  ['src/data/a.ts', '../authoring/repository.ts'],
  ['src/authoring/a.ts', '../math/parseMath.ts'],
  ['src/editor/a.tsx', '../authoring/model'],
  ['src/editor/a.tsx', '../play/GamePlayer'],
  ['src/pages/a.tsx', '../data/games'],
]

test('заборонений імпорт між модулями зупиняє перевірку', async () => {
  for (const [file, path] of forbidden)
    assert.equal(await refused(file, from(path)), true, `${file} → ${path}`)
})

test('динамічний імпорт має ті самі межі', async () => {
  const lazy = (path) => `export const x = () => import('${path}')\n`
  const type = (path) => `export type X = typeof import('${path}')\n`
  for (const [file, path] of forbidden)
    for (const code of [lazy(path), type(path), `export * from '${path}'\n`])
      assert.equal(await refused(file, code), true, `${file} → ${path}`)
  for (const [file, path] of allowed)
    assert.equal(await refused(file, lazy(path)), false, `${file} → ${path}`)
  // Адресу, складену під час роботи, не перевірити, тож вона заборонена.
  assert.equal(
    await refused('src/engine/a.ts', 'export const x = (p) => import(p)\n'),
    true,
  )
})

test('дозволені імпорти проходять', async () => {
  for (const [file, path] of allowed)
    assert.equal(await refused(file, from(path)), false, `${file} → ${path}`)
})

test('про сховище знає лише data', async () => {
  for (const folder of ['editor', 'pages', 'authoring', 'app', 'play'])
    for (const code of ['localStorage.x', 'window.localStorage.x', 'indexedDB'])
      assert.equal(
        await refused(`src/${folder}/a.ts`, `export const x = ${code}\n`),
        true,
        `${folder}: ${code}`,
      )
  assert.equal(
    await refused('src/data/a.ts', 'export const x = localStorage.x\n'),
    false,
  )
})

test('ядро не бере час і мережу саме', async () => {
  for (const code of ['Date.now()', "fetch('/x')", 'document.title'])
    assert.equal(
      await refused('src/engine/a.ts', `export const x = ${code}\n`),
      true,
      code,
    )
})
