import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createDatabase, id, inTransaction } from './db.js'

let pg
before(async () => {
  pg = await createDatabase()
})
after(() => pg.close())

/* Ті самі запити, що надсилає сторінка викладача (teachers.ts). */
const move = (as, who, student, from, to) =>
  as(
    who,
    `update students set teacher_id = $3
     where id = $1 and format = 'individual' and teacher_id is not distinct from $2`,
    [student, from, to],
  )
const rename = (as, who, person) =>
  as(
    who,
    `update profiles set first_name = 'Нове' where id = $1 and role = 'teacher'`,
    [person],
  )

test('без викладача: попередній одразу втрачає доступ, історія лишається', () =>
  inTransaction(pg, async ({ as }) => {
    const removed = await move(as, 'admin', id.solo, id.teacher, null)
    assert.equal(removed.changed, 1, removed.message)
    for (const [sql, key] of [
      ['select id from students where id = $1', id.solo],
      ['select id from profiles where id = $1', id.solo],
      ['select id from lessons where id = $1', id.soloLesson],
      ['select id from submissions where id = $1', id.soloWork],
    ]) {
      assert.equal((await as('teacher', sql, [key])).rows.length, 0, sql)
      assert.equal((await as('solo', sql, [key])).rows.length, 1, sql)
      assert.equal((await as('admin', sql, [key])).rows.length, 1, sql)
    }
    const [row] = (
      await as(
        'admin',
        `select teacher_name from list_students() where id = $1`,
        [id.solo],
      )
    ).rows
    assert.equal(row.teacher_name, null)

    const added = await move(as, 'admin', id.solo, null, id.otherTeacher)
    assert.equal(added.changed, 1, added.message)
    const seen = await as(
      'otherTeacher',
      'select id from submissions where id = $1',
      [id.soloWork],
    )
    assert.equal(seen.rows.length, 1)
  }))

test('застаріла сторінка не перезаписує нового викладача', () =>
  inTransaction(pg, async ({ as, server }) => {
    await move(as, 'admin', id.solo, id.teacher, id.otherTeacher)
    assert.equal(
      (await move(as, 'admin', id.solo, id.teacher, null)).changed,
      0,
    )
    const [row] = await server(
      'select teacher_id from students where id = $1',
      [id.solo],
    )
    assert.equal(row.teacher_id, id.otherTeacher)
  }))

test('учневі групи власного викладача не призначити', () =>
  inTransaction(pg, async ({ as }) => {
    assert.equal(
      (await move(as, 'admin', id.hanna, null, id.teacher)).changed,
      0,
    )
  }))

test('прибирати, додавати учнів і змінювати імʼя може лише адміністратор', () =>
  inTransaction(pg, async ({ as }) => {
    for (const who of ['teacher', 'otherTeacher', 'solo', 'anon']) {
      assert.equal(
        (await move(as, who, id.solo, id.teacher, id.otherTeacher)).changed,
        0,
        who,
      )
      assert.equal((await rename(as, who, id.teacher)).changed, 0, who)
    }
    assert.equal((await rename(as, 'admin', id.teacher)).changed, 1)
  }))

test('майбутній урок учня без викладача адміністратор може скасувати', () =>
  inTransaction(pg, async ({ as }) => {
    await move(as, 'admin', id.solo, id.teacher, null)
    const cancelled = await as(
      'admin',
      `update lessons set status = 'cancelled' where id = $1`,
      [id.soloLesson],
    )
    assert.equal(cancelled.changed, 1, cancelled.message)
  }))
