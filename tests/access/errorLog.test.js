import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createDatabase, id, inTransaction } from './db.js'

const DENIED = '42501'

let pg
before(async () => {
  pg = await createDatabase()
})
after(() => pg.close())

const call = `select log_error($1, $2, 'page', $3, 'abc1234', $4) as result`

const check = (name, run) =>
  test(name, () =>
    inTransaction(pg, async (db) => {
      await db.server('delete from error_log')
      await run({
        ...db,
        log: async ({
          ip = 'a',
          who = null,
          page = '/admin/groups',
          message = 'TypeError: failed',
        } = {}) =>
          (await db.server(call, [ip, who && id[who], page, message]))[0]
            .result,
      })
    }),
  )

check('роль записує база, номера людини в журналі немає', async (db) => {
  assert.equal(await db.log({ who: 'solo' }), 'logged')
  assert.equal(await db.log({ who: 'teacher' }), 'logged')
  assert.equal(await db.log(), 'logged')
  const rows = await db.server('select * from error_log order by role')
  assert.deepEqual(
    new Set(rows.map(({ role }) => role)),
    new Set(['student', 'teacher', null]),
  )
  assert.deepEqual(Object.keys(rows[0]).sort(), [
    'count',
    'day',
    'first_at',
    'id',
    'kind',
    'last_at',
    'message',
    'page',
    'role',
    'version',
  ])
  assert.ok(!JSON.stringify(rows).includes(id.solo))
})

check('однакові помилки за день — один рядок із лічильником', async (db) => {
  for (let i = 0; i < 5; i++) await db.log({ ip: `ip${i}` })
  await db.log({ message: 'RangeError: failed' })
  const rows = await db.server(
    'select message, count from error_log order by count desc',
  )
  assert.deepEqual(rows, [
    { message: 'TypeError: failed', count: 5 },
    { message: 'RangeError: failed', count: 1 },
  ])
})

check('з однієї адреси — не більше 60 записів на годину', async (db) => {
  for (let i = 0; i < 60; i++) assert.equal(await db.log(), 'logged')
  assert.equal(await db.log(), 'limited')
  assert.equal(await db.log({ ip: 'b' }), 'logged')
  const [{ count }] = await db.server('select count from error_log')
  assert.equal(count, 61)

  await db.server(
    `update private.error_quota set started_at = now() - interval '61 minutes'`,
  )
  assert.equal(await db.log(), 'logged')
})

check('за день — не більше 200 різних помилок', async (db) => {
  await db.server(`insert into error_log (kind, page, version, message)
    select 'page', '/', 'dev', 'n' || n from generate_series(1, 199) n`)
  assert.equal(await db.log(), 'logged')
  assert.equal(await db.log({ message: 'Error: new' }), 'full')
  // Уже відома помилка рахується далі.
  assert.equal(await db.log(), 'logged')
  const [{ rows }] = await db.server(
    'select count(*)::int as rows from error_log',
  )
  assert.equal(rows, 200)
})

check('записи старші за 30 днів видаляються', async (db) => {
  await db.server(`insert into error_log (kind, page, version, message, last_at) values
    ('page', '/', 'dev', 'old', now() - interval '31 days'),
    ('page', '/', 'dev', 'recent', now() - interval '29 days')`)
  await db.log()
  const rows = await db.server('select message from error_log')
  assert.deepEqual(
    new Set(rows.map(({ message }) => message)),
    new Set(['recent', 'TypeError: failed']),
  )
})

check('читає журнал лише адміністратор', async (db) => {
  await db.log({ who: 'solo' })
  const read = async (who) => db.as(who, 'select message from error_log')
  assert.equal((await read('admin')).rows.length, 1)
  for (const who of ['teacher', 'solo', 'hanna', 'disabledTeacher'])
    assert.deepEqual((await read(who)).rows, [], who)
  assert.equal((await read('anon')).error, DENIED)
})

check('із браузера не записати, не змінити й не стерти', async (db) => {
  await db.log()
  for (const who of ['anon', 'solo', 'teacher', 'admin'])
    for (const sql of [
      `insert into error_log (kind, page, version, message) values ('page', '/', 'dev', 'x')`,
      `update error_log set message = 'x'`,
      'delete from error_log',
      `select log_error('a', null, 'page', '/', 'dev', 'x')`,
      'select private.delete_old_errors()',
      'select * from private.error_quota',
    ])
      assert.equal((await db.as(who, sql)).error, DENIED, `${who}: ${sql}`)
})

check('сервер може лише дописати через функцію', async (db) => {
  await db.server('set local role service_role')
  await pg.query(call, ['a', null, '/', 'Error: failed'])
  await assert.rejects(pg.query('select * from public.error_log'), {
    code: DENIED,
  })
  await pg.exec('rollback; begin')
})
