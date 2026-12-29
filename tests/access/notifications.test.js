import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { after, before, test } from 'node:test'
import { createDatabase, id, inTransaction } from './db.js'

let db
before(async () => {
  db = await createDatabase()
})
after(() => db?.close())

const names = Object.fromEntries(
  Object.entries(id).map(([name, value]) => [value, name]),
)

/** Тест із порожнім списком сповіщень. */
const check = (name, run) =>
  test(name, () =>
    inTransaction(db, async ({ as, server }) => {
      await server('delete from notifications')
      const ok = async (...args) => {
        const result = await as(...args)
        assert.equal(result.error, undefined, result.message)
        return result
      }
      /** Що зʼявилося від минулого разу: «кому вид кількість уроків». */
      const news = async () => {
        // Кінець дії: у справжній базі це commit.
        await server('set constraints all immediate')
        await server('set constraints all deferred')
        const rows = await server(
          'select user_id, kind, lesson_count from notifications where read_at is null',
        )
        await server('update notifications set read_at = now()')
        return rows
          .map((row) => `${names[row.user_id]} ${row.kind} ${row.lesson_count}`)
          .sort()
      }
      const remind = async () => {
        await server('select private.send_reminders()')
        return news()
      }
      await run({ as, ok, server, news, remind })
    }),
  )

const day = 86_400_000
const at = (days, minutes = 0) =>
  new Date(Date.now() + days * day + minutes * 60_000).toISOString()

const save = (
  { ok },
  who,
  { lesson = null, student = null, group = null, start, status = 'planned' },
) =>
  ok(
    who,
    `select save_lesson($1, $2, $3, $4, $5, $6, null, null, null, null, $7) as saved`,
    [
      lesson,
      group ? 'group' : 'individual',
      student,
      start,
      new Date(new Date(start).getTime() + 3_600_000).toISOString(),
      status,
      group,
    ],
  ).then(({ rows }) => assert.equal(rows[0].saved.result, 'saved'))

const createSeries = async (t, { student = null, group = null, start }) => {
  const { rows } = await t.ok(
    'teacher',
    `select create_lesson_series(8, $1, $2, $3, null, null, null, null, $4) as saved`,
    [
      student,
      start,
      new Date(new Date(start).getTime() + 3_600_000).toISOString(),
      group,
    ],
  )
  assert.equal(rows[0].saved.result, 'saved')
  return t.server(
    `select id, starts_at, ends_at from lessons where series_id is not null order by starts_at`,
  )
}
const updateSeries = async (t, lesson, start, cancel) => {
  const { rows } = await t.ok(
    'teacher',
    `select update_lesson_series($1, $2, $3, $4, null, null, null, null) as saved`,
    [
      lesson.id,
      start,
      new Date(new Date(start).getTime() + 3_600_000).toISOString(),
      cancel,
    ],
  )
  assert.equal(rows[0].saved.result, 'saved')
}

check('урок: новий, інший час, скасування', async (t) => {
  await save(t, 'teacher', { student: id.solo, start: at(3) })
  assert.deepEqual(await t.news(), ['solo lesson_new 1'])

  const move = { lesson: id.soloLesson, student: id.solo, start: at(4) }
  await save(t, 'teacher', move)
  assert.deepEqual(await t.news(), ['solo lesson_moved 1'])
  // Зберегли без змін часу — нового немає.
  await save(t, 'teacher', move)
  assert.deepEqual(await t.news(), [])

  await save(t, 'teacher', { ...move, status: 'cancelled' })
  assert.deepEqual(await t.news(), ['solo lesson_cancelled 1'])
})

check('груповий урок: кожному учаснику, але не колишньому', async (t) => {
  await save(t, 'teacher', { group: id.group, start: at(3) })
  assert.deepEqual(await t.news(), ['hanna lesson_new 1', 'hlib lesson_new 1'])
  await t.server(
    'update group_members set left_at = now() where student_id = $1',
    [id.hlib],
  )
  await save(t, 'teacher', { group: id.group, start: at(5) })
  assert.deepEqual(await t.news(), ['hanna lesson_new 1'])
})

check('минулий, проведений і пропущений урок не турбує учня', async (t) => {
  await save(t, 'teacher', { student: id.solo, start: at(-3), status: 'done' })
  await save(t, 'teacher', { student: id.solo, start: at(-5) })
  await t.server(`update lessons set status = 'done' where id = $1`, [
    id.soloLesson,
  ])
  assert.deepEqual(await t.news(), [])
})

check('урок передали іншому учневі', async (t) => {
  await t.server('update students set teacher_id = $1 where id = $2', [
    id.teacher,
    id.otherSolo,
  ])
  assert.deepEqual(await t.news(), ['teacher student_new 1'])
  await save(t, 'teacher', {
    lesson: id.soloLesson,
    student: id.otherSolo,
    start: at(6),
  })
  assert.deepEqual(await t.news(), [
    'otherSolo lesson_new 1',
    'solo lesson_cancelled 1',
  ])
})

check('серія: одна дія — одне сповіщення', async (t) => {
  const lessons = await createSeries(t, { student: id.solo, start: at(3) })
  assert.equal(lessons.length, 8)
  assert.deepEqual(await t.news(), ['solo lesson_new 8'])

  // Лише тема: база на мить скасовує уроки, але учень цього не бачить.
  await updateSeries(t, lessons[0], lessons[0].starts_at, false)
  assert.deepEqual(await t.news(), [])
  await updateSeries(t, lessons[2], at(17, 30), false)
  assert.deepEqual(await t.news(), ['solo lesson_moved 6'])
  await updateSeries(t, lessons[0], lessons[0].starts_at, true)
  assert.deepEqual(await t.news(), ['solo lesson_cancelled 8'])
})

check('серія групи й невдала серія', async (t) => {
  await createSeries(t, { group: id.group, start: at(3) })
  assert.deepEqual(await t.news(), ['hanna lesson_new 8', 'hlib lesson_new 8'])
  // Час зайнятий: уроків немає, сповіщень теж.
  const { rows } = await t.ok(
    'teacher',
    `select create_lesson_series(3, $1, $2, $3, null, null, null, null) as saved`,
    [id.solo, at(3), at(3, 60)],
  )
  assert.equal(rows[0].saved.result, 'busy')
  assert.deepEqual(await t.news(), [])
  assert.deepEqual(await t.server('select * from private.lesson_changes'), [])
})

check('домашка: задали, здали, повернули, оцінили', async (t) => {
  const task = randomUUID()
  await t.ok('teacher', 'select reserve_homework($1)', [task])
  await t.ok(
    'teacher',
    `select save_homework($1, true, null, $2, 'Нове', null, null, null, '[]', '{}')`,
    [task, id.group],
  )
  assert.deepEqual(await t.news(), [
    'hanna homework_new 1',
    'hlib homework_new 1',
  ])

  const send = async () => {
    const path = `submissions/${id.soloWork}/${randomUUID()}`
    const attempt = randomUUID()
    await t.ok(
      'solo',
      `insert into storage.objects (bucket_id, name, owner_id) values ('homework', $1, $2)`,
      [path, id.solo],
    )
    const submit = () =>
      t.ok('solo', 'select submit_work($1, $2, null, $3)', [
        id.soloWork,
        attempt,
        JSON.stringify([{ path, file_name: '1.jpg' }]),
      ])
    await submit()
    await submit() // повтор після загубленої відповіді
    assert.deepEqual(await t.news(), ['teacher work_submitted 1'])
    return attempt
  }
  const review = async (attempt, result, score, comment) => {
    const args = [id.soloWork, attempt, result, score, comment]
    await t.ok('teacher', 'select review_work($1, $2, $3, $4, $5)', args)
    await t.ok('teacher', 'select review_work($1, $2, $3, $4, $5)', args)
    assert.deepEqual(await t.news(), [`solo homework_${result} 1`])
  }
  await review(await send(), 'returned', null, 'Перевір знак')
  await review(await send(), 'reviewed', 90, null)
})

check('здану в групі роботу бачить лише нинішній викладач', async (t) => {
  await t.server('update groups set teacher_id = $1 where id = $2', [
    id.otherTeacher,
    id.group,
  ])
  assert.deepEqual(await t.news(), ['otherTeacher group_new 1'])
  await t.server(`update submissions set status = 'returned' where id = $1`, [
    id.hannaWork,
  ])
  await t.server(`update submissions set status = 'submitted' where id = $1`, [
    id.hannaWork,
  ])
  assert.deepEqual(await t.news(), [
    'hanna homework_returned 1',
    'otherTeacher work_submitted 1',
  ])
})

check('викладач дізнається про нового учня', async (t) => {
  await t.ok('admin', 'update students set teacher_id = $1 where id = $2', [
    id.otherTeacher,
    id.solo,
  ])
  assert.deepEqual(await t.news(), ['otherTeacher student_new 1'])
  await t.ok('admin', 'update students set grade = 10 where id = $1', [id.solo])
  assert.deepEqual(await t.news(), [])
  const { rows } = await t.ok(
    'admin',
    'select add_group_member($1, $2, true) as result',
    [id.otherGroup, id.orphan],
  )
  assert.equal(rows[0].result, 'added')
  assert.deepEqual(await t.news(), ['otherTeacher student_new 1'])
})

check('нова заявка — кожному активному адміністратору', async (t) => {
  await t.server(`update profiles set role = 'admin' where id = any ($1)`, [
    [id.otherTeacher, id.disabledTeacher],
  ])
  await t.server(
    `insert into leads (name, telegram, consent_at) values ('Новий', '@new', now())`,
  )
  assert.deepEqual(await t.news(), [
    'admin lead_new 1',
    'otherTeacher lead_new 1',
  ])
})

check(
  'нагадування про урок: за годину, один раз, лише про чинний час',
  async (t) => {
    const move = async (start, status = 'planned') => {
      await t.server(
        `update lessons set starts_at = $2, ends_at = $2::timestamptz + interval '1 hour',
         status = $3, created_at = now() - interval '5 days' where id = $1`,
        [id.soloLesson, start, status],
      )
      await t.news()
    }
    await move(at(0, 90))
    assert.deepEqual(await t.remind(), [])
    await move(at(0, 50))
    assert.deepEqual(await t.remind(), ['solo lesson_soon 1'])
    assert.deepEqual(await t.remind(), [])

    // Перенесли: старе нагадування зникає, про новий час буде своє.
    const reminders = () =>
      t.server(`select event_at from notifications where kind = 'lesson_soon'`)
    await move(at(0, 100))
    assert.deepEqual(await reminders(), [])
    await move(at(0, 40))
    assert.deepEqual(await t.remind(), ['solo lesson_soon 1'])
    await move(at(0, 40), 'cancelled')
    assert.deepEqual(await reminders(), [])
    assert.deepEqual(await t.remind(), [])
  },
)

check('урок, доданий за пів години, не нагадує вдруге', async (t) => {
  await save(t, 'teacher', { student: id.solo, start: at(0, 30) })
  assert.deepEqual(await t.news(), ['solo lesson_new 1'])
  assert.deepEqual(await t.remind(), [])
})

check('нагадування про термін: за день, лише поки не здано', async (t) => {
  await t.server(
    `update submissions set created_at = now() - interval '5 days'`,
  )
  const due = (task, moment) =>
    t.server('update assignments set due_at = $2 where id = $1', [task, moment])
  await due(id.soloTask, at(2))
  assert.deepEqual(await t.remind(), [])
  await due(id.soloTask, at(0, 600))
  await due(id.otherTask, at(0, 600)) // повернена робота
  await due(id.groupTask, at(0, 600)) // здана й перевірена
  assert.deepEqual(await t.remind(), [
    'otherSolo homework_due 1',
    'solo homework_due 1',
  ])
  assert.deepEqual(await t.remind(), [])
})

check('вимкнений акаунт нічого не отримує', async (t) => {
  await t.server(`update profiles set is_active = false where id = any ($1)`, [
    [id.solo, id.hlib, id.teacher, id.admin],
  ])
  await t.server(
    `update lessons set starts_at = now() + interval '50 minutes', ends_at = now() + interval '80 minutes',
       created_at = now() - interval '1 day' where id = $1`,
    [id.groupLesson],
  )
  await t.server(
    `update lessons set starts_at = starts_at + interval '1 day', ends_at = ends_at + interval '1 day' where id = $1`,
    [id.soloLesson],
  )
  await t.server(`update submissions set status = 'submitted' where id = $1`, [
    id.soloWork,
  ])
  await t.server(`update submissions set status = 'returned' where id = $1`, [
    id.soloWork,
  ])
  await t.server(`update students set teacher_id = $1 where id = $2`, [
    id.teacher,
    id.otherSolo,
  ])
  await t.server(
    `insert into leads (name, telegram, consent_at) values ('Новий', '@new', now())`,
  )
  assert.deepEqual(await t.news(), ['hanna lesson_moved 1'])
  assert.deepEqual(await t.remind(), ['hanna lesson_soon 1'])
})

test('прочитаними можна позначити лише свої', () =>
  inTransaction(db, async ({ as, server }) => {
    const all = Object.keys(id).filter((name) => name.endsWith('News'))
    const read = async () =>
      (await server('select id from notifications where read_at is not null'))
        .map((row) => names[row.id])
        .sort()
    const mark = (who) =>
      as(who, 'select mark_notifications_read($1)', [all.map((n) => id[n])])

    await mark('disabledStudent')
    await mark('disabledTeacher')
    assert.deepEqual(await read(), [])
    await mark('solo')
    assert.deepEqual(await read(), ['soloNews'])
    await mark('admin')
    assert.deepEqual(await read(), ['adminNews', 'soloNews'])
    assert.equal((await mark('anon')).error, '42501')
  }))

test('створити, змінити й видалити сповіщення напряму не може ніхто', () =>
  inTransaction(db, async ({ as }) => {
    for (const who of ['anon', 'solo', 'hanna', 'teacher', 'admin']) {
      for (const sql of [
        `insert into notifications (user_id, kind) values ('${id.solo}', 'lead_new')`,
        `update notifications set read_at = now()`,
        `update notifications set user_id = '${id.solo}'`,
        `delete from notifications`,
        `select private.send_reminders()`,
        `select * from private.lesson_changes`,
        `select private.lesson_students(null, '${id.group}')`,
      ]) {
        assert.equal((await as(who, sql)).error, '42501', `${who}: ${sql}`)
      }
    }
  }))
