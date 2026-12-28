import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createDatabase, id, inTransaction } from './db.js'

let pg
before(async () => {
  pg = await createDatabase()
})
after(() => pg.close())

const newId = '99999999-0000-4000-8000-000000000001'
const create = `select create_account($1, $2, 'Нова', 'Людина', 7::smallint, null, '@new', 'individual', $3, $4) as result`

async function addUser(server) {
  await server(
    `insert into auth.users (id, email) values ($1, 'new@example.test')`,
    [newId],
  )
}

test('учень із заявки: профіль, дані, викладач і заявка разом', () =>
  inTransaction(pg, async ({ server }) => {
    await addUser(server)
    await server(`update leads set goal = 'НМТ' where id = $1`, [id.lead])
    await pg.exec('set local role service_role')
    const { rows } = await pg.query(create, [
      newId,
      'student',
      id.teacher,
      id.lead,
    ])
    assert.deepEqual(rows[0].result, { result: 'created', lead_status: 'new' })
    const [saved] = await server(
      `select p.role, p.is_active, s.goal, s.teacher_id, s.parental_consent_at = now() as consent,
         l.status, l.student_id
       from profiles p join students s using (id) join leads l on l.student_id = p.id
       where p.id = $1`,
      [newId],
    )
    assert.deepEqual(saved, {
      role: 'student',
      is_active: true,
      goal: 'НМТ',
      teacher_id: id.teacher,
      consent: true,
      status: 'active',
      student_id: newId,
    })
    // Лист не пішов: заявка повертається, а з акаунтом зникає все створене.
    await server(`select release_lead($1, 'new')`, [newId])
    await server(`delete from auth.users where id = $1`, [newId])
    const [lead] = await server(
      `select status, student_id from leads where id = $1`,
      [id.lead],
    )
    assert.deepEqual(lead, { status: 'new', student_id: null })
    assert.deepEqual(
      await server(`select 1 from profiles where id = $1`, [newId]),
      [],
    )
  }))

test('із заявки лише один акаунт, вимкненого викладача не призначити', () =>
  inTransaction(pg, async ({ server }) => {
    await addUser(server)
    const run = async (teacher, lead) =>
      (await server(create, [newId, 'student', teacher, lead]))[0].result.result
    for (const person of [id.disabledTeacher, id.solo, id.admin]) {
      assert.equal(await run(person, id.lead), 'teacher')
    }
    assert.equal(await run(id.teacher, newId), 'lead')
    await server(`update leads set student_id = $1 where id = $2`, [
      id.solo,
      id.lead,
    ])
    assert.equal(await run(id.teacher, id.lead), 'lead')
    assert.deepEqual(
      await server(`select 1 from profiles where id = $1`, [newId]),
      [],
    )
  }))

test('адміністратора функцією не створити', () =>
  inTransaction(pg, async ({ server }) => {
    await addUser(server)
    await assert.rejects(server(create, [newId, 'admin', null, null]))
  }))

test('напряму акаунт не створює ніхто, навіть адміністратор', () =>
  inTransaction(pg, async ({ as }) => {
    for (const who of ['anon', 'solo', 'teacher', 'disabledTeacher', 'admin']) {
      const created = await as(who, create, [newId, 'teacher', null, null])
      assert.equal(created.error, '42501', who)
      const released = await as(who, `select release_lead($1, 'new')`, [newId])
      assert.equal(released.error, '42501', who)
    }
  }))

test('пошту й список викладачів отримує лише адміністратор', () =>
  inTransaction(pg, async ({ as }) => {
    for (const who of ['anon', 'solo', 'teacher', 'disabledTeacher']) {
      for (const sql of [
        'select * from list_teachers()',
        `select * from get_account('${id.solo}')`,
      ]) {
        const result = await as(who, sql)
        assert.equal(result.error, '42501', who)
        assert.deepEqual(result.rows, [])
      }
    }
    const { rows } = await as('admin', `select * from get_account($1)`, [
      id.solo,
    ])
    assert.deepEqual(rows, [{ email: 'solo@example.test', is_pending: true }])
  }))

test('кількість учнів, груп і уроків тижня', () =>
  inTransaction(pg, async ({ as, server }) => {
    const load = async () => {
      const { rows } = await as('admin', 'select * from list_teachers()')
      return rows.find((row) => row.id === id.teacher)
    }
    await server(`delete from lesson_notes`)
    await server(`delete from lessons`)
    const add = (at, status = 'planned') =>
      server(
        `insert into lessons (type, teacher_id, student_id, starts_at, ends_at, status)
         select 'individual', $1, $2, t, t + interval '1 hour', $3::lesson_status
         from (select (date_trunc('week', now() at time zone 'Europe/Kyiv') + $4::interval)
           at time zone 'Europe/Kyiv' as t) x`,
        [id.teacher, id.solo, status, at],
      )
    await add('0 hours') // понеділок, 00:00 за Києвом
    await add('6 days 22 hours') // неділя
    await add('3 days', 'cancelled')
    await add('-2 hours') // минулий тиждень
    await add('7 days') // наступний

    const row = await load()
    // solo, disabledStudent і двоє в групі.
    assert.equal(Number(row.student_count), 4)
    assert.deepEqual(row.group_names, ['НМТ'])
    assert.equal(Number(row.week_lesson_count), 2)

    await server(
      `update group_members set left_at = now() where student_id = $1`,
      [id.hanna],
    )
    assert.equal(Number((await load()).student_count), 3)
    await server(`update groups set is_active = false where id = $1`, [
      id.group,
    ])
    const after = await load()
    assert.equal(Number(after.student_count), 2)
    assert.deepEqual(after.group_names, [])
  }))
