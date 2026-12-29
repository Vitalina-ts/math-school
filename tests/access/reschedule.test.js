import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createDatabase, id, inTransaction } from './db.js'

const DENIED = '42501'

let db
before(async () => {
  db = await createDatabase()
})
after(() => db?.close())

const names = Object.fromEntries(
  Object.entries(id).map(([name, value]) => [value, name]),
)

/*
 * Урок solo — через три дні о 12:00 за Києвом, викладач працює щодня 10–18.
 * at(4, '15:00') — момент через чотири дні.
 */
const check = (name, run) =>
  test(name, () =>
    inTransaction(db, async ({ as, server }) => {
      const at = async (days, time) => {
        const [row] = await server(
          `select (((now() at time zone 'Europe/Kyiv')::date + $1::int + $2::time)
            at time zone 'Europe/Kyiv') as at`,
          [days, time],
        )
        return row.at.toISOString()
      }
      /** Кінець дії: у справжній базі це commit. */
      const commit = async () => {
        await server('set constraints all immediate')
        await server('set constraints all deferred')
      }
      const call = async (who, sql, params) => {
        const { rows, error, message } = await as(who, sql, params)
        assert.equal(error, undefined, message)
        await commit()
        return Object.values(rows[0])[0]
      }
      const t = {
        as,
        server,
        at,
        commit,
        slots: (who, lesson = id.soloLesson) =>
          call(who, 'select reschedule_slots($1)', [lesson]),
        ask: (who, start, { lesson = id.soloLesson, reason, to } = {}) =>
          call(who, 'select ask_reschedule($1, $2, $3, $4)', [
            lesson,
            start,
            reason ?? null,
            to ?? null,
          ]),
        answer: (who, request, accept) =>
          call(who, 'select answer_reschedule($1, $2)', [request, accept]),
        withdraw: (who, request) =>
          call(who, 'select withdraw_reschedule($1)', [request]),
        last: async () =>
          (
            await server(
              `select * from reschedule_requests
               order by (status = 'pending') desc, answered_at desc nulls last limit 1`,
            )
          )[0],
        lesson: async (lesson = id.soloLesson) =>
          (await server('select * from lessons where id = $1', [lesson]))[0],
        news: async () => {
          const rows = await server(
            'select user_id, kind from notifications where read_at is null',
          )
          await server('update notifications set read_at = now()')
          return rows
            .map(({ user_id, kind }) => `${names[user_id]} ${kind}`)
            .sort()
        },
      }
      await server('delete from working_hours')
      await server('delete from time_off')
      await server(
        `insert into working_hours (teacher_id, weekday, starts_at, ends_at)
         select $1, d, '10:00', '18:00' from generate_series(1, 7) d`,
        [id.teacher],
      )
      const start = await at(3, '12:00')
      await server(
        `update lessons set starts_at = $2, ends_at = $2::timestamptz + interval '1 hour'
         where id = $1`,
        [id.soloLesson, start],
      )
      await server(`update lessons set status = 'cancelled' where id = $1`, [
        id.groupLesson,
      ])
      await commit()
      await server('delete from reschedule_requests')
      await server('delete from notifications')
      await run(t)
    }),
  )

const addLesson = (t, { teacher, student = null, group = null, start }) =>
  t.server(
    `insert into lessons (type, teacher_id, student_id, group_id, starts_at, ends_at)
     values ($1, $2, $3, $4, $5, $5::timestamptz + interval '1 hour')`,
    [group ? 'group' : 'individual', teacher, student, group, start],
  )
const sameTime = (actual, expected) =>
  assert.equal(new Date(actual).toISOString(), expected)

check('вільний час: лише в робочі години, без відпустки', async (t) => {
  await t.server(
    `insert into time_off (teacher_id, starts_on, ends_on)
     select $1, d, d from (select (now() at time zone 'Europe/Kyiv')::date + 5 as d) x`,
    [id.teacher],
  )
  const { result, slots } = await t.slots('solo')
  assert.equal(result, 'ok')
  const free = new Set(slots.map((slot) => new Date(slot).toISOString()))
  const has = async (...when) => free.has(await t.at(...when))
  assert.ok(await has(4, '10:00'))
  assert.ok(await has(4, '16:30'))
  assert.ok(await has(4, '17:00'))
  assert.ok(!(await has(4, '17:30')), 'урок закінчився б після роботи')
  assert.ok(!(await has(4, '09:30')))
  assert.ok(!(await has(5, '12:00')), 'відпустка')
  assert.ok(!(await has(3, '12:00')), 'теперішній час')
  assert.ok(await has(3, '12:30'), 'власний старий час не заважає')
  assert.ok(!(await has(31, '12:00')), 'далі за 30 днів')
  assert.ok(
    slots.every((slot) => Date.parse(slot) > Date.now() + 11.9 * 3_600_000),
  )
})

check('вільний час: проміжки впритул — один', async (t) => {
  await t.server('delete from working_hours')
  await t.server(
    `insert into working_hours (teacher_id, weekday, starts_at, ends_at)
     select $1, d, f, e from generate_series(1, 7) d,
       (values ('10:00'::time, '10:30'::time), ('10:30', '11:00'), ('23:00', '24:00')) h (f, e)`,
    [id.teacher],
  )
  const { slots } = await t.slots('solo')
  const from = Date.parse(await t.at(4, '00:00'))
  const free = slots
    .map((slot) => new Date(slot).toISOString())
    .filter(
      (slot) =>
        Date.parse(slot) >= from && Date.parse(slot) < from + 86_400_000,
    )
  assert.deepEqual(free, [await t.at(4, '10:00'), await t.at(4, '23:00')])
})

check('вільний час: без уроків викладача, учня і його групи', async (t) => {
  await addLesson(t, {
    teacher: id.teacher,
    student: id.disabledStudent,
    start: await t.at(4, '12:00'),
  })
  await addLesson(t, {
    teacher: id.otherTeacher,
    student: id.solo,
    start: await t.at(4, '15:00'),
  })
  const answer = await t.slots('solo')
  const free = new Set(answer.slots.map((s) => new Date(s).toISOString()))
  for (const [time, expected] of [
    ['11:00', true],
    ['11:30', false],
    ['12:30', false],
    ['13:00', true],
    ['14:00', true],
    ['14:30', false],
    ['16:00', true],
  ]) {
    assert.equal(free.has(await t.at(4, time)), expected, time)
  }
  // Лише моменти: жодних імен, уроків чи робочих годин.
  assert.deepEqual(Object.keys(answer).sort(), ['result', 'slots'])
  assert.ok(answer.slots.every((slot) => typeof slot === 'string'))
})

check('викладач не задав робочих годин', async (t) => {
  await t.server('delete from working_hours')
  assert.deepEqual(await t.slots('solo'), { result: 'no_hours' })
  assert.equal(await t.ask('solo', await t.at(4, '12:00')), 'busy')
})

check('чужий, груповий, пробний і минулий урок не переносять', async (t) => {
  const start = await t.at(4, '12:00')
  const refused = async (who, lesson) => {
    assert.deepEqual(await t.slots(who, lesson), { result: 'missing' })
    assert.equal(await t.ask(who, start, { lesson }), 'missing')
  }
  await refused('otherSolo', id.soloLesson)
  await refused('hanna', id.soloLesson)
  await refused('otherTeacher', id.soloLesson)
  await refused('disabledStudent', id.soloLesson)
  await refused('admin', id.soloLesson)
  await t.server(`update lessons set status = 'planned' where id = $1`, [
    id.groupLesson,
  ])
  await refused('hanna', id.groupLesson)
  await refused('teacher', id.groupLesson)
  await t.server(`update lessons set type = 'trial' where id = $1`, [
    id.soloLesson,
  ])
  await refused('solo', id.soloLesson)
  await t.server(
    `update lessons set type = 'individual', status = 'done' where id = $1`,
    [id.soloLesson],
  )
  await refused('solo', id.soloLesson)
  assert.equal(await t.last(), undefined)
})

check('без входу функцій немає, а таблицю напряму не змінити', async (t) => {
  for (const sql of [
    `select reschedule_slots('${id.soloLesson}')`,
    `select ask_reschedule('${id.soloLesson}', now())`,
    `select answer_reschedule('${id.soloMove}', true)`,
    `select withdraw_reschedule('${id.soloMove}')`,
  ]) {
    assert.equal((await t.as('anon', sql)).error, DENIED, sql)
  }
  await t.ask('solo', await t.at(4, '15:00'))
  for (const who of ['solo', 'teacher', 'admin']) {
    for (const sql of [
      `update reschedule_requests set status = 'accepted'`,
      'delete from reschedule_requests',
      `insert into reschedule_requests (lesson_id) values ('${id.soloLesson}')`,
      `select private.free_starts(l) from lessons l`,
      `select private.expire_reschedules()`,
    ]) {
      assert.equal((await t.as(who, sql)).error, DENIED, `${who}: ${sql}`)
    }
  }
})

check('учень просить, викладач погоджує: урок той самий', async (t) => {
  const old = await t.lesson()
  const start = await t.at(4, '15:00')
  assert.equal(await t.ask('solo', start, { reason: '  Змагання ' }), 'saved')
  sameTime((await t.lesson()).starts_at, old.starts_at.toISOString())
  const request = await t.last()
  assert.equal(request.reason, 'Змагання')
  assert.equal(request.status, 'pending')
  assert.deepEqual(await t.news(), ['teacher reschedule_asked'])
  assert.equal(await t.ask('teacher', start), 'pending')

  const [{ count }] = await t.server('select count(*) from lessons')
  assert.equal(await t.answer('teacher', request.id, true), 'saved')
  const moved = await t.lesson()
  sameTime(moved.starts_at, start)
  assert.equal(moved.ends_at - moved.starts_at, 3_600_000)
  assert.equal(moved.updated_by, id.teacher)
  assert.deepEqual(await t.server('select count(*) from lessons'), [{ count }])
  const done = await t.last()
  assert.equal(done.status, 'accepted')
  assert.equal(done.answered_by, id.teacher)
  // Одне сповіщення, без окремого «Змінено час уроку».
  assert.deepEqual(await t.news(), ['solo reschedule_accepted'])
  assert.equal(await t.answer('teacher', request.id, true), 'closed')
})

check('запит викладача погоджує учень', async (t) => {
  const start = await t.at(4, '15:00')
  assert.equal(await t.ask('teacher', start), 'saved')
  assert.deepEqual(await t.news(), ['solo reschedule_asked'])
  const { id: request } = await t.last()
  assert.equal(await t.answer('teacher', request, true), 'missing')
  assert.equal(await t.answer('solo', request, true), 'saved')
  sameTime((await t.lesson()).starts_at, start)
  assert.deepEqual(await t.news(), ['teacher reschedule_accepted'])
})

check('власний і чужий запит не погодити й не відхилити', async (t) => {
  const old = (await t.lesson()).starts_at.toISOString()
  await t.ask('solo', await t.at(4, '15:00'))
  const { id: request } = await t.last()
  for (const who of ['solo', 'hanna', 'otherSolo', 'otherTeacher', 'admin']) {
    assert.equal(await t.answer(who, request, true), 'missing', who)
    assert.equal(await t.answer(who, request, false), 'missing', who)
  }
  for (const who of ['teacher', 'otherSolo', 'admin']) {
    assert.equal(await t.withdraw(who, request), 'closed', who)
  }
  assert.equal((await t.last()).status, 'pending')
  sameTime((await t.lesson()).starts_at, old)
})

check('відхилити: час не змінився', async (t) => {
  const old = (await t.lesson()).starts_at.toISOString()
  await t.ask('solo', await t.at(4, '15:00'))
  await t.news()
  assert.equal(await t.answer('teacher', (await t.last()).id, false), 'saved')
  sameTime((await t.lesson()).starts_at, old)
  assert.deepEqual(await t.news(), ['solo reschedule_declined'])
  assert.equal(await t.ask('solo', await t.at(6, '15:00')), 'saved')
})

check('відкликати: викладачеві вже нема на що відповідати', async (t) => {
  await t.ask('solo', await t.at(4, '15:00'))
  const { id: request } = await t.last()
  assert.equal(await t.withdraw('solo', request), 'saved')
  assert.deepEqual(await t.news(), [])
  assert.equal(await t.answer('teacher', request, true), 'closed')
  assert.equal(await t.withdraw('solo', request), 'closed')
})

check('інший час замість відмови', async (t) => {
  await t.ask('solo', await t.at(4, '15:00'))
  await t.news()
  const first = (await t.last()).id
  const start = await t.at(6, '11:00')
  // На власний запит так відповісти не можна.
  assert.equal(await t.ask('solo', start, { to: first }), 'closed')
  assert.equal(await t.ask('teacher', start, { to: first }), 'saved')
  assert.deepEqual(await t.news(), ['solo reschedule_asked'])
  const [{ status }] = await t.server(
    'select status from reschedule_requests where id = $1',
    [first],
  )
  assert.equal(status, 'declined')
  assert.equal(await t.answer('solo', (await t.last()).id, true), 'saved')
  sameTime((await t.lesson()).starts_at, start)
})

check('час зайняли, поки чекали: погодити не можна', async (t) => {
  const old = (await t.lesson()).starts_at.toISOString()
  await t.ask('solo', await t.at(4, '15:00'))
  const { id: request } = await t.last()
  await addLesson(t, {
    teacher: id.teacher,
    student: id.disabledStudent,
    start: await t.at(4, '15:30'),
  })
  await t.commit()
  await t.news()
  assert.equal(await t.answer('teacher', request, true), 'busy')
  sameTime((await t.lesson()).starts_at, old)
  // Запит лишився: можна відхилити або запропонувати інший час.
  assert.equal((await t.last()).status, 'pending')
  assert.deepEqual(await t.news(), [])
  assert.equal(await t.answer('teacher', request, false), 'saved')
})

check('викладач узяв відпустку, поки чекали', async (t) => {
  await t.ask('solo', await t.at(4, '15:00'))
  await t.server(
    `insert into time_off (teacher_id, starts_on, ends_on)
     select $1, d, d from (select (now() at time zone 'Europe/Kyiv')::date + 4 as d) x`,
    [id.teacher],
  )
  assert.equal(await t.answer('teacher', (await t.last()).id, true), 'busy')
})

check('зайнятий час не попросити навіть напряму', async (t) => {
  for (const start of [
    await t.at(4, '09:00'),
    await t.at(4, '15:10'),
    await t.at(3, '12:00'),
    await t.at(40, '12:00'),
  ]) {
    assert.equal(await t.ask('solo', start), 'busy', start)
  }
})

check(
  'пізніше ніж за 12 годин просити не можна, відповісти — так',
  async (t) => {
    const start = await t.at(4, '15:00')
    await t.ask('solo', start)
    const first = (await t.last()).id
    const soon = new Date(Date.now() + 3 * 3_600_000).toISOString()
    await t.server(
      `update lessons set starts_at = $2, ends_at = $2::timestamptz + interval '1 hour' where id = $1`,
      [id.soloLesson, soon],
    )
    await t.server(
      `update reschedule_requests set old_starts_at = l.starts_at, old_ends_at = l.ends_at
     from lessons l where l.id = lesson_id`,
    )
    await t.commit()
    assert.equal(await t.ask('teacher', start, { to: first }), 'saved')
    const { id: request } = await t.last()
    assert.equal(await t.withdraw('teacher', request), 'saved')
    assert.equal(await t.ask('teacher', start), 'late')
    assert.equal(await t.ask('solo', start), 'late')
  },
)

check('урок почався: запит прострочено', async (t) => {
  await t.ask('solo', await t.at(4, '15:00'))
  const { id: request } = await t.last()
  await t.server(
    `update reschedule_requests set old_starts_at = now() - interval '1 minute'`,
  )
  await t.server('select private.expire_reschedules()')
  assert.equal((await t.last()).status, 'expired')
  assert.equal(await t.answer('teacher', request, true), 'closed')
  assert.deepEqual(await t.news(), [])
})

const close = {
  скасували: `update lessons set status = 'cancelled' where id = $1`,
  'перенесли вручну': `update lessons set starts_at = starts_at + interval '1 hour',
    ends_at = ends_at + interval '1 hour' where id = $1`,
  'змінили тривалість': `update lessons set ends_at = ends_at + interval '30 minutes' where id = $1`,
}
for (const [what, sql] of Object.entries(close)) {
  check(`урок ${what}: запит закрито`, async (t) => {
    await t.ask('solo', await t.at(4, '15:00'))
    const result = await t.as('teacher', sql, [id.soloLesson])
    assert.equal(result.changed, 1, result.message)
    await t.commit()
    assert.equal((await t.last()).status, 'expired')
    assert.equal(await t.answer('teacher', (await t.last()).id, true), 'closed')
  })
}

check('інша тема запит не закриває', async (t) => {
  await t.ask('solo', await t.at(4, '15:00'))
  await t.as('teacher', `update lessons set topic = 'Дроби' where id = $1`, [
    id.soloLesson,
  ])
  await t.commit()
  assert.equal((await t.last()).status, 'pending')
})

check('учня передали іншому викладачеві', async (t) => {
  await t.ask('solo', await t.at(4, '15:00'))
  await t.server('update students set teacher_id = $1 where id = $2', [
    id.otherTeacher,
    id.solo,
  ])
  assert.equal((await t.last()).status, 'expired')
  for (const who of ['teacher', 'otherTeacher']) {
    const { rows } = await t.as(who, 'select id from reschedule_requests')
    assert.deepEqual(rows, [], who)
  }
  assert.equal(await t.ask('solo', await t.at(4, '15:00')), 'missing')
})

check('серія: переноситься один урок, решта на місці', async (t) => {
  await t.server('delete from lessons where id = $1', [id.soloLesson])
  const { rows } = await t.as(
    'teacher',
    `select create_lesson_series(4, $1, $2, $3, null, null, null, null, null) as saved`,
    [id.solo, await t.at(3, '12:00'), await t.at(3, '13:00')],
  )
  assert.equal(rows[0].saved.result, 'saved')
  await t.commit()
  const list = () =>
    t.server(
      `select id, series_id, starts_at, ends_at from lessons
       where series_id is not null order by starts_at`,
    )
  const before = await list()
  const lesson = before[1].id
  const start = await t.at(11, '15:00')
  assert.equal(await t.ask('solo', start, { lesson }), 'saved')

  // «Цей і наступні» з новою темою на мить скасовує уроки, але часу не змінює.
  const topic = await t.as(
    'teacher',
    `select update_lesson_series($1, $2, $3, false, null, 'Дроби', null, null) as saved`,
    [lesson, before[1].starts_at, before[1].ends_at],
  )
  assert.equal(topic.rows[0].saved.result, 'saved')
  await t.commit()
  assert.equal((await t.last()).status, 'pending')

  assert.equal(await t.answer('teacher', (await t.last()).id, true), 'saved')
  const after = await list()
  assert.equal(after.length, 4)
  sameTime(after[1].starts_at, start)
  assert.equal(after[1].series_id, before[1].series_id)
  for (const index of [0, 2, 3]) assert.deepEqual(after[index], before[index])
})
