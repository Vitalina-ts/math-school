import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createDatabase, id, inTransaction } from './db.js'

let pg
before(async () => {
  pg = await createDatabase()
})
after(() => pg.close())

const start = '2031-05-05T13:00:00Z'
const end = '2031-05-05T14:00:00Z'

const call = async (as, who, name, params) => {
  const marks = params.map((_, index) => `$${index + 1}`).join(', ')
  const { rows, error, message } = await as(
    who,
    `select ${name}(${marks}) as result`,
    params,
  )
  assert.equal(error, undefined, message)
  return rows[0].result
}
const save = (as, change = {}, who = 'teacher') => {
  const l = { group: id.group, start, end, status: 'planned', ...change }
  return call(as, who, 'save_lesson', [
    l.id ?? null,
    l.type ?? 'group',
    l.student ?? null,
    l.start,
    l.end,
    l.status,
    l.url ?? null,
    l.topic ?? null,
    null,
    l.note ?? null,
    l.group,
  ])
}
const createSeries = (as, change = {}, who = 'teacher') => {
  const l = { group: id.group, student: null, weeks: 3, ...change }
  return call(as, who, 'create_lesson_series', [
    l.weeks,
    l.student,
    start,
    end,
    null,
    null,
    null,
    null,
    l.group,
  ])
}
/** Урок повз форму й правила. */
const put = async (server, change = {}) => {
  const l = { teacher: id.otherTeacher, student: null, group: null, ...change }
  const [row] = await server(
    `insert into lessons (type, teacher_id, student_id, group_id, starts_at, ends_at, status)
     values ($1, $2, $3, $4, $5, $6, $7) returning id`,
    [
      l.group ? 'group' : 'individual',
      l.teacher,
      l.student,
      l.group,
      l.start ?? start,
      l.end ?? end,
      l.status ?? 'planned',
    ],
  )
  return row.id
}
const future = (server) =>
  server(
    `select * from lessons where starts_at >= '2031-01-01' order by starts_at`,
  )
const seen = async (as, who) =>
  (
    await as(
      who,
      `select id from lessons where starts_at >= '2031-01-01' order by starts_at`,
    )
  ).rows.length

test('груповий урок видно всій групі, викладачу й нікому більше', () =>
  inTransaction(pg, async ({ as, server }) => {
    assert.deepEqual(await save(as, { note: 'Секрет' }), { result: 'saved' })
    const [lesson] = await future(server)
    assert.equal(lesson.type, 'group')
    assert.equal(lesson.group_id, id.group)
    assert.equal(lesson.student_id, null)
    for (const who of ['hanna', 'hlib', 'teacher', 'admin']) {
      assert.equal(await seen(as, who), 1, who)
    }
    for (const who of [
      'solo',
      'otherSolo',
      'orphan',
      'otherTeacher',
      'disabledTeacher',
      'disabledStudent',
    ]) {
      assert.equal(await seen(as, who), 0, who)
    }
    assert.equal((await as('anon', 'select id from lessons')).error, '42501')
    // Учень не отримує ні нотатки, ні списку учасників.
    const { rows: notes } = await as('hanna', 'select * from lesson_notes')
    assert.deepEqual(notes, [])
    const { rows: members } = await as(
      'hanna',
      'select student_id from group_members',
    )
    assert.deepEqual(members, [{ student_id: id.hanna }])
    const { rows: people } = await as('hanna', 'select id from profiles')
    assert.deepEqual(people, [{ id: id.hanna }])
  }))

test('вступ: новий учасник бачить майбутні уроки групи, а минулі ні', () =>
  inTransaction(pg, async ({ as }) => {
    await save(as)
    assert.equal(await seen(as, 'solo'), 0)
    assert.equal(
      await call(as, 'admin', 'add_group_member', [id.group, id.solo, true]),
      'added',
    )
    assert.equal(await seen(as, 'solo'), 1)
    const old = await as('solo', 'select id from lessons where id = $1', [
      id.oldGroupLesson,
    ])
    assert.deepEqual(old.rows, [])
  }))

test('вихід: майбутніх і нових уроків групи більше не видно', () =>
  inTransaction(pg, async ({ as, server }) => {
    await save(as)
    assert.equal(await seen(as, 'hanna'), 1)
    assert.equal(
      await call(as, 'admin', 'remove_group_member', [id.group, id.hanna]),
      true,
    )
    assert.equal(await seen(as, 'hanna'), 0, 'уже поставлений')
    const next = { start: '2031-05-06T13:00:00Z', end: '2031-05-06T14:00:00Z' }
    assert.equal((await save(as, next)).result, 'saved')
    assert.equal(await seen(as, 'hanna'), 0, 'новий')
    assert.equal(await seen(as, 'hlib'), 2)
    // Повернення — новий рядок участі.
    await call(as, 'admin', 'add_group_member', [id.group, id.hanna, false])
    assert.equal(await seen(as, 'hanna'), 2)
    assert.equal((await future(server)).length, 2)
  }))

test('груповий урок не можна поставити на індивідуальний урок учасника', () =>
  inTransaction(pg, async ({ as, server }) => {
    const other = await put(server, { student: id.hanna })
    assert.deepEqual(await save(as), {
      result: 'members_busy',
      students: ['hanna Тест'],
    })
    await put(server, { student: id.hlib, teacher: id.disabledTeacher })
    assert.deepEqual((await save(as)).students, ['hanna Тест', 'hlib Тест'])
    assert.equal((await future(server)).length, 2, 'урок не додано')

    // Впритул можна.
    const next = { start: end, end: '2031-05-05T15:00:00Z' }
    assert.equal((await save(as, next)).result, 'saved')
    // Перенести на зайнятий час теж не можна.
    const lesson = (await future(server)).find(({ group_id }) => group_id)
    assert.equal((await save(as, { id: lesson.id })).result, 'members_busy')

    // Скасовані уроки й ті, хто вийшов із групи, не заважають.
    await server(`update lessons set status = 'cancelled' where id = $1`, [
      other,
    ])
    await call(as, 'admin', 'remove_group_member', [id.group, id.hlib])
    assert.equal((await save(as, { id: lesson.id })).result, 'saved')
    // Повернути скасований на час групи не можна.
    const back = await as(
      'admin',
      `update lessons set status = 'planned' where id = $1`,
      [other],
    )
    assert.equal(back.error, '23P01')
  }))

test('індивідуальний урок не можна поставити на груповий урок учня', () =>
  inTransaction(pg, async ({ as, server }) => {
    await save(as)
    const [group] = await future(server)
    // Напряму, повз функції: адміністратор і сервер.
    const insert = `insert into lessons (type, teacher_id, student_id, starts_at, ends_at)
      values ('individual', $1, $2, $3, $4)`
    const params = [id.otherTeacher, id.hanna, '2031-05-05T13:30:00Z', end]
    assert.equal((await as('admin', insert, params)).error, '23P01')
    // Через форму: інший викладач про групу нічого не дізнається.
    await server(`update lessons set teacher_id = $1 where id = $2`, [
      id.otherTeacher,
      group.id,
    ])
    const own = { type: 'individual', group: null, student: id.hanna }
    assert.deepEqual(await save(as, own), { result: 'student_busy' })
    assert.equal((await future(server)).length, 1)

    await server(`update lessons set status = 'cancelled' where id = $1`, [
      group.id,
    ])
    assert.equal((await save(as, own)).result, 'saved')
  }))

test('час групи зайнятий уроком попереднього викладача', () =>
  inTransaction(pg, async ({ as, server }) => {
    await put(server, { group: id.group })
    assert.deepEqual(await save(as), { result: 'group_busy' })
  }))

test('тему й статус можна змінити, навіть якщо накладання вже є', () =>
  inTransaction(pg, async ({ as, server }) => {
    await save(as)
    const [lesson] = await future(server)
    // Таке накладання могло лишитися з часу, коли вступ ще не перевіряли.
    // Відкладені тригери мають спрацювати раніше: із ними таблицю не змінити.
    await server('set constraints all immediate')
    await server('alter table lessons disable trigger members_are_free')
    await put(server, { student: id.hanna })
    await server('alter table lessons enable trigger members_are_free')
    for (const change of [{ topic: 'Нова' }, { status: 'done' }]) {
      assert.equal(
        (await save(as, { id: lesson.id, ...change })).result,
        'saved',
      )
    }
  }))

test('чужу, закриту групу й зміну виду уроку база відхиляє', () =>
  inTransaction(pg, async ({ as, server }) => {
    // Учасник чужої групи зайнятий, але викладач дізнається лише «чужа».
    await call(as, 'admin', 'add_group_member', [id.otherGroup, id.solo, true])
    await put(server, { student: id.solo })
    const other = { group: id.otherGroup }
    assert.deepEqual(await save(as, other), { result: 'group' })
    assert.deepEqual(await createSeries(as, other), { result: 'group' })
    for (const who of ['admin', 'hanna', 'disabledTeacher']) {
      assert.equal((await save(as, {}, who)).result, 'missing', who)
      assert.equal((await createSeries(as, {}, who)).result, 'missing', who)
    }

    await save(as)
    const lesson = (await future(server)).find(({ group_id }) => group_id)
    const individual = {
      id: lesson.id,
      type: 'individual',
      group: null,
      student: id.hanna,
    }
    assert.equal((await save(as, individual)).result, 'missing')
    assert.equal((await save(as, { id: id.soloLesson })).result, 'missing')

    await server(`update groups set is_active = false where id = $1`, [
      id.group,
    ])
    assert.equal((await save(as, { id: lesson.id })).result, 'missing')
    const next = { start: '2031-05-06T13:00:00Z', end: '2031-05-06T14:00:00Z' }
    assert.equal((await save(as, next)).result, 'group')
    assert.equal((await createSeries(as)).result, 'group')
  }))

test('серія для групи: створити, змінити наступні, продовжити', () =>
  inTransaction(pg, async ({ as, server }) => {
    const busyId = await put(server, {
      student: id.hlib,
      start: '2031-05-12T13:30:00Z',
      end: '2031-05-12T14:30:00Z',
    })
    const busy = [
      { at: '2031-05-12T16:00', reason: 'members', students: ['hlib Тест'] },
    ]
    assert.deepEqual(await createSeries(as), { result: 'busy', busy })
    assert.equal((await future(server)).length, 1, 'жодного уроку серії')
    await server(`update lessons set status = 'cancelled' where id = $1`, [
      busyId,
    ])
    assert.deepEqual(await createSeries(as), { result: 'saved' })

    const series = async () =>
      (await future(server)).filter(({ group_id }) => group_id)
    const lessons = await series()
    assert.equal(lessons.length, 3)
    assert.equal(await seen(as, 'hanna'), 3)
    assert.equal(
      await call(as, 'teacher', 'extend_lesson_series', [
        lessons[2].series_id,
        lessons[2].id,
        1,
      ]).then(({ result }) => result),
      'saved',
    )
    assert.equal((await series())[3].group_id, id.group)

    const update = (change) =>
      call(as, 'teacher', 'update_lesson_series', [
        lessons[1].id,
        change.start,
        change.end,
        false,
        null,
        null,
        null,
        null,
      ])
    await put(server, {
      student: id.hanna,
      start: '2031-05-19T16:00:00Z',
      end: '2031-05-19T17:00:00Z',
    })
    assert.deepEqual(
      await update({
        start: '2031-05-12T16:00:00Z',
        end: '2031-05-12T17:00:00Z',
      }),
      {
        result: 'busy',
        busy: [
          {
            at: '2031-05-19T19:00',
            reason: 'members',
            students: ['hanna Тест'],
          },
        ],
      },
    )
    assert.equal(
      (
        await update({
          start: '2031-05-12T15:00:00Z',
          end: '2031-05-12T16:00:00Z',
        })
      ).result,
      'saved',
    )
    assert.deepEqual(
      (await series()).map(({ starts_at }) => starts_at.getUTCHours()),
      [13, 15, 15, 15],
    )
  }))

test('імен чужих учнів функція імен не віддає', () =>
  inTransaction(pg, async ({ as }) => {
    const { rows } = await as(
      'teacher',
      `select private.student_names($1) as names`,
      [`{${id.hanna},${id.otherSolo},${id.admin}}`],
    )
    assert.deepEqual(rows[0].names, ['hanna Тест'])
  }))
