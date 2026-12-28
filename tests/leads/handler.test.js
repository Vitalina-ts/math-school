import assert from 'node:assert/strict'
import { test } from 'node:test'
import { handleCreateLead } from '../../supabase/functions/create-lead/handler.ts'

const valid = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Заявник',
  phone: '+380 00 000 00 00',
  consent: true,
  turnstileToken: 'token',
}

async function send(body, { deps, headers, method = 'POST' } = {}) {
  const calls = { verified: [], saved: [], logs: [] }
  const response = await handleCreateLead(
    new globalThis.Request('http://localhost/create-lead', {
      method,
      headers,
      ...(method === 'POST' && {
        body: typeof body === 'string' ? body : JSON.stringify(body),
      }),
    }),
    {
      verifyHuman: async (...args) => {
        calls.verified.push(args)
        return true
      },
      saveLead: async (...args) => {
        calls.saved.push(args)
        return 'created'
      },
      logFailure: (what) => calls.logs.push(what),
      ...deps,
    },
  )
  const text = await response.text()
  return { status: response.status, body: text && JSON.parse(text), ...calls }
}

test('правильна заявка записується, відповідь не містить її даних', async () => {
  const result = await send(valid)
  assert.equal(result.status, 200)
  assert.deepEqual(result.body, { ok: true })
  assert.equal(result.saved.length, 1)
  assert.equal(result.saved[0][0].name, 'Заявник')
  assert.equal('turnstileToken' in result.saved[0][0], false)
})

test('без Turnstile заявка відхиляється', async () => {
  for (const turnstileToken of [undefined, '', 7, 'x'.repeat(2049)]) {
    const result = await send({ ...valid, turnstileToken })
    assert.equal(result.status, 403)
    assert.equal(result.verified.length + result.saved.length, 0)
  }
  const refused = await send(valid, {
    deps: { verifyHuman: async () => false },
  })
  assert.equal(refused.status, 403)
  assert.equal(refused.saved.length, 0)
})

test('без згоди або контакту заявка не доходить до бази', async () => {
  for (const change of [{ consent: false }, { phone: '' }]) {
    const result = await send({ ...valid, ...change })
    assert.equal(result.status, 400)
    assert.equal(result.verified.length + result.saved.length, 0)
  }
})

test('зіпсований або завеликий запит', async () => {
  assert.equal((await send('{')).status, 400)
  assert.equal((await send('null')).status, 400)
  const large = await send({ ...valid, comment: 'x'.repeat(20_000) })
  assert.equal(large.status, 413)
  assert.equal((await send(null, { method: 'GET' })).status, 405)
  assert.equal((await send(null, { method: 'OPTIONS' })).status, 200)
})

test('забагато заявок', async () => {
  const result = await send(valid, {
    deps: { saveLead: async () => 'limited' },
  })
  assert.equal(result.status, 429)
})

test('збій: заявка не приймається, у журналі немає даних людини', async () => {
  const fail = async () => {
    throw new Error(`${valid.name} ${valid.phone}`)
  }
  for (const [deps, what] of [
    [{ verifyHuman: fail }, 'turnstile'],
    [{ saveLead: fail }, 'database'],
  ]) {
    const result = await send(valid, { deps })
    assert.equal(result.status, 503)
    assert.deepEqual(result.body, { error: 'unavailable' })
    assert.deepEqual(result.logs, [what])
  }
})

test('адреса Cloudflare важливіша за ту, яку може підставити відвідувач', async () => {
  const headers = {
    'cf-connecting-ip': '192.0.2.1',
    'x-forwarded-for': '198.51.100.9, 192.0.2.1',
  }
  const result = await send(valid, { headers })
  assert.equal(result.saved[0][1], '192.0.2.1')
  assert.equal(result.verified[0][1], '192.0.2.1')
})
