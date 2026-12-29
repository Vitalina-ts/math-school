import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { after, before, test } from 'node:test'
import { createDatabase, id, inTransaction } from './db.js'

let pg
before(async () => {
  pg = await createDatabase()
})
after(() => pg?.close())

const DENIED = '42501'
const check = (name, run) =>
  test(name, () => inTransaction(pg, (db) => run({ ...db, ...actions(db.as) })))

/** Дії адміністратора. otherSolo на початку без жодних грошей. */
function actions(as) {
  const value = async (who, sql, params) => {
    const { rows, error, message } = await as(who, sql, params)
    assert.equal(error, undefined, message)
    return rows[0].value
  }
  return {
    value,
    add: ({
      key = randomUUID(),
      who = 'admin',
      student = 'otherSolo',
      kind = 'lessons',
      amount,
      on = '2026-01-15',
      note = null,
      price = null,
      lessons = null,
    }) =>
      value(who, 'select add_payment($1,$2,$3,$4,$5,$6,$7,$8) as value', [
        key,
        id[student],
        kind,
        amount,
        on,
        note,
        price,
        lessons,
      ]),
    cancel: (key, reason = 'Помилка', who = 'admin') =>
      value(who, 'select cancel_payment($1, $2) as value', [key, reason]),
    overview: (month = '2026-01-01', who = 'admin') =>
      value(who, 'select payments_overview($1) as value', [month]),
    balance: async (student = 'otherSolo') => {
      const data = await value(
        'admin',
        'select payments_overview() as value',
        [],
      )
      return data.students.find((row) => row.id === id[student]).balance
    },
  }
}

for (const who of [
  'teacher',
  'otherTeacher',
  'solo',
  'hanna',
  'disabledTeacher',
  'disabledStudent',
]) {
  check(`${who}: оплат не видно й не змінити`, async (db) => {
    const account = await db.as(who, 'select student_account($1) as value', [
      id.solo,
    ])
    assert.ok(!account.rows.some((row) => row.value !== null))
    assert.equal(await db.overview('2026-01-01', who), null)
    const { rows } = await db.as(who, 'select get_student_price($1) as value', [
      id.solo,
    ])
    assert.ok(!rows.some((row) => row.value !== null))
    assert.equal(await db.add({ who, student: 'solo', amount: 100 }), 'missing')
    assert.equal(await db.cancel(id.soloPayment, 'Причина', who), 'missing')
    assert.equal(
      await db.value(who, 'select set_student_price($1, 100) as value', [
        id.solo,
      ]),
      'missing',
    )
    const [counts] = await db.server(`select
      (select count(*) from payments where cancelled_at is null)::int as payments,
      (select lesson_price from student_prices) as price`)
    assert.deepEqual(counts, { payments: 1, price: 40000 })
  })
}

check('відвідувач функцій не викликає', async ({ as }) => {
  for (const call of [
    'payments_overview()',
    `get_student_price('${id.solo}')`,
    `student_account('${id.solo}')`,
    `set_student_price('${id.solo}', 100)`,
    `add_payment('${randomUUID()}', '${id.solo}', 'lessons', 100, '2026-01-01')`,
    `cancel_payment('${id.soloPayment}', 'Причина')`,
  ])
    assert.equal((await as('anon', `select ${call}`)).error, DENIED, call)
})

check('внутрішній розрахунок не викликає ніхто із сайту', async ({ as }) => {
  for (const name of ['balance', 'lesson_price', 'open_packages'])
    for (const who of ['solo', 'teacher'])
      assert.equal(
        (await as(who, `select private.${name}('${id.solo}')`)).error,
        DENIED,
      )
})

check('напряму таблиці не змінює навіть адміністратор', async ({ as }) => {
  for (const sql of [
    'update payments set amount = 1',
    'delete from payments',
    'delete from charges',
    'update charges set amount = 1',
    'update student_prices set lesson_price = 100',
  ])
    assert.equal((await as('admin', sql)).error, DENIED, sql)
})

check('частково сплачений пакет дає борг, доплата закриває', async (db) => {
  await db.add({ kind: 'package', amount: 100000, price: 280000 })
  assert.equal(await db.balance(), -180000)
  await db.add({ amount: 180000 })
  assert.equal(await db.balance(), 0)
  await db.add({ amount: 35050 })
  assert.equal(await db.balance(), 35050)
})

check('підсумки рахує база: борги й аванси окремо', async (db) => {
  await db.add({ amount: 50000 })
  await db.add({ amount: 70000, on: '2026-02-01' })
  await db.add({ kind: 'refund', amount: 20000 })
  const data = await db.overview()
  assert.equal(data.received, 150000) // 1000 грн solo і 500 грн otherSolo
  assert.equal(data.refunded, 20000)
  assert.equal(data.debts, 180000)
  assert.equal(data.advances, 100000)
  assert.equal(data.payments.length, 3)
  assert.equal((await db.overview('2026-02-15')).received, 70000)
  assert.equal((await db.overview('2025-12-01')).received, 0)
})

check('повтор того самого платежу не створює другого', async (db) => {
  const twice = {
    key: randomUUID(),
    kind: 'package',
    amount: 280000,
    price: 280000,
    note: ' Готівка ',
  }
  assert.equal(await db.add(twice), 'saved')
  assert.equal(await db.add(twice), 'saved')
  assert.equal(await db.add({ ...twice, amount: 1 }), 'exists')
  assert.equal(await db.balance(), 0)
  const data = await db.overview()
  assert.equal(data.packages.length, 2)
  assert.equal(data.payments.length, 2)
})

check('скасований платіж лишається з причиною й не рахується', async (db) => {
  const key = randomUUID()
  await db.add({ key, kind: 'package', amount: 100000, price: 280000 })
  assert.equal(await db.cancel(key, ' Не той учень '), 'saved')
  assert.equal(await db.cancel(key, 'Удруге'), 'saved')
  assert.equal(await db.balance(), 0)
  const data = await db.overview()
  assert.equal(data.received, 100000)
  assert.equal(data.packages.length, 1)
  assert.equal(
    data.payments.find((row) => row.id === key).cancel_reason,
    'Не той учень',
  )
})

check('без причини скасувати не можна', async ({ as }) => {
  const { error } = await as('admin', 'select cancel_payment($1, $2)', [
    id.soloPayment,
    ' ',
  ])
  assert.equal(error, '23514')
})

check('повернення занять пакета зменшує і гроші, і заняття', async (db) => {
  await db.add({ kind: 'package', amount: 280000, price: 280000 })
  const refund = { kind: 'refund', amount: 105000, lessons: 3 }
  assert.equal(await db.add({ ...refund, amount: 105001 }), 'too_much')
  assert.equal(await db.add({ ...refund, lessons: 9 }), 'lessons')
  assert.equal(await db.add({ ...refund, lessons: -1 }), 'lessons')
  const key = randomUUID()
  assert.equal(await db.add({ ...refund, key }), 'saved')
  assert.equal(await db.balance(), 0)
  const left = async () =>
    (await db.overview()).packages.find(
      (row) => row.student_id === id.otherSolo,
    ).lessons_left
  assert.equal(await left(), 5)
  assert.equal(await db.add({ ...refund, lessons: 6 }), 'lessons')

  await db.cancel(key)
  assert.equal(await left(), 8)
  assert.equal(await db.balance(), 0)
})

check('весь пакет повернуто — його вже немає у списку', async (db) => {
  await db.add({ kind: 'package', amount: 280000, price: 280000 })
  await db.add({ kind: 'refund', amount: 280000, lessons: 8 })
  assert.equal(await db.balance(), 0)
  assert.equal((await db.overview()).packages.length, 1)
})

check('повернути більше за аванс не можна', async (db) => {
  await db.add({ amount: 50000 })
  assert.equal(await db.add({ kind: 'refund', amount: 50001 }), 'too_much')
  assert.equal(await db.add({ kind: 'refund', amount: 50000 }), 'saved')
  assert.equal(
    await db.add({ student: 'solo', kind: 'refund', amount: 1 }),
    'too_much',
  )
})

check('платіж, який уже повернули, спершу звільняють', async (db) => {
  const lessons = randomUUID()
  const refund = randomUUID()
  await db.add({ key: lessons, amount: 50000 })
  await db.add({ key: refund, kind: 'refund', amount: 50000 })
  assert.equal(await db.cancel(lessons), 'refunded')
  await db.cancel(refund)
  assert.equal(await db.cancel(lessons), 'saved')
  assert.equal(await db.balance(), 0)

  const pack = randomUUID()
  await db.add({ key: pack, kind: 'package', amount: 280000, price: 280000 })
  await db.add({ amount: 280000 })
  await db.add({ kind: 'refund', amount: 35000, lessons: 1 })
  assert.equal(await db.cancel(pack), 'refunded')
})

check('дата в майбутньому не приймається', async (db) => {
  assert.equal(await db.add({ amount: 100, on: '2999-01-01' }), 'date')
})

check('сума — від копійки, пакет — лише з ціною', async ({ as }) => {
  const sql = 'select add_payment($1, $2, $3, $4, $5)'
  const values = (kind, amount) => [
    randomUUID(),
    id.otherSolo,
    kind,
    amount,
    '2026-01-15',
  ]
  assert.equal((await as('admin', sql, values('lessons', 0))).error, '23514')
  assert.equal((await as('admin', sql, values('lessons', -5))).error, '23514')
  assert.equal((await as('admin', sql, values('package', 5))).error, '23502')
})

check('ціна: за форматом, доки не задано власної', async (db) => {
  const price = (student) =>
    db.value('admin', 'select get_student_price($1) as value', [id[student]])
  assert.equal(await price('otherSolo'), 35000)
  assert.equal(await price('hanna'), 20000)
  assert.equal(await price('solo'), 40000)
  const before = await db.balance('solo')
  await db.value('admin', 'select set_student_price($1, 50000) as value', [
    id.solo,
  ])
  assert.equal(await price('solo'), 50000)
  assert.equal(await db.balance('solo'), before)
})
