import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createDatabase, id, inTransaction } from './db.js'

let pg
before(async () => {
  pg = await createDatabase()
})
after(() => pg?.close())

const DENIED = '42501'
const OVERLAP = '23P01'
const CHECK = '23514'

const check = (name, run) => test(name, () => inTransaction(pg, run))
const save = (as, who, hours, teacher = null) =>
  as(who, 'select save_working_hours($1, $2) as saved', [
    JSON.stringify(
      hours.map(([weekday, starts_at, ends_at]) => ({
        weekday,
        starts_at,
        ends_at,
      })),
    ),
    teacher,
  ])
const week = async (server, teacher) =>
  (
    await server(
      `select weekday, starts_at::text, ends_at::text from working_hours
       where teacher_id = $1 order by weekday, starts_at`,
      [teacher],
    )
  ).map((row) => Object.values(row).join(' '))

check('викладач замінює свій тиждень, чужий лишається', async (t) => {
  const other = await week(t.server, id.otherTeacher)
  // Чужий p_teacher_id не діє.
  const result = await save(
    t.as,
    'teacher',
    [
      [2, '09:00', '12:00'],
      [2, '12:00', '24:00'],
    ],
    id.otherTeacher,
  )
  assert.equal(result.rows[0]?.saved, true, result.message)
  assert.deepEqual(await week(t.server, id.teacher), [
    '2 09:00:00 12:00:00',
    '2 12:00:00 24:00:00',
  ])
  assert.deepEqual(await week(t.server, id.otherTeacher), other)

  assert.equal((await save(t.as, 'teacher', [])).rows[0].saved, true)
  assert.deepEqual(await week(t.server, id.teacher), [])
})

check(
  'проміжки не накладаються, а невдале збереження нічого не змінює',
  async (t) => {
    const before = await week(t.server, id.teacher)
    for (const [hours, error] of [
      [
        [
          [1, '09:00', '12:00'],
          [1, '11:59', '13:00'],
        ],
        OVERLAP,
      ],
      [[[1, '12:00', '12:00']], CHECK],
      [[[1, '18:00', '09:00']], CHECK],
      [[[8, '09:00', '12:00']], CHECK],
    ]) {
      assert.equal((await save(t.as, 'teacher', hours)).error, error)
    }
    assert.deepEqual(await week(t.server, id.teacher), before)
  },
)

check(
  'адміністратор змінює години будь-якого викладача, але лише викладача',
  async (t) => {
    const hours = [[5, '10:00', '11:00']]
    for (const teacher of [id.teacher, id.disabledTeacher]) {
      const result = await save(t.as, 'admin', hours, teacher)
      assert.equal(result.rows[0]?.saved, true, result.message)
      assert.deepEqual(await week(t.server, teacher), ['5 10:00:00 11:00:00'])
    }
    for (const person of [id.solo, id.admin, null]) {
      assert.equal(
        (await save(t.as, 'admin', hours, person)).rows[0].saved,
        false,
      )
    }
  },
)

check(
  'учень, вимкнений викладач і відвідувач нічого не змінюють',
  async (t) => {
    const snapshot = () =>
      t.server(
        'select id from working_hours union all select id from time_off order by 1',
      )
    const before = await snapshot()
    for (const who of ['solo', 'hanna', 'disabledStudent', 'disabledTeacher']) {
      assert.equal(
        (await save(t.as, who, [[1, '09:00', '10:00']], id.teacher)).rows[0]
          .saved,
        false,
      )
      for (const table of ['working_hours', 'time_off']) {
        assert.equal((await t.as(who, `delete from ${table}`)).changed, 0)
      }
      assert.equal(
        (
          await t.as(
            who,
            `insert into time_off (teacher_id, starts_on, ends_on) values ($1, '2027-01-01', '2027-01-02')`,
            [id[who]],
          )
        ).error,
        DENIED,
      )
    }
    assert.equal((await save(t.as, 'anon', [])).error, DENIED)
    assert.deepEqual(await snapshot(), before)
  },
)

check(
  'чужих годин і відпустки викладач не змінює прямим запитом',
  async (t) => {
    for (const [sql, params] of [
      [
        `insert into working_hours (teacher_id, weekday, starts_at, ends_at) values ($1, 6, '09:00', '10:00')`,
        [id.otherTeacher],
      ],
      [
        `insert into time_off (teacher_id, starts_on, ends_on) values ($1, '2027-01-01', '2027-01-02')`,
        [id.otherTeacher],
      ],
      [`update working_hours set starts_at = '09:00'`],
      [`update time_off set ends_on = '2028-01-01'`],
    ]) {
      assert.equal((await t.as('teacher', sql, params)).error, DENIED, sql)
    }
    const removed = await t.as(
      'teacher',
      'delete from time_off where id = $1',
      [id.otherTeacherOff],
    )
    assert.equal(removed.changed, 0)
  },
)

check(
  'відпустка: додати, накласти, видалити; уроки не змінюються',
  async (t) => {
    const lessons = () => t.server('select * from lessons order by id')
    const before = await lessons()
    const add = (from, to) =>
      t.as(
        'teacher',
        'insert into time_off (teacher_id, starts_on, ends_on) values ($1, $2, $3)',
        [id.teacher, from, to],
      )
    assert.equal((await add('2020-01-01', '2030-01-01')).error, OVERLAP)
    assert.equal((await add('2027-08-14', '2027-08-20')).error, OVERLAP)
    assert.equal((await add('2027-09-02', '2027-09-01')).error, CHECK)
    assert.equal((await add('2027-08-15', '2027-08-15')).changed, 1)
    assert.equal(
      (
        await t.as('teacher', 'delete from time_off where id = $1', [
          id.teacherOff,
        ])
      ).changed,
      1,
    )
    await save(t.as, 'teacher', [[7, '09:00', '10:00']])
    assert.deepEqual(await lessons(), before)
  },
)
