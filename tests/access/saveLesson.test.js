import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createDatabase, id, inTransaction } from './db.js'

let pg
before(async () => {
  pg = await createDatabase()
})
after(() => pg.close())

const day = (n, hour = 12) =>
  `2031-05-${String(n).padStart(2, '0')}T${String(hour).padStart(2, '0')}:00:00Z`

/** Зберегти урок від імені who. Повертає результат функції. */
async function save(as, who, change = {}) {
  const lesson = {
    id: null,
    type: 'individual',
    student: id.solo,
    start: day(5),
    end: day(5, 13),
    status: 'planned',
    url: 'https://example.test/1',
    note: null,
    ...change,
  }
  const { rows, error, message } = await as(
    who,
    `select save_lesson($1, $2, $3, $4, $5, $6, $7, 'Тема', 'Зошит', $8, null) as result`,
    [
      lesson.id,
      lesson.type,
      lesson.student,
      lesson.start,
      lesson.end,
      lesson.status,
      lesson.url,
      lesson.note,
    ],
  )
  assert.equal(error, undefined, message)
  return rows[0].result.result
}
const added = async (server) =>
  server(`select l.id, l.teacher_id, l.updated_by, l.status, n.body as note
    from lessons l left join lesson_notes n on n.lesson_id = l.id
    where l.starts_at >= '2031-05-01' order by l.starts_at`)

test('викладач додає урок із нотаткою, автора записує база', () =>
  inTransaction(pg, async ({ as, server }) => {
    assert.equal(await save(as, 'teacher', { note: 'Секрет' }), 'saved')
    const [lesson] = await added(server)
    assert.equal(lesson.teacher_id, id.teacher)
    assert.equal(lesson.updated_by, id.teacher)
    assert.equal(lesson.note, 'Секрет')
    const seen = await as('solo', `select * from lesson_notes`)
    assert.deepEqual(seen.rows, [], 'учень нотатки не бачить')

    const change = { id: lesson.id, note: 'Інша', status: 'done' }
    assert.equal(await save(as, 'teacher', change), 'saved')
    assert.equal((await added(server))[0].note, 'Інша')
    assert.equal(await save(as, 'teacher', { ...change, note: ' ' }), 'saved')
    const [last] = await added(server)
    assert.equal(last.note, null)
    assert.equal(last.status, 'done')
  }))

test('чужого учня й чужий урок база відхиляє', () =>
  inTransaction(pg, async ({ as, server }) => {
    for (const student of [id.otherSolo, id.orphan, id.teacher]) {
      assert.equal(await save(as, 'teacher', { student }), 'student')
    }
    assert.equal(await save(as, 'teacher', { id: id.otherLesson }), 'missing')
    assert.equal(
      await save(as, 'teacher', { id: id.soloLesson, student: id.otherSolo }),
      'student',
    )
    assert.equal(await save(as, 'teacher', { id: id.groupLesson }), 'missing')
    for (const who of ['solo', 'admin', 'disabledTeacher']) {
      assert.equal(await save(as, who), 'missing', who)
    }
    assert.deepEqual(await added(server), [])
    const anon = await as(
      'anon',
      `select save_lesson(null, 'trial', $1, now(), now(), 'planned', null, null, null, null)`,
      [id.solo],
    )
    assert.equal(anon.error, '42501')
  }))

test('накладання відхилено, а скасований урок звільняє час', () =>
  inTransaction(pg, async ({ as, server }) => {
    assert.equal(await save(as, 'teacher'), 'saved')
    const busy = { start: day(5, 12), end: day(5, 14), note: 'x' }
    assert.equal(await save(as, 'teacher', busy), 'teacher_busy')
    // Впритул — можна.
    const next = { start: day(5, 13), end: day(5, 14) }
    assert.equal(await save(as, 'teacher', next), 'saved')

    const [first, second] = await added(server)
    assert.equal(
      await save(as, 'teacher', { id: second.id, start: day(5) }),
      'teacher_busy',
      'перенести на зайнятий час теж не можна',
    )
    assert.equal(
      await save(as, 'teacher', { id: first.id, status: 'cancelled' }),
      'saved',
    )
    assert.equal(await save(as, 'teacher'), 'saved')
    assert.equal(
      await save(as, 'teacher', { id: first.id }),
      'teacher_busy',
      'повернути скасований на зайнятий час не можна',
    )
  }))

test('учень зайнятий уроком попереднього викладача', () =>
  inTransaction(pg, async ({ as, server }) => {
    await server(
      `insert into lessons (type, teacher_id, student_id, starts_at, ends_at)
       values ('individual', $1, $2, $3, $4)`,
      [id.otherTeacher, id.solo, day(5), day(5, 13)],
    )
    assert.equal(await save(as, 'teacher'), 'student_busy')
  }))

test('пробний урок один, скасований не рахується', () =>
  inTransaction(pg, async ({ as, server }) => {
    const trial = { type: 'trial' }
    const other = { type: 'trial', start: day(6), end: day(6, 13) }
    assert.equal(await save(as, 'teacher', trial), 'saved')
    assert.equal(await save(as, 'teacher', other), 'trial')
    const [first] = await added(server)
    const cancel = { ...trial, id: first.id, status: 'cancelled' }
    assert.equal(await save(as, 'teacher', cancel), 'saved')
    assert.equal(await save(as, 'teacher', other), 'saved')
  }))

test('посилання без https база не приймає навіть напряму', () =>
  inTransaction(pg, async ({ as }) => {
    const { error } = await as(
      'teacher',
      `select save_lesson(null, 'individual', $1, $2, $3, 'planned', 'http://x.test', null, null, null)`,
      [id.solo, day(5), day(5, 13)],
    )
    assert.equal(error, '23514')
  }))
