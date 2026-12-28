import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createDatabase, id, inTransaction } from './db.js'

let pg
before(async () => {
  pg = await createDatabase()
})
after(() => pg.close())

const at = (day, time) => `2031-05-${day}T${time}:00+00:00`

/** Урок повз форму. Без student — урок групи. */
const put = async (server, day, from, to, change = {}) => {
  const l = { student: null, type: 'individual', status: 'planned', ...change }
  const [row] = await server(
    `insert into lessons (type, teacher_id, student_id, group_id, starts_at, ends_at, status)
     values ($1, $2, $3, $4, $5, $6, $7) returning id`,
    [
      l.student ? l.type : 'group',
      l.student ? id.otherTeacher : id.teacher,
      l.student,
      l.student ? null : id.group,
      at(day, from),
      at(day, to),
      l.status,
    ],
  )
  return row.id
}
const solo = { student: id.solo }
const join = (as, who = 'admin') =>
  as(who, `select add_group_member($1, $2, true) as result`, [
    id.group,
    id.solo,
  ])
const joined = async (as) => {
  const { rows, message } = await join(as)
  assert.equal(message, undefined)
  assert.equal(rows[0].result, 'added')
}
const refused = async (as, periods) => {
  const { error, detail } = await join(as)
  assert.equal(error, '23P01')
  assert.deepEqual(
    JSON.parse(detail),
    periods.map(([day, from, to]) => ({
      starts_at: at(day, from),
      ends_at: at(day, to),
    })),
  )
}
const state = (server) =>
  server(
    `select s.format, s.teacher_id, s.status,
       (select count(*)::int from group_members m where m.student_id = s.id) as memberships
     from students s where s.id = $1`,
    [id.solo],
  )

test('без накладання й впритул учня додають', () =>
  inTransaction(pg, async ({ as, server }) => {
    await put(server, '05', '13:00', '14:00')
    await put(server, '05', '12:00', '13:00', solo)
    await put(server, '05', '14:00', '15:00', solo)
    await put(server, '06', '13:00', '14:00', solo)
    await joined(as)
  }))

test('повне й часткове накладання, пробний урок', async () => {
  for (const [from, to, type] of [
    ['13:00', '14:00', 'individual'],
    ['12:30', '13:01', 'individual'],
    ['13:59', '15:00', 'individual'],
    ['13:15', '13:45', 'trial'],
    ['12:00', '15:00', 'trial'],
  ]) {
    await inTransaction(pg, async ({ as, server }) => {
      await put(server, '05', '13:00', '14:00')
      await server(`delete from lessons where student_id = $1`, [id.solo])
      await put(server, '05', from, to, { ...solo, type })
      await refused(as, [['05', from, to]])
    })
  }
})

test('серія: названо всі дати, учень лишається таким, як був', () =>
  inTransaction(pg, async ({ as, server }) => {
    const { rows } = await as(
      'teacher',
      `select create_lesson_series(3, null, $1, $2, null, null, null, null, $3) as result`,
      [at('05', '13:00'), at('05', '14:00'), id.group],
    )
    assert.equal(rows[0].result.result, 'saved')
    await put(server, '19', '13:30', '14:30', solo)
    await put(server, '05', '13:00', '14:00', solo)
    await put(server, '12', '18:00', '19:00', solo)
    const before = await state(server)
    assert.equal(before[0].format, 'individual')
    assert.equal(before[0].teacher_id, id.teacher)
    await refused(as, [
      ['05', '13:00', '14:00'],
      ['19', '13:30', '14:30'],
    ])
    assert.deepEqual(await state(server), before)
    const lessons = await server(
      `select distinct status from lessons where starts_at >= '2031-01-01'`,
    )
    assert.deepEqual(lessons, [{ status: 'planned' }], 'уроків не змінено')
  }))

test('скасовані й минулі уроки не заважають', () =>
  inTransaction(pg, async ({ as, server }) => {
    const own = await put(server, '05', '13:00', '14:00', solo)
    await put(server, '05', '13:00', '14:00')
    await put(server, '06', '13:00', '14:00', solo)
    await put(server, '06', '13:00', '14:00', { status: 'cancelled' })
    await refused(as, [['05', '13:00', '14:00']])
    await server(`update lessons set status = 'cancelled' where id = $1`, [own])
    // Обидва заплановані, але вже минули.
    await server(`insert into lessons (type, teacher_id, student_id, group_id, starts_at, ends_at)
      values ('individual', '${id.otherTeacher}', '${id.solo}', null, '2020-01-01 10:00Z', '2020-01-01 11:00Z'),
             ('group', '${id.teacher}', null, '${id.group}', '2020-01-01 10:00Z', '2020-01-01 11:00Z')`)
    await joined(as)
  }))

test('прямий запис, повернення й перехід між групами теж перевіряються', () =>
  inTransaction(pg, async ({ as, server }) => {
    await as('admin', `select remove_group_member($1, $2)`, [
      id.group,
      id.hanna,
    ])
    await put(server, '05', '13:00', '14:00')
    await put(server, '05', '13:00', '14:00', { student: id.hanna })
    const add = `insert into group_members (group_id, student_id) values ($1, $2)`
    const direct = await as('admin', add, [id.group, id.hanna])
    assert.equal(direct.error, '23P01')
    const back = await as(
      'admin',
      `update group_members set left_at = null where student_id = $1`,
      [id.hanna],
    )
    assert.equal(back.error, '23P01')
    assert.equal(
      (await as('admin', add, [id.otherGroup, id.hanna])).changed,
      1,
      'в іншої групи цей час вільний',
    )
    const move = await as(
      'admin',
      `update group_members set group_id = $1 where student_id = $2 and left_at is null`,
      [id.group, id.hanna],
    )
    assert.equal(move.error, '23P01')
    // Вийти можна завжди.
    const leave = await as(
      'admin',
      `select remove_group_member($1, $2) as result`,
      [id.otherGroup, id.hanna],
    )
    assert.equal(leave.rows[0].result, true)
  }))

test('стороннім помилка про уроки нічого не розповідає', () =>
  inTransaction(pg, async ({ as, server }) => {
    await put(server, '05', '13:00', '14:00')
    await put(server, '05', '13:00', '14:00', solo)
    await server(
      `update students set format = 'group', teacher_id = null where id = $1`,
      [id.solo],
    )
    for (const who of ['teacher', 'otherTeacher', 'hanna']) {
      assert.equal((await join(as, who)).rows[0].result, 'missing', who)
      const direct = await as(
        who,
        `insert into group_members (group_id, student_id) values ($1, $2)`,
        [id.group, id.solo],
      )
      // Відмовляють правила доступу або перевірка формату, але не накладання.
      assert.ok(['42501', '23514'].includes(direct.error), who)
      assert.equal(direct.detail, undefined, who)
    }
  }))

test('save_lesson: старому сайту — текст, новому — обʼєкт', () =>
  inTransaction(pg, async ({ as, server }) => {
    // Саме так, за назвами полів, функцію викликає API.
    const names =
      'p_id p_type p_student_id p_starts_at p_ends_at p_status p_lesson_url p_topic p_preparation p_note'
    const save = async (isNew, change = {}) => {
      const l = { day: '05', student: id.solo, type: 'individual', ...change }
      const params = [
        null,
        l.type,
        l.student,
        at(l.day, '13:00'),
        at(l.day, '14:00'),
        'planned',
        null,
        null,
        null,
        null,
      ]
      const args = names.split(' ').map((name, i) => `${name} => $${i + 1}`)
      if (isNew) args.push('p_group_id => null')
      const { rows, message } = await as(
        'teacher',
        `select save_lesson(${args.join(', ')}) as result`,
        params,
      )
      assert.equal(message, undefined)
      return rows[0].result
    }
    await server(`delete from lessons where type = 'trial'`)
    assert.equal(await save(false), 'saved')
    assert.deepEqual(await save(true, { day: '06' }), { result: 'saved' })
    assert.equal(
      await save(false, { day: '07', type: 'trial' }),
      'saved',
      'пробний',
    )
    for (const [change, result] of [
      [{}, 'teacher_busy'],
      [{ day: '08', student: id.otherSolo }, 'student'],
      [{ day: '08', type: 'trial' }, 'trial'],
    ]) {
      assert.equal(await save(false, change), result)
      assert.deepEqual(await save(true, change), { result })
    }
    await put(server, '09', '13:00', '14:00', solo)
    assert.equal(await save(false, { day: '09' }), 'student_busy')
    const lessons = await server(
      `select 1 from lessons where starts_at >= '2031-01-01'`,
    )
    assert.equal(lessons.length, 4, 'кожен урок збережено один раз')
  }))
