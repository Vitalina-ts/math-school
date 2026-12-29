import assert from 'node:assert/strict'
import { test } from 'node:test'
import { handleLogError } from '../../supabase/functions/log-error/handler.ts'

const valid = {
  kind: 'page',
  page: '/student',
  version: 'abc1234',
  name: 'TypeError',
  message: 'Олена olena@example.test failed',
  place: 'index.js:1:2',
}

async function send(body, { deps, headers, method = 'POST' } = {}) {
  const calls = { tokens: [], saved: [], logs: [] }
  const response = await handleLogError(
    new globalThis.Request('http://localhost/log-error', {
      method,
      headers,
      ...(method === 'POST' && {
        body: typeof body === 'string' ? body : JSON.stringify(body),
      }),
    }),
    {
      findUser: async (token) => {
        calls.tokens.push(token)
        return 'user'
      },
      saveError: async (...args) => {
        calls.saved.push(args)
      },
      logFailure: (what) => calls.logs.push(what),
      ...deps,
    },
  )
  return { status: response.status, body: await response.text(), ...calls }
}

test('сервер очищує запис сам, навіть якщо сайт надіслав зайве', async () => {
  const result = await send({ ...valid, email: 'olena@example.test' })
  assert.equal(result.status, 204)
  assert.deepEqual(result.saved[0][0], {
    kind: 'page',
    page: '/student',
    version: 'abc1234',
    message: 'TypeError: … failed (index.js:1:2)',
  })
  assert.equal(result.saved[0][1], null)
})

test('роль із запиту не береться, людину знаходить сервер за входом', async () => {
  const result = await send(
    { ...valid, role: 'admin' },
    { headers: { Authorization: 'Bearer a.b.c' } },
  )
  assert.deepEqual(result.tokens, ['a.b.c'])
  assert.equal(result.saved[0][1], 'user')
  assert.ok(!JSON.stringify(result.saved).includes('admin'))
})

test('ключ сайту замість входу й збій входу не заважають запису', async () => {
  const key = await send(valid, {
    headers: { Authorization: 'Bearer sb_publishable_x' },
  })
  assert.deepEqual([key.status, key.tokens], [204, []])
  const failed = await send(valid, {
    headers: { Authorization: 'Bearer a.b.c' },
    deps: {
      findUser: async () => {
        throw new Error('olena@example.test')
      },
    },
  })
  assert.deepEqual([failed.status, failed.logs], [204, ['auth']])
})

test('чуже, завелике й не POST відхиляється', async () => {
  assert.equal((await send('{')).status, 400)
  assert.equal((await send({ kind: 'x', page: '/' })).status, 400)
  assert.equal((await send('x'.repeat(4001))).status, 413)
  assert.equal((await send(null, { method: 'GET' })).status, 405)
  assert.equal((await send(null, { method: 'OPTIONS' })).status, 204)
})

test('збій бази: у журналі сервера лише назва', async () => {
  const result = await send(valid, {
    deps: {
      saveError: async () => {
        throw new Error('olena@example.test')
      },
    },
  })
  assert.deepEqual([result.status, result.logs], [503, ['database']])
})
