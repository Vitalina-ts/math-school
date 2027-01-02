/**
 * Навмисні дефекти: чи справді тести їх ловлять. Кожен дефект — в окремій
 * тимчасовій копії всередині `test-results`, робочі файли не змінюються.
 * Спійманий дефект прибираємо, і ті самі тести мають пройти.
 * Повний вивід кожного запуску — у `test-results/mutations/logs`.
 *
 *   node tests/mutations/run.mjs         усі
 *   node tests/mutations/run.mjs A,C     лише ті, чий номер починається з A чи C
 */
import { spawn } from 'node:child_process'
import {
  cpSync,
  existsSync,
  mkdirSync,
  realpathSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { isAbsolute, join, relative, sep } from 'node:path'
import console from 'node:console'
import process from 'node:process'
import { fingerprint, inputs, root } from '../fingerprint.mjs'
import { expectations } from './expectations.mjs'
import { mutations } from './list.mjs'

// Без фільтра — усі. Помилковий фільтр не має виглядати як успіх.
const only = process.argv[2]?.split(',')
const unknown = only?.filter(
  (start) => !start || !mutations.some(({ id }) => id.startsWith(start)),
)
if (unknown?.length) {
  console.error(
    'Невідомий фільтр:',
    unknown.map((start) => start || '(порожній)').join(', '),
  )
  process.exit(2)
}
function inside(parent, target) {
  const path = relative(parent, target)
  if (!path || isAbsolute(path) || path === '..' || path.startsWith('..' + sep))
    throw new Error('Outside test workspace: ' + target)
  return target
}

const before = fingerprint()
const place = join(root, 'test-results/mutations')
const logs = join(place, 'logs')
mkdirSync(logs, { recursive: true })
inside(realpathSync(root), realpathSync(place))
inside(realpathSync(place), realpathSync(logs))

const run = (command, cwd) =>
  new Promise((done) => {
    const child = spawn(command, { cwd, shell: true })
    let output = ''
    child.stdout.on('data', (part) => (output += part))
    child.stderr.on('data', (part) => (output += part))
    child.on('close', (code) => done({ code, output }))
  })

function eachFile(folder, action) {
  for (const name of readdirSync(folder)) {
    const path = join(folder, name)
    if (name === 'node_modules') continue
    if (statSync(path).isDirectory()) eachFile(path, action)
    else if (/\.(ts|tsx|js)$/.test(name)) action(path)
  }
}

/** Перша помилка разом з очікуваним і справжнім значенням. */
function whyFailed(output) {
  const lines = output.split(/\r?\n/).map((line) => line.trim())
  const first = lines.findIndex((line) => /^(AssertionError|Error:)/.test(line))
  if (first < 0) return ''
  const details = lines
    .slice(first + 1, first + 40)
    .filter((line) => /^(Expected|Received|expected:|actual:)/.test(line))
  return [lines[first], ...new Set(details)].join(' ').slice(0, 300)
}

async function check({ id, what, file, from, to, unit, e2e }, slot) {
  const copy = mkdtempSync(join(place, 'copy-'))
  const modules = join(copy, 'node_modules')
  try {
    // Копія лежить усередині проєкту, тож переносимо його частинами.
    for (const name of inputs)
      cpSync(join(root, name), join(copy, name), {
        recursive: true,
        // Без фільтра Node на Windows псує шляхи з кирилицею.
        filter: () => true,
      })
    symlinkSync(join(root, 'node_modules'), modules, 'junction')
    const path = inside(realpathSync(copy), realpathSync(join(copy, file)))
    const text = readFileSync(path, 'utf8')
    if (from && text.split(from).length !== 2)
      return { id, what, result: 'НЕ ЗАСТОСОВАНО', by: `немає місця в ${file}` }
    // Без зміни (from порожній) тести мають проходити: це контроль самих тестів.
    if (from)
      writeFileSync(
        path,
        text.replace(from, () => to),
      )
    if (e2e) {
      // Власні порти: копії йдуть поруч і не чіпають запущеного сайту.
      const ports = (source) =>
        source
          .replaceAll('4174', String(4300 + slot))
          .replaceAll('5175', String(5300 + slot))
          .replace('workers: 4', 'workers: 2')
      eachFile(copy, (one) => {
        const before = readFileSync(one, 'utf8')
        const after = ports(before)
        if (after !== before) writeFileSync(one, after)
      })
      // Кеш Vite теж свій: node_modules спільна для всіх копій.
      const config = join(copy, 'vite.config.ts')
      writeFileSync(
        config,
        readFileSync(config, 'utf8').replace(
          'defineConfig({',
          "defineConfig({ cacheDir: '.vite-cache',",
        ),
      )
      const build = await run('npx vite build', copy)
      if (build.code) return { id, what, result: 'НЕ ЗІБРАНО', by: '' }
    }
    const command = unit
      ? `node --test tests/unit/${unit}.test.js`
      : `npx playwright test tests/e2e/${e2e[0]}.spec.ts -g "${e2e[1]}"`
    const { code, output } = await run(command, copy)
    writeFileSync(join(logs, `${id}.txt`), output)
    const failed = unit
      ? /^✖ (.+?) \(/m.exec(output)?.[1]
      : /^\s+1\) .*› (.+?)[ ─]*$/m.exec(output)?.[1]
    if (!from)
      return { id, what, result: code ? 'КОНТРОЛЬ ВПАВ' : 'проходить', by: '' }
    let restored = ''
    const expected = expectations[id]
    const caught =
      code !== 0 &&
      expected &&
      failed === expected[0] &&
      output.includes(expected[1])
    if (caught) {
      writeFileSync(path, readFileSync(join(root, file)))
      if (e2e) {
        const source = readFileSync(path, 'utf8')
        if (/4174|5175/.test(source))
          throw new Error(`${file}: порти копії не можна відновити`)
        const rebuilt = await run('npx vite build', copy)
        if (rebuilt.code)
          return { id, what, result: 'НЕ ЗІБРАНО ПІСЛЯ ВІДНОВЛЕННЯ', by: '' }
      }
      const again = await run(command, copy)
      writeFileSync(join(logs, `${id}-restored.txt`), again.output)
      if (again.code)
        return {
          id,
          what,
          result: 'НЕ ПРОХОДИТЬ ПІСЛЯ ВІДНОВЛЕННЯ',
          by: failed,
        }
      restored = ' | після відновлення проходить'
    }
    return {
      id,
      what,
      // Падіння без назви тесту — це збій запуску, а не спійманий дефект.
      result: !code ? 'ПРОПУЩЕНО' : caught ? 'спіймано' : 'СТОРОННІЙ ЗБІЙ',
      by: failed
        ? `${failed}: ${whyFailed(output)}${restored}`
        : output.slice(-300),
    }
  } finally {
    // Спершу лише посилання: сама тека node_modules спільна.
    if (existsSync(modules)) unlinkSync(modules)
    rmSync(inside(realpathSync(place), realpathSync(copy)), {
      recursive: true,
      force: true,
      maxRetries: 5,
    })
  }
}

const queue = mutations.filter(({ id }) =>
  only ? only.some((start) => id.startsWith(start)) : true,
)
const results = []
await Promise.all(
  [0, 1, 2, 3].map(async (slot) => {
    for (let one = queue.shift(); one; one = queue.shift()) {
      const result = await check(one, slot)
      results.push(result)
      console.log(
        `${result.id} ${result.result} | ${result.what} | ${result.by}`,
      )
    }
  }),
)
const after = fingerprint()
console.log('SHA-256 sources:', before, after)
if (before !== after) throw new Error('Source files changed during the checks')
if (results.some(({ result }) => !/^(спіймано|проходить)$/.test(result)))
  process.exitCode = 1
