import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { after, before, test } from 'node:test'
import { createDatabase, id, inTransaction } from './db.js'

let pg
before(async () => {
  pg = await createDatabase()
})
after(() => pg?.close())

/* otherSolo — індивідуальний учень без грошей; hanna й hlib — у групі. */
const check = (name, run) =>
  test(name, () =>
    inTransaction(pg, ({ server, as }) => {
      const one = async (who, sql, params) => {
        const { rows, error, message } = await as(who, sql, params)
        assert.equal(error, undefined, message)
        return rows[0].value
      }
      const account = (student = 'otherSolo') =>
        one('admin', 'select student_account($1) as value', [id[student]])
      return run({
        server,
        as,
        account,
        balance: async (student) => (await account(student)).balance,
        left: async (student) => (await account(student)).lessons_left,
        status: (value, lesson = 'otherLesson') =>
          server('update lessons set status = $1 where id = $2', [
            value,
            id[lesson],
          ]),
        lesson: async ({
          student = 'otherSolo',
          type = 'individual',
          days = 3,
          status = 'done',
        }) =>
          (
            await server(
              `insert into lessons (type, teacher_id, student_id, starts_at, ends_at, status)
               values ($1, $2, $3, now() + $4 * interval '1 day',
                 now() + $4 * interval '1 day' + interval '1 hour', $5) returning id`,
              [type, id.otherTeacher, id[student], days, status],
            )
          )[0].id,
        pack: async (on = '2026-01-10', amount = 280000) => {
          const key = randomUUID()
          assert.equal(
            await one(
              'admin',
              `select add_payment($1, $2, 'package', $3, $4, null, 280000) as value`,
              [key, id.otherSolo, amount, on],
            ),
            'saved',
          )
          return key
        },
        refund: (amount, lessons) =>
          one(
            'admin',
            `select add_payment($1, $2, 'refund', $3, '2026-01-20', null, null, $4) as value`,
            [randomUUID(), id.otherSolo, amount, lessons],
          ),
        cancel: (key) =>
          one('admin', `select cancel_payment($1, 'Помилка') as value`, [key]),
      })
    }),
  )

check('проведений урок без пакета — борг на ціну учня', async (db) => {
  await db.status('done')
  assert.equal(await db.balance(), -35000)
  await db.server(
    `insert into student_prices (student_id, lesson_price) values ($1, 41050)`,
    [id.otherSolo],
  )
  // Нова ціна не чіпає старого, а наступний урок рахує вже за нею.
  assert.equal(await db.balance(), -35000)
  await db.lesson({})
  assert.equal(await db.balance(), -76050)
})

for (const status of ['planned', 'missed', 'cancelled'])
  check(`${status}: нічого не нараховано, виправлення повертає`, async (db) => {
    await db.status(status)
    assert.equal(await db.balance(), 0)
    await db.status('done')
    assert.equal(await db.balance(), -35000)
    await db.status(status)
    assert.equal(await db.balance(), 0)
    assert.deepEqual((await db.account()).entries, [])
    await db.status('done')
    assert.equal(await db.balance(), -35000)
  })

check('пробний урок безкоштовний', async (db) => {
  const trial = await db.lesson({ type: 'trial' })
  assert.equal(await db.balance(), 0)
  await db.server(`update lessons set type = 'individual' where id = $1`, [
    trial,
  ])
  assert.equal(await db.balance(), -35000)
})

check(
  'той самий урок не нараховується двічі, навіть перенесений',
  async (db) => {
    await db.status('done')
    await db.status('done')
    await db.server(
      `update lessons set starts_at = starts_at + interval '2 days',
      ends_at = ends_at + interval '2 days', topic = 'Нова' where id = $1`,
      [id.otherLesson],
    )
    assert.equal(await db.balance(), -35000)
    const { entries } = await db.account()
    assert.equal(entries.length, 1)
    assert.equal(entries[0].note, 'Нова')
    const [{ day }] = await db.server(
      `select (starts_at at time zone 'Europe/Kyiv')::date::text as day from lessons where id = $1`,
      [id.otherLesson],
    )
    assert.equal(entries[0].day, day)
  },
)

check('пакет: урок списує одне заняття й не створює боргу', async (db) => {
  await db.pack()
  await db.status('done')
  assert.equal(await db.left(), 7)
  assert.equal(await db.balance(), 0)
  await db.status('missed')
  assert.equal(await db.left(), 8)
})

check('спершу витрачається найстаріший пакет, потім — гроші', async (db) => {
  await db.pack('2026-01-12')
  await db.pack('2026-01-05')
  const lefts = async () =>
    (
      await db.server(
        `select k.lessons_left::int as n from private.open_packages($1) k order by k.charged_on`,
        [id.otherSolo],
      )
    ).map((row) => row.n)
  for (let days = 3; days < 11; days++) await db.lesson({ days })
  assert.deepEqual(await lefts(), [8])
  for (let days = 11; days < 19; days++) await db.lesson({ days })
  assert.equal(await db.left(), 0)
  assert.equal(await db.balance(), 0)
  await db.lesson({ days: 20 })
  assert.equal(await db.balance(), -35000)
})

check(
  'пакет із проведеними уроками: повернення є, скасування ні',
  async (db) => {
    const key = await db.pack()
    await db.status('done')
    assert.equal(await db.cancel(key), 'used')
    assert.equal(await db.refund(280000, 8), 'lessons')
    assert.equal(await db.refund(245000, 7), 'saved')
    assert.equal(await db.left(), 0)
    assert.equal(await db.balance(), 0)
  },
)

check('пакет знову можна скасувати, коли урок виправлено', async (db) => {
  const key = await db.pack()
  await db.status('done')
  await db.status('missed')
  assert.equal(await db.cancel(key), 'saved')
  assert.equal(await db.balance(), 0)
})

check('груповий урок — кожному, хто був у групі на його час', async (db) => {
  await db.server(
    `update group_members set left_at = now() + interval '1 day' where student_id = $1`,
    [id.hlib],
  )
  await db.status('done', 'groupLesson')
  assert.equal(await db.balance('hanna'), -20000)
  assert.equal(await db.balance('hlib'), 0)
  // Вихід після уроку нічого не змінює.
  await db.server(
    `update group_members set left_at = now() + interval '9 days' where student_id = $1`,
    [id.hanna],
  )
  await db.status('done', 'groupLesson')
  assert.equal(await db.balance('hanna'), -20000)
  await db.status('cancelled', 'groupLesson')
  assert.equal(await db.balance('hanna'), 0)
})

check('пакет не витрачається на груповий урок', async (db) => {
  await db.server(
    `insert into charges (student_id, kind, amount, lessons, charged_on)
     values ($1, 'package', 280000, 8, '2026-01-01')`,
    [id.hanna],
  )
  await db.status('done', 'groupLesson')
  assert.equal(await db.left('hanna'), 8)
  assert.equal(await db.balance('hanna'), -300000)
})

check('урок до запуску обліку не нараховується', async (db) => {
  await db.status('done', 'oldGroupLesson')
  await db.lesson({ days: -1 })
  assert.equal(await db.balance(), 0)
  assert.equal(await db.balance('hanna'), 0)
})

check('викладач ставить «Проведено», але грошей не бачить', async (db) => {
  const { changed, error } = await db.as(
    'otherTeacher',
    `update lessons set status = 'done' where id = $1`,
    [id.otherLesson],
  )
  assert.equal(error, undefined)
  assert.equal(changed, 1)
  assert.equal(await db.balance(), -35000)
  for (const who of ['otherTeacher', 'otherSolo'])
    assert.deepEqual((await db.as(who, 'select * from charges')).rows, [])
})

check('історія сходиться із залишком, скасований платіж видно', async (db) => {
  const key = await db.pack('2026-01-10', 100000)
  await db.status('done')
  const { entries, balance } = await db.account()
  assert.equal(balance, -180000)
  assert.equal(
    entries.reduce((sum, row) => sum + row.amount, 0),
    balance,
  )
  await db.status('planned')
  await db.cancel(key)
  const after = await db.account()
  assert.deepEqual(
    after.entries.map((row) => [row.kind, row.cancelled]),
    [['payment', true]],
  )
})
