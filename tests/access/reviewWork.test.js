import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { after, before, test } from 'node:test'
import { createDatabase, id, inTransaction } from './db.js'

let db
before(async () => {
  db = await createDatabase()
})
after(async () => {
  await db?.close()
})

const sql = 'select review_work($1, $2, $3, $4, $5)'
const reviewHanna = (as, who, result, score, comment = null) =>
  as(who, sql, [id.hannaWork, id.hannaAttempt, result, score, comment])
const attempts = (server, work) =>
  server(
    `select id, number, result, score, teacher_comment, reviewed_at is not null as dated
     from submission_attempts where submission_id = $1 order by number`,
    [work],
  )
const status = async (server, work) =>
  (await server('select status from submissions where id = $1', [work]))[0]
    .status

test('шлях роботи: здали, повернули, виправили, оцінили', () =>
  inTransaction(db, async ({ as, server }) => {
    const send = async () => {
      const path = `submissions/${id.soloWork}/${randomUUID()}`
      const attempt = randomUUID()
      await as(
        'solo',
        `insert into storage.objects (bucket_id, name, owner_id) values ('homework', $1, $2)`,
        [path, id.solo],
      )
      const { error } = await as('solo', 'select submit_work($1, $2, $3, $4)', [
        id.soloWork,
        attempt,
        null,
        JSON.stringify([{ path, file_name: '1.jpg' }]),
      ])
      assert.equal(error, undefined)
      return attempt
    }
    const review = (...args) => as('teacher', sql, [id.soloWork, ...args])

    const first = await send()
    assert.equal(
      (await review(first, 'returned', null, ' Перевір знак ')).error,
      undefined,
    )
    assert.equal(await status(server, id.soloWork), 'returned')

    const second = await send()
    // Стара вкладка викладача: оцінка першої спроби не має потрапити в другу.
    assert.equal((await review(first, 'reviewed', 50, null)).error, '22023')
    assert.equal((await review(second, 'reviewed', 90, '  ')).error, undefined)
    assert.equal(await status(server, id.soloWork), 'reviewed')
    assert.deepEqual(await attempts(server, id.soloWork), [
      {
        id: first,
        number: 1,
        result: 'returned',
        score: null,
        teacher_comment: 'Перевір знак',
        dated: true,
      },
      {
        id: second,
        number: 2,
        result: 'reviewed',
        score: 90,
        teacher_comment: null,
        dated: true,
      },
    ])
    // Учень бачить результат.
    assert.equal(
      (
        await as(
          'solo',
          'select score from submission_attempts where id = $1',
          [second],
        )
      ).rows[0].score,
      90,
    )
  }))

test('межі оцінки й обовʼязковий коментар', () =>
  inTransaction(db, async ({ as, server }) => {
    for (const [result, score, comment] of [
      ['reviewed', 101],
      ['reviewed', -1],
      ['reviewed', null],
      [null, 50],
      ['returned', null],
      ['returned', null, '   '],
      ['returned', 50, 'Виправ'],
    ]) {
      assert.equal(
        (await reviewHanna(as, 'teacher', result, score, comment)).error,
        '22023',
        `${result} ${score}`,
      )
    }
    assert.equal(await status(server, id.hannaWork), 'submitted')
    assert.equal((await attempts(server, id.hannaWork))[0].result, null)
    // Обмеження самої таблиці, навіть повз функцію.
    for (const score of [101, -1]) {
      assert.equal(
        (
          await as(
            'admin',
            `update submission_attempts set result = 'reviewed', score = $1,
             reviewed_at = now() where id = $2`,
            [score, id.hannaAttempt],
          )
        ).error,
        '23514',
      )
    }
  }))

for (const score of [0, 100]) {
  test(`оцінка ${score} дозволена, повтор нічого не змінює, інша — відхиляється`, () =>
    inTransaction(db, async ({ as, server }) => {
      for (let i = 0; i < 2; i++) {
        assert.equal(
          (await reviewHanna(as, 'teacher', 'reviewed', score)).error,
          undefined,
        )
      }
      assert.equal(
        (await reviewHanna(as, 'teacher', 'reviewed', 50)).error,
        '22023',
      )
      assert.equal((await attempts(server, id.hannaWork))[0].score, score)
      // Сусід по групі лишається зі своєю оцінкою.
      assert.equal((await attempts(server, id.hlibWork))[0].score, 55)
    }))
}

test('оцінює лише поточний викладач цього учня', () =>
  inTransaction(db, async ({ as, server }) => {
    for (const who of [
      'otherTeacher',
      'disabledTeacher',
      'hanna',
      'hlib',
      'admin',
      'anon',
    ]) {
      assert.equal(
        (await reviewHanna(as, who, 'reviewed', 100)).error,
        '42501',
        who,
      )
    }
    await server('update groups set teacher_id = $1 where id = $2', [
      id.otherTeacher,
      id.group,
    ])
    assert.equal(
      (await reviewHanna(as, 'teacher', 'reviewed', 100)).error,
      '42501',
    )
    assert.equal(
      (await reviewHanna(as, 'otherTeacher', 'reviewed', 70)).error,
      undefined,
    )
  }))

test('не здану роботу оцінити не можна', () =>
  inTransaction(db, async ({ as, server }) => {
    for (const attempt of [null, randomUUID(), id.hannaAttempt]) {
      const { error } = await as('teacher', sql, [
        id.soloWork,
        attempt,
        'reviewed',
        80,
        null,
      ])
      assert.equal(error, '22023')
    }
    assert.equal(await status(server, id.soloWork), 'assigned')
  }))
