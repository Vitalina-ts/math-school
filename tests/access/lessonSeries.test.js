import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createDatabase, id, inTransaction } from './db.js'

let pg
before(async () => {
  pg = await createDatabase()
})
after(() => pg.close())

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

/** Урок о 16:00 за Києвом: узимку це 14:00 UTC. */
const base = {
  weeks: 4,
  student: id.solo,
  start: '2031-01-06T14:00:00Z',
  end: '2031-01-06T15:00:00Z',
  url: 'https://example.test/1',
  topic: 'Тема',
  preparation: 'Зошит',
  note: null,
}
const create = (as, who = 'teacher', change = {}) => {
  const s = { ...base, ...change }
  return call(as, who, 'create_lesson_series', [
    s.weeks,
    s.student,
    s.start,
    s.end,
    s.url,
    s.topic,
    s.preparation,
    s.note,
  ])
}
const update = (as, lesson, change = {}, who = 'teacher') => {
  const l = { ...lesson, cancel: false, ...change }
  return call(as, who, 'update_lesson_series', [
    l.id,
    l.starts_at,
    l.ends_at,
    l.cancel,
    l.lesson_url,
    l.topic,
    l.preparation,
    l.note,
  ])
}
const extend = (as, last, weeks = 2, who = 'teacher') =>
  call(as, who, 'extend_lesson_series', [last.series_id, last.id, weeks])

const all = (server) =>
  server(`select l.*, n.body as note,
      to_char(l.starts_at at time zone 'Europe/Kyiv', 'MM-DD HH24:MI') as kyiv
    from lessons l left join lesson_notes n on n.lesson_id = l.id
    where l.series_id is not null order by l.starts_at`)
const times = async (server) => (await all(server)).map(({ kyiv }) => kyiv)
const occupy = (server, start, end, teacher = id.teacher, student = id.solo) =>
  server(
    `insert into lessons (type, teacher_id, student_id, starts_at, ends_at)
     values ('individual', $1, $2, $3, $4)`,
    [teacher, student, start, end],
  )

test('серія: окремі рядки зі спільним series_id, нотатка лише в першого', () =>
  inTransaction(pg, async ({ as, server }) => {
    assert.deepEqual(await create(as, 'teacher', { note: 'Секрет' }), {
      result: 'saved',
    })
    const lessons = await all(server)
    assert.deepEqual(
      lessons.map(({ kyiv }) => kyiv),
      ['01-06 16:00', '01-13 16:00', '01-20 16:00', '01-27 16:00'],
    )
    assert.equal(new Set(lessons.map(({ series_id }) => series_id)).size, 1)
    assert.ok(lessons.every(({ topic }) => topic === 'Тема'))
    assert.deepEqual(
      lessons.map(({ note }) => note),
      ['Секрет', null, null, null],
    )
  }))

test('березень: урок лишається о 16:00, хоча в UTC зсувається', () =>
  inTransaction(pg, async ({ as, server }) => {
    // Годинник переводять 30 березня 2031.
    const start = '2031-03-24T14:00:00Z'
    await create(as, 'teacher', { start, end: '2031-03-24T15:00:00Z' })
    assert.deepEqual(await times(server), [
      '03-24 16:00',
      '03-31 16:00',
      '04-07 16:00',
      '04-14 16:00',
    ])
    const [first, second] = await all(server)
    assert.equal(first.starts_at.toISOString(), '2031-03-24T14:00:00.000Z')
    assert.equal(second.starts_at.toISOString(), '2031-03-31T13:00:00.000Z')
    assert.equal(second.ends_at.toISOString(), '2031-03-31T14:00:00.000Z')
  }))

test('жовтень: урок лишається о 16:00, продовження теж', () =>
  inTransaction(pg, async ({ as, server }) => {
    // Годинник переводять 26 жовтня 2031.
    const start = '2031-10-13T13:00:00Z'
    await create(as, 'teacher', {
      weeks: 2,
      start,
      end: '2031-10-13T14:00:00Z',
    })
    const last = (await all(server)).at(-1)
    assert.equal((await extend(as, last)).result, 'saved')
    assert.deepEqual(await times(server), [
      '10-13 16:00',
      '10-20 16:00',
      '10-27 16:00',
      '11-03 16:00',
    ])
    assert.equal(
      (await all(server))[2].starts_at.toISOString(),
      '2031-10-27T14:00:00.000Z',
    )
  }))

test('час, якого немає через переведення, скасовує всю серію', () =>
  inTransaction(pg, async ({ as, server }) => {
    // 30 березня 2031 після 02:59 одразу 04:00.
    const start = '2031-03-23T01:30:00Z'
    assert.deepEqual(
      await create(as, 'teacher', { start, end: '2031-03-23T02:30:00Z' }),
      {
        result: 'busy',
        busy: [{ at: '2031-03-30T03:30', reason: 'no_time' }],
      },
    )
    assert.deepEqual(await all(server), [])
    // Восени 03:30 буває двічі: беремо першу, як і форма.
    const autumn = '2031-10-19T00:30:00Z'
    await create(as, 'teacher', { start: autumn, end: '2031-10-19T01:30:00Z' })
    assert.equal(
      (await all(server))[1].starts_at.toISOString(),
      '2031-10-26T00:30:00.000Z',
    )
  }))

test('конфлікт: повертає всі зайняті дати й не створює жодного уроку', () =>
  inTransaction(pg, async ({ as, server }) => {
    // Свій урок з учнем, якого вже передали: викладач його рядка не бачить.
    await occupy(
      server,
      '2031-01-13T14:30:00Z',
      '2031-01-13T15:30:00Z',
      id.teacher,
      id.otherSolo,
    )
    // Урок цього учня з іншим викладачем.
    await occupy(
      server,
      '2031-01-27T13:30:00Z',
      '2031-01-27T14:30:00Z',
      id.otherTeacher,
    )
    assert.deepEqual(await create(as), {
      result: 'busy',
      busy: [
        { at: '2031-01-13T16:00', reason: 'teacher' },
        { at: '2031-01-27T16:00', reason: 'student' },
      ],
    })
    assert.deepEqual(await all(server), [])
  }))

test('чужий учень, чужа роль і хибна кількість тижнів', () =>
  inTransaction(pg, async ({ as, server }) => {
    for (const student of [id.otherSolo, id.orphan, id.teacher, null]) {
      assert.equal((await create(as, 'teacher', { student })).result, 'student')
    }
    for (const who of ['solo', 'admin', 'disabledTeacher']) {
      assert.equal((await create(as, who)).result, 'missing', who)
    }
    for (const weeks of [null, 0, 1, 13]) {
      const { error } = await as(
        'teacher',
        `select create_lesson_series($1, $2, $3, $4, null, null, null, null)`,
        [weeks, id.solo, base.start, base.end],
      )
      assert.equal(error, '22023', String(weeks))
    }
    for (const sql of [
      `create_lesson_series(2, null, now(), now(), null, null, null, null)`,
      `extend_lesson_series(null, null, 2)`,
      `update_lesson_series(null, now(), now(), true, null, null, null, null)`,
    ]) {
      assert.equal((await as('anon', `select ${sql}`)).error, '42501', sql)
    }
    assert.deepEqual(await all(server), [])

    await create(as)
    const [lesson] = await all(server)
    const last = (await all(server)).at(-1)
    for (const who of ['otherTeacher', 'solo', 'admin']) {
      assert.equal((await update(as, lesson, {}, who)).result, 'missing', who)
      assert.equal((await extend(as, last, 2, who)).result, 'missing', who)
    }
    // Учня передали іншому: ні попередній, ні новий викладач серію не змінює.
    await server(`update students set teacher_id = $1 where id = $2`, [
      id.otherTeacher,
      id.solo,
    ])
    for (const who of ['teacher', 'otherTeacher']) {
      assert.equal((await update(as, lesson, {}, who)).result, 'missing', who)
      assert.equal((await extend(as, last, 2, who)).result, 'missing', who)
    }
    assert.equal((await all(server)).length, 4)
  }))

test('«Лише цей урок» не чіпає інших', () =>
  inTransaction(pg, async ({ as, server }) => {
    await create(as)
    const before = await all(server)
    const result = await call(as, 'teacher', 'save_lesson', [
      before[1].id,
      'individual',
      id.solo,
      '2031-01-14T09:00:00Z',
      '2031-01-14T10:00:00Z',
      'planned',
      null,
      'Інша',
      null,
      null,
      null,
    ])
    assert.equal(result.result, 'saved')
    const after = await all(server)
    assert.equal(after[1].topic, 'Інша')
    assert.equal(after[1].series_id, before[1].series_id)
    for (const index of [0, 2, 3]) assert.deepEqual(after[index], before[index])
  }))

test('«Цей і наступні» переносить лише змінене й лише заплановані', () =>
  inTransaction(pg, async ({ as, server }) => {
    await create(as, 'teacher', {
      weeks: 6,
      start: '2031-03-10T14:00:00Z',
      end: '2031-03-10T15:00:00Z',
    })
    let lessons = await all(server)
    await server(`update lessons set status = 'done' where id = $1`, [
      lessons[2].id,
    ])
    await server(`update lessons set status = 'cancelled' where id = $1`, [
      lessons[3].id,
    ])
    await server(`update lessons set topic = 'Своя' where id = $1`, [
      lessons[4].id,
    ])
    lessons = await all(server)
    // З понеділка 16:00 на вівторок 17:30, 45 хвилин.
    const result = await update(as, lessons[1], {
      starts_at: '2031-03-18T15:30:00Z',
      ends_at: '2031-03-18T16:15:00Z',
      preparation: 'Лінійка',
      note: 'Лише тут',
    })
    assert.deepEqual(result, { result: 'saved' })
    const after = await all(server)
    assert.deepEqual(
      after.map(({ kyiv }) => kyiv),
      [
        '03-10 16:00',
        '03-18 17:30',
        '03-24 16:00',
        '03-31 16:00',
        '04-08 17:30',
        '04-15 17:30',
      ],
    )
    for (const index of [0, 2, 3])
      assert.deepEqual(after[index], lessons[index])
    assert.equal(after[4].topic, 'Своя', 'тему не змінювали')
    assert.equal(after[4].preparation, 'Лінійка')
    assert.equal(after[4].ends_at - after[4].starts_at, 45 * 60_000)
    assert.deepEqual(
      after.map(({ note }) => note),
      [null, 'Лише тут', null, null, null, null],
    )
    assert.ok([1, 4, 5].every((index) => after[index].status === 'planned'))
  }))

test('минулих уроків серії «Цей і наступні» не змінює', () =>
  inTransaction(pg, async ({ as, server }) => {
    const week = 7 * 86_400_000
    const start = new Date(Date.now() - 1.5 * week)
    const end = new Date(start.getTime() + 3_600_000)
    await create(as, 'teacher', { start, end })
    const before = await all(server)
    assert.equal((await update(as, before[1])).result, 'missing')
    assert.equal(
      (await update(as, before[2], { cancel: true })).result,
      'saved',
    )
    assert.deepEqual(
      (await all(server)).map(({ status }) => status),
      ['planned', 'planned', 'cancelled', 'cancelled'],
    )
  }))

test('зсув на тиждень не конфліктує із самою серією', () =>
  inTransaction(pg, async ({ as, server }) => {
    await create(as, 'teacher', { weeks: 3 })
    const [first] = await all(server)
    for (const [start, expected] of [
      ['2031-01-13', ['01-13 16:00', '01-20 16:00', '01-27 16:00']],
      ['2031-01-06', ['01-06 16:00', '01-13 16:00', '01-20 16:00']],
    ]) {
      const change = {
        starts_at: `${start}T14:00:00Z`,
        ends_at: `${start}T15:00:00Z`,
      }
      assert.equal((await update(as, first, change)).result, 'saved')
      assert.deepEqual(await times(server), expected)
    }
  }))

test('«Цей і наступні» з конфліктом не змінює нічого', () =>
  inTransaction(pg, async ({ as, server }) => {
    await create(as)
    await occupy(server, '2031-01-20T16:00:00Z', '2031-01-20T17:00:00Z')
    const before = await all(server)
    const change = {
      starts_at: '2031-01-13T16:00:00Z',
      ends_at: '2031-01-13T17:00:00Z',
      note: 'x',
    }
    assert.deepEqual(await update(as, before[1], change), {
      result: 'busy',
      busy: [{ at: '2031-01-20T18:00', reason: 'teacher' }],
    })
    assert.deepEqual(await all(server), before)
    // Скасуванню зайнятий час не заважає.
    assert.equal(
      (await update(as, before[1], { cancel: true })).result,
      'saved',
    )
    assert.deepEqual(
      (await all(server)).map(({ status }) => status),
      ['planned', 'cancelled', 'cancelled', 'cancelled'],
    )
  }))

test('«Продовжити серію» двічі поспіль не створює дублікатів', () =>
  inTransaction(pg, async ({ as, server }) => {
    await create(as, 'teacher', { weeks: 2 })
    const last = (await all(server)).at(-1)
    assert.equal((await extend(as, last)).result, 'saved')
    assert.equal((await extend(as, last)).result, 'extended')
    const lessons = await all(server)
    assert.deepEqual(
      lessons.map(({ kyiv }) => kyiv),
      ['01-06 16:00', '01-13 16:00', '01-20 16:00', '01-27 16:00'],
    )
    assert.equal(new Set(lessons.map(({ series_id }) => series_id)).size, 1)
    assert.equal(lessons[3].lesson_url, base.url)
    assert.equal(lessons[3].topic, null)

    await occupy(server, '2031-02-10T14:00:00Z', '2031-02-10T15:00:00Z')
    assert.deepEqual(await extend(as, lessons.at(-1), 3), {
      result: 'busy',
      busy: [{ at: '2031-02-10T16:00', reason: 'teacher' }],
    })
    assert.equal((await all(server)).length, 4)
  }))

test('пробний урок у серії база не приймає', () =>
  inTransaction(pg, async ({ as, server }) => {
    await create(as)
    const [first] = await all(server)
    const { error } = await as(
      'teacher',
      `update lessons set type = 'trial' where id = $1`,
      [first.id],
    )
    assert.equal(error, '23514')
  }))

test('новий час однаковий для всіх, навіть якщо урок раніше переносили', () =>
  inTransaction(pg, async ({ as, server }) => {
    await create(as)
    const move = `update lessons set starts_at = $1, ends_at = $2 where id = $3`
    const [first, second] = await all(server)
    // Другий урок окремо поставили на середу, 12:00.
    await server(move, [
      '2031-01-15T10:00:00Z',
      '2031-01-15T11:00:00Z',
      second.id,
    ])
    const time = {
      starts_at: '2031-01-06T12:00:00Z',
      ends_at: '2031-01-06T13:00:00Z',
    }
    assert.equal((await update(as, first, time)).result, 'saved')
    assert.deepEqual(await times(server), [
      '01-06 14:00',
      '01-15 14:00',
      '01-20 14:00',
      '01-27 14:00',
    ])
    // Змінили лише день: свій час у кожного лишається.
    await server(move, [
      '2031-01-15T10:00:00Z',
      '2031-01-15T11:00:00Z',
      second.id,
    ])
    const day = {
      starts_at: '2031-01-07T12:00:00Z',
      ends_at: '2031-01-07T13:00:00Z',
    }
    const [moved] = await all(server)
    assert.equal((await update(as, moved, day)).result, 'saved')
    assert.deepEqual(await times(server), [
      '01-07 14:00',
      '01-16 12:00',
      '01-21 14:00',
      '01-28 14:00',
    ])
  }))
