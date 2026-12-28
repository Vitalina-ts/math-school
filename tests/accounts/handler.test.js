import assert from 'node:assert/strict'
import { test } from 'node:test'
import { handleInviteUser } from '../../supabase/functions/invite-user/handler.ts'

const uid = '11111111-1111-4111-8111-111111111111'
const teacher = {
  role: 'teacher',
  firstName: 'Олена',
  lastName: 'Тестова',
  email: 'new@example.test',
}
const student = {
  ...teacher,
  role: 'student',
  grade: '7',
  telegram: '@nick',
  format: 'group',
  consent: true,
}

async function send(body, deps = {}, token = 'token') {
  const calls = []
  const log =
    (name, result) =>
    async (...args) => {
      calls.push([name, ...args])
      return deps[name] ? deps[name](...args) : result
    }
  const response = await handleInviteUser(
    new globalThis.Request('http://localhost/invite-user', {
      method: 'POST',
      headers: token ? { authorization: `Bearer ${token}` } : {},
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
    {
      isAdmin: async () => (deps.isAdmin ? deps.isAdmin() : true),
      createUser: log('createUser', uid),
      saveAccount: log('saveAccount', { result: 'created', leadStatus: 'new' }),
      sendInvite: log('sendInvite', 'sent'),
      discardAccount: log('discardAccount'),
      findInvited: log('findInvited', { email: teacher.email, pending: true }),
      logFailure: (what) => calls.push(['log', what]),
    },
  )
  return {
    status: response.status,
    body: await response.json(),
    calls,
    names: calls.map(([name]) => name),
  }
}
const invite = (account, deps, token) =>
  send({ action: 'invite', account }, deps, token)
const fail = () => {
  throw new Error('збій')
}

test('адміністратор запрошує: спершу дані, потім лист', async () => {
  for (const account of [teacher, student]) {
    const result = await invite(account)
    assert.equal(result.status, 200)
    assert.deepEqual(result.body, { ok: true })
    assert.deepEqual(result.names, ['createUser', 'saveAccount', 'sendInvite'])
  }
})

test('не адміністратор і людина без входу нічого не створюють', async () => {
  const cases = [
    [() => false, 'token', 403],
    [() => null, 'token', 401],
    [() => true, null, 401],
  ]
  for (const [isAdmin, token, status] of cases) {
    for (const body of [
      { action: 'invite', account: teacher },
      { action: 'resend', id: uid },
      'не json',
    ]) {
      const result = await send(body, { isAdmin }, token)
      assert.equal(result.status, status)
      assert.deepEqual(result.calls, [])
    }
  }
})

test('роль admin і будь-яка інша відхиляється', async () => {
  for (const role of ['admin', 'owner', '', undefined, ['teacher']]) {
    const result = await invite({ ...teacher, role })
    assert.equal(result.status, 400)
    assert.deepEqual(result.calls, [])
  }
})

test('зайнята пошта: чужий акаунт не чіпаємо', async () => {
  const result = await invite(teacher, { createUser: () => null })
  assert.equal(result.status, 409)
  assert.deepEqual(result.body, { error: 'email' })
  assert.deepEqual(result.names, ['createUser'])
})

test('будь-який невдалий крок прибирає створене', async () => {
  const cases = [
    [{ saveAccount: fail }, 503, null],
    [{ saveAccount: () => ({ result: 'lead', leadStatus: null }) }, 409, null],
    [{ sendInvite: fail }, 503, 'new'],
    [{ sendInvite: () => 'limited' }, 429, 'new'],
  ]
  for (const [deps, status, leadStatus] of cases) {
    const result = await invite(student, deps)
    assert.equal(result.status, status)
    assert.deepEqual(
      result.calls.find(([name]) => name === 'discardAccount'),
      ['discardAccount', uid, leadStatus],
    )
  }
})

test('якщо прибрати не вдалося, адміністратор про це дізнається', async () => {
  const result = await invite(student, {
    sendInvite: fail,
    discardAccount: fail,
  })
  assert.equal(result.status, 500)
  assert.deepEqual(result.body, { error: 'cleanup' })
})

test('у журнал не потрапляють імена й пошта', async () => {
  const { calls } = await invite(student, {
    sendInvite: fail,
    discardAccount: fail,
  })
  const logs = JSON.stringify(calls.filter(([name]) => name === 'log'))
  assert.doesNotMatch(logs, /Олена|Тестова|example|nick/)
})

test('повторний лист лише тому, хто ще не увійшов', async () => {
  const resend = (deps, id = uid) => send({ action: 'resend', id }, deps)
  assert.equal((await resend()).status, 200)
  const active = await resend({
    findInvited: () => ({ email: 'a@example.test', pending: false }),
  })
  assert.equal(active.status, 409)
  const missing = await resend({ findInvited: () => null })
  assert.equal(missing.status, 404)
  assert.equal((await resend({}, 'x')).status, 400)
  for (const { names } of [active, missing]) {
    assert.equal(names.includes('sendInvite'), false)
  }
})
