import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import process from 'node:process'
import { test } from 'node:test'
import { expectations } from '../mutations/expectations.mjs'
import { mutations } from '../mutations/list.mjs'

const run = (...filters) =>
  new Promise((done) =>
    execFile(
      process.execPath,
      ['tests/mutations/run.mjs', ...filters],
      (error, stdout, stderr) =>
        done({ code: error?.code ?? 0, stdout, stderr }),
    ),
  )

test('скрипт дефектів: невідомий чи порожній фільтр — помилка ще до запуску', async () => {
  for (const [filter, name] of [
    ['ZZ', 'ZZ'],
    ['ZZ,R3', 'ZZ'],
    ['R3,', 'порожній'],
    ['', 'порожній'],
    ['r3', 'r3'],
  ]) {
    const { code, stdout, stderr } = await run(filter)
    assert.notEqual(code, 0, filter)
    assert.match(stderr, new RegExp(`Невідомий фільтр.*${name}`), filter)
    assert.equal(stdout, '', filter)
  }
})

test('кожен дефект має свій номер і очікувану причину падіння', () => {
  const ids = mutations.map(({ id }) => id)
  assert.equal(new Set(ids).size, ids.length)
  for (const { id, from, e2e, unit } of mutations) {
    assert.ok(unit ?? e2e, id)
    assert.equal(!!expectations[id], !!from, id)
  }
})
