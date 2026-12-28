import assert from 'node:assert/strict'
import { after, before, describe, test } from 'node:test'
import { createDatabase, id, inTransaction } from './db.js'

/* Правила, які база перевіряє для всіх, навіть для сервера. */

let pg
before(async () => {
  pg = await createDatabase()
})
after(() => pg?.close())

const check = (name, run) => test(name, () => inTransaction(pg, run))

async function rejected(query, constraint) {
  await pg.exec('savepoint attempt')
  await assert.rejects(query, (error) => error.constraint === constraint)
  await pg.exec('rollback to savepoint attempt')
}

const lesson = (server, { type = 'individual', teacher, student, group, at }) =>
  server(
    `insert into lessons (type, teacher_id, student_id, group_id, starts_at, ends_at)
     values ($1, $2, $3, $4, $5::timestamptz, $5::timestamptz + interval '1 hour') returning id`,
    [
      type,
      id[teacher],
      student ? id[student] : null,
      group ? id[group] : null,
      `2030-01-07 ${at}+00`,
    ],
  )

describe('Правила бази', () => {
  check(
    'уроки не накладаються, скасований звільняє час',
    async ({ server }) => {
      const [first] = await lesson(server, {
        teacher: 'teacher',
        student: 'solo',
        at: '10:00',
      })
      const sameTeacher = { type: 'group', teacher: 'teacher', group: 'group' }
      await rejected(
        () => lesson(server, { ...sameTeacher, at: '10:30' }),
        'teacher_is_free',
      )
      await rejected(
        () =>
          lesson(server, {
            teacher: 'otherTeacher',
            student: 'solo',
            at: '10:30',
          }),
        'student_is_free',
      )
      await lesson(server, { ...sameTeacher, at: '11:00' })
      await server(`update lessons set status = 'cancelled' where id = $1`, [
        first.id,
      ])
      await lesson(server, { teacher: 'teacher', student: 'solo', at: '10:00' })
    },
  )
  check('пробний урок один', async ({ server }) => {
    const trial = { type: 'trial', student: 'solo' }
    await lesson(server, { ...trial, teacher: 'teacher', at: '10:00' })
    await rejected(
      () => lesson(server, { ...trial, teacher: 'otherTeacher', at: '15:00' }),
      'one_trial_per_student',
    )
  })
  check(
    'учень лише в одній групі, але може повернутися',
    async ({ server }) => {
      const join = (group) =>
        server(
          `insert into group_members (group_id, student_id) values ($1, $2)`,
          [id[group], id.hanna],
        )
      await rejected(() => join('otherGroup'), 'one_current_group_per_student')
      await server(
        `update group_members set left_at = now() where student_id = $1`,
        [id.hanna],
      )
      await join('group')
    },
  )
  check('оцінка від 0 до 100, повернення з коментарем', async ({ server }) => {
    const review = (set) => () =>
      server(
        `update submission_attempts set reviewed_at = now(), ${set} where id = $1`,
        [id.hannaAttempt],
      )
    for (const score of [101, -1]) {
      await rejected(
        review(`result = 'reviewed', score = ${score}`),
        'submission_attempts_score_check',
      )
    }
    await rejected(review(`result = 'reviewed'`), 'only_reviewed_has_score')
    await rejected(
      review(`result = 'returned', teacher_comment = ' '`),
      'returned_needs_comment',
    )
    await review(`result = 'reviewed', score = 0`)()
  })
  check('подвійна здача не створює другої спроби', async ({ server }) => {
    await rejected(
      () =>
        server(
          `insert into submission_attempts (submission_id, number) values ($1, 2)`,
          [id.hannaWork],
        ),
      'one_unreviewed_attempt',
    )
  })
  check('заявка має контакт', async ({ server }) => {
    await rejected(
      () =>
        server(
          `insert into leads (name, phone, consent_at) values ('x', ' ', now())`,
        ),
      'lead_has_contact',
    )
  })
})
