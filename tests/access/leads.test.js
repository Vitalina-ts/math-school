import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createDatabase, id, inTransaction } from './db.js'

let pg
before(async () => {
  pg = await createDatabase()
})
after(() => pg.close())

const newId = (n) => `99999999-0000-4000-8000-${String(n).padStart(12, '0')}`
const call = `select create_lead($1, $2, 'Нова', 7::smallint, 'НМТ', 'group', '+380 00 000 00 00', null, null) as result`

test('заявка записується як нова, згода має час сервера', () =>
  inTransaction(pg, async ({ server }) => {
    assert.deepEqual(await server(call, [newId(1), 'a']), [
      { result: 'created' },
    ])
    const [lead] = await server(
      `select name, grade, status, admin_comment, consent_at = now() as now from leads where id = $1`,
      [newId(1)],
    )
    assert.deepEqual(lead, {
      name: 'Нова',
      grade: 7,
      status: 'new',
      admin_comment: null,
      now: true,
    })
  }))

test('повтор із тим самим id не створює другої заявки', () =>
  inTransaction(pg, async ({ server }) => {
    for (let i = 0; i < 7; i++) {
      const [{ result }] = await server(call, [newId(1), 'a'])
      assert.equal(result, 'created')
    }
    const rows = await server(`select 1 from leads where name = 'Нова'`)
    assert.equal(rows.length, 1)
    // Повтори не витрачають ліміт.
    const attempts = await server(`select 1 from private.lead_attempts`)
    assert.equal(attempts.length, 1)
  }))

test('чужу заявку повтором не змінити', () =>
  inTransaction(pg, async ({ server }) => {
    await server(call, [id.lead, 'a'])
    const [lead] = await server(`select name from leads where id = $1`, [
      id.lead,
    ])
    assert.equal(lead.name, 'Заявник')
  }))

test('не більше 5 заявок на годину з однієї адреси', () =>
  inTransaction(pg, async ({ server }) => {
    const send = async (n, ip) => (await server(call, [newId(n), ip]))[0].result
    for (let n = 1; n <= 5; n++) assert.equal(await send(n, 'a'), 'created')
    assert.equal(await send(6, 'a'), 'limited')
    assert.equal(await send(7, 'b'), 'created')
    const rows = await server(`select 1 from leads where name = 'Нова'`)
    assert.equal(rows.length, 6)

    await server(
      `update private.lead_attempts set created_at = now() - interval '61 minutes'`,
    )
    assert.equal(await send(8, 'a'), 'created')
    // Старі відбитки адрес стираються.
    const attempts = await server(`select 1 from private.lead_attempts`)
    assert.equal(attempts.length, 1)
  }))

test('повз серверну функцію заявку не створити й адрес не прочитати', () =>
  inTransaction(pg, async ({ as }) => {
    for (const who of ['anon', 'solo', 'teacher', 'admin']) {
      assert.equal((await as(who, call, [newId(1), 'a'])).error, '42501')
      assert.equal(
        (await as(who, `select * from private.lead_attempts`)).error,
        '42501',
      )
    }
  }))

test('серверний ключ може викликати функцію, але не читати адреси', () =>
  inTransaction(pg, async () => {
    await pg.exec('set local role service_role')
    const { rows } = await pg.query(call, [newId(1), 'a'])
    assert.equal(rows[0].result, 'created')
    await assert.rejects(pg.query('select * from private.lead_attempts'))
  }))
