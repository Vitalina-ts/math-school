import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createDatabase, id, inTransaction } from './db.js'

let pg
before(async () => {
  pg = await createDatabase()
})
after(() => pg.close())

const at = (day, hour) =>
  `2031-05-${String(day).padStart(2, '0')}T${String(hour).padStart(2, '0')}:00:00Z`

const call = async (as, who, name, params) => {
  const args = Object.keys(params).map((key, i) => `${key} => $${i + 1}`)
  const { rows, error, message } = await as(
    who,
    `select ${name}(${args.join(', ')}) as result`,
    Object.values(params),
  )
  assert.equal(error, undefined, message)
  return rows[0].result
}
const lesson = (change) => ({
  p_student_id: id.solo,
  p_group_id: null,
  p_starts_at: at(5, 13),
  p_ends_at: at(5, 14),
  p_lesson_url: null,
  p_topic: null,
  p_preparation: null,
  p_note: null,
  p_teacher_id: id.teacher,
  ...change,
})
const save = (as, change = {}, who = 'admin') =>
  call(as, who, 'save_lesson', {
    p_id: null,
    p_type: change.p_group_id ? 'group' : 'individual',
    p_status: 'planned',
    ...lesson(change),
  })
const series = (as, change = {}, who = 'admin') =>
  call(as, who, 'create_lesson_series', { p_weeks: 3, ...lesson(change) })
const updateSeries = (as, row, change = {}, who = 'admin') =>
  call(as, who, 'update_lesson_series', {
    p_id: row.id,
    p_starts_at: row.starts_at,
    p_ends_at: row.ends_at,
    p_cancel: false,
    p_lesson_url: null,
    p_topic: null,
    p_preparation: null,
    p_note: null,
    ...change,
  })
const extend = (as, last, who = 'admin') =>
  call(as, who, 'extend_lesson_series', {
    p_series_id: last.series_id,
    p_last_id: last.id,
    p_weeks: 1,
  })
const future = (server) =>
  server(
    `select * from lessons where starts_at >= '2031-01-01' order by starts_at`,
  )
const move = (server, teacher) =>
  server(`update students set teacher_id = $1 where id = $2`, [
    teacher,
    id.solo,
  ])

test('учень отримує імена лише викладачів своїх уроків', () =>
  inTransaction(pg, async ({ as, server }) => {
    const teachers = async (who) =>
      (await as(who, 'select * from my_lesson_teachers()')).rows
    assert.deepEqual(await teachers('solo'), [
      { id: id.teacher, first_name: 'teacher', last_name: 'Тест' },
    ])
    assert.deepEqual(
      (await teachers('hanna')).map((row) => row.id),
      [id.teacher],
    )
    for (const who of ['teacher', 'admin', 'disabledStudent', 'orphan']) {
      assert.deepEqual(await teachers(who), [], who)
    }
    const anon = await as('anon', 'select * from my_lesson_teachers()')
    assert.equal(anon.error, '42501')

    // Групу вів інший викладач до вступу: цих уроків учень не бачить.
    await server(`update lessons set teacher_id = $1 where id = $2`, [
      id.otherTeacher,
      id.oldGroupLesson,
    ])
    assert.equal((await teachers('hanna')).length, 1)
    // Профілів викладачів і нотаток учень, як і раніше, не читає.
    const people = await as('solo', 'select id from profiles')
    assert.deepEqual(people.rows, [{ id: id.solo }])
    const { rows } = await as(
      'solo',
      `select l.id, n.body from lessons l join lesson_notes n on n.lesson_id = l.id`,
    )
    assert.deepEqual(rows, [])
  }))

test('адміністратор ставить урок і серію викладачеві учня чи групи', () =>
  inTransaction(pg, async ({ as, server }) => {
    assert.deepEqual(await save(as, { p_note: 'Секрет' }), { result: 'saved' })
    assert.deepEqual(
      await save(as, {
        p_student_id: null,
        p_group_id: id.group,
        p_starts_at: at(6, 13),
        p_ends_at: at(6, 14),
      }),
      { result: 'saved' },
    )
    assert.deepEqual(
      await series(as, { p_starts_at: at(7, 13), p_ends_at: at(7, 14) }),
      { result: 'saved' },
    )
    const lessons = await future(server)
    assert.equal(lessons.length, 5)
    assert.ok(lessons.every(({ teacher_id }) => teacher_id === id.teacher))
    assert.equal(lessons[0].updated_by, id.admin)
    const seen = await as(
      'teacher',
      `select id from lessons where starts_at >= '2031-01-01'`,
    )
    assert.equal(seen.rows.length, 5)
    // Виправити й продовжити теж може.
    const last = lessons.at(-1)
    assert.deepEqual(await extend(as, last), { result: 'saved' })
    assert.deepEqual(await save(as, { p_topic: 'Нова', p_id: lessons[0].id }), {
      result: 'saved',
    })
    // Старий сайт викладача не надсилав: лишається той, хто був.
    assert.deepEqual(
      await save(as, { p_id: lessons[0].id, p_teacher_id: null }),
      { result: 'saved' },
    )
    assert.equal((await future(server))[0].teacher_id, id.teacher)
  }))

test('урок не можна поставити викладачеві, який не веде учня чи групу', () =>
  inTransaction(pg, async ({ as, server }) => {
    for (const teacher of [
      id.otherTeacher,
      id.disabledTeacher,
      id.hanna,
      id.admin,
    ]) {
      const change = { p_teacher_id: teacher }
      assert.equal((await save(as, change)).result, 'student')
      assert.equal((await series(as, change)).result, 'student')
      const group = { ...change, p_student_id: null, p_group_id: id.group }
      assert.equal((await save(as, group)).result, 'group')
      assert.equal((await series(as, group)).result, 'group')
    }
    // Викладач вимкнений, хоча учень досі за ним.
    const orphan = { p_student_id: id.orphan, p_teacher_id: id.disabledTeacher }
    assert.equal((await save(as, orphan)).result, 'student')
    assert.equal((await save(as, { p_teacher_id: null })).result, 'missing')
    assert.deepEqual(await future(server), [])
  }))

test('викладач не може поставити урок від імені іншого', () =>
  inTransaction(pg, async ({ as, server }) => {
    const foreign = { p_teacher_id: id.otherTeacher }
    assert.equal((await save(as, foreign, 'teacher')).result, 'saved')
    await series(
      as,
      { ...foreign, p_starts_at: at(6, 13), p_ends_at: at(6, 14) },
      'teacher',
    )
    let lessons = await future(server)
    assert.equal(lessons.length, 4)
    await updateSeries(as, lessons[1], foreign, 'teacher')
    await save(as, { ...foreign, p_id: lessons[0].id }, 'teacher')
    lessons = await future(server)
    assert.ok(lessons.every(({ teacher_id }) => teacher_id === id.teacher))
    // Чужий урок не забере й так.
    const steal = { p_id: id.otherLesson, p_teacher_id: id.teacher }
    assert.equal((await save(as, steal, 'teacher')).result, 'missing')
    for (const who of ['solo', 'disabledTeacher']) {
      assert.equal((await save(as, {}, who)).result, 'missing', who)
      assert.equal((await series(as, {}, who)).result, 'missing', who)
    }
  }))

test('після зміни викладача адміністратор передає урок і серію новому', () =>
  inTransaction(pg, async ({ as, server }) => {
    await save(as, { p_note: 'Нотатка' })
    await series(as, { p_starts_at: at(6, 13), p_ends_at: at(6, 14) })
    await move(server, id.otherTeacher)
    let lessons = await future(server)
    assert.equal((await extend(as, lessons.at(-1))).result, 'teacher')

    // Старий урок можна виправити, не передаючи.
    const done = { p_id: lessons[0].id, p_status: 'done', p_note: 'Нотатка' }
    assert.equal((await save(as, done)).result, 'saved')
    const give = { p_teacher_id: id.otherTeacher }
    assert.equal(
      (await save(as, { ...give, p_id: lessons[0].id, p_note: 'Нотатка' }))
        .result,
      'saved',
    )
    // Час нового викладача зайнятий: серія не змінюється зовсім.
    await server(
      `insert into lessons (type, teacher_id, student_id, starts_at, ends_at)
       values ('individual', $1, $2, $3, $4)`,
      [id.otherTeacher, id.otherSolo, at(20, 13), at(20, 14)],
    )
    assert.deepEqual(await updateSeries(as, lessons[2], give), {
      result: 'busy',
      busy: [{ at: '2031-05-20T16:00', reason: 'teacher' }],
    })
    await server(`delete from lessons where student_id = $1`, [id.otherSolo])
    assert.equal((await updateSeries(as, lessons[2], give)).result, 'saved')
    lessons = await future(server)
    assert.deepEqual(
      lessons.map(({ teacher_id }) => teacher_id),
      [id.otherTeacher, id.teacher, id.otherTeacher, id.otherTeacher],
    )
    assert.equal((await extend(as, lessons.at(-1))).result, 'saved')
    // Назад тому, хто учня вже не веде, передати не можна.
    assert.equal(
      (await updateSeries(as, lessons[2], { p_teacher_id: id.teacher })).result,
      'student',
    )
    const seen = async (who) =>
      (
        await as(
          who,
          `select id from lessons where starts_at >= '2031-01-01' and teacher_id = auth.uid()`,
        )
      ).rows.length
    assert.equal(await seen('otherTeacher'), 4)
    assert.equal(await seen('teacher'), 0)
  }))

test('урок закритої групи адміністратор може скасувати', () =>
  inTransaction(pg, async ({ as, server }) => {
    await server(`update groups set is_active = false where id = $1`, [
      id.group,
    ])
    const cancel = {
      p_id: id.groupLesson,
      p_student_id: null,
      p_group_id: id.group,
      p_status: 'cancelled',
    }
    assert.equal((await save(as, cancel)).result, 'saved')
  }))

test('адміністратор бачить імена зайнятих учасників групи', () =>
  inTransaction(pg, async ({ as, server }) => {
    await server(
      `insert into lessons (type, teacher_id, student_id, starts_at, ends_at)
       values ('individual', $1, $2, $3, $4)`,
      [id.otherTeacher, id.hanna, at(5, 13), at(5, 14)],
    )
    assert.deepEqual(
      await save(as, { p_student_id: null, p_group_id: id.group }),
      { result: 'members_busy', students: ['hanna Тест'] },
    )
  }))
