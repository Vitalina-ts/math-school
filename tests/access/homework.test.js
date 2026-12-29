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

const insert = `insert into storage.objects (bucket_id, name, owner_id)
  values ('homework', $1, $2)`
const read = `select name from storage.objects where bucket_id = 'homework' and name = $1`
const remove = `delete from storage.objects where bucket_id = 'homework' and name = $1`
const save = `select save_homework($1, $2, $3, $4, 'Домашня робота', null, null, null, $5, $6)`
const reserve = 'select reserve_homework($1)'
const files = (...paths) =>
  JSON.stringify(paths.map((path) => ({ path, file_name: 'Дроби.pdf' })))

test('закритий bucket має обмеження розміру й типу', () =>
  inTransaction(db, async ({ server }) => {
    const [bucket] = await server(
      "select * from storage.buckets where id = 'homework'",
    )
    assert.equal(bucket.public, false)
    assert.equal(Number(bucket.file_size_limit), 10 * 1024 * 1024)
    assert.deepEqual(bucket.allowed_mime_types, [
      'image/jpeg',
      'image/png',
      'image/webp',
      'application/pdf',
    ])
  }))

test('група отримує знімок складу, а помилка відкочує завдання', () =>
  inTransaction(db, async ({ as, server }) => {
    const task = randomUUID()
    const individual = randomUUID()
    const path = `assignments/${task}/${randomUUID()}`
    assert.equal((await as('teacher', reserve, [task])).error, undefined)
    assert.equal(
      (await as('teacher', save, [task, true, null, id.group, files(path), []]))
        .error,
      '22023',
    )
    assert.equal(
      (await server('select id from assignments where id = $1', [task])).length,
      0,
    )
    assert.equal(
      (
        await server('select id from submissions where assignment_id = $1', [
          task,
        ])
      ).length,
      0,
    )
    assert.equal(
      (await as('otherTeacher', insert, [path, id.otherTeacher])).error,
      '42501',
    )
    assert.equal((await as('teacher', insert, [path, id.teacher])).changed, 1)
    assert.equal((await as('hanna', read, [path])).rows.length, 0)
    assert.equal(
      (await as('teacher', save, [task, true, null, id.group, files(path), []]))
        .error,
      undefined,
    )
    assert.equal(
      (await as('teacher', save, [task, true, null, id.group, files(path), []]))
        .error,
      undefined,
    )
    assert.deepEqual(
      (
        await server(
          'select student_id from submissions where assignment_id = $1 order by student_id',
          [task],
        )
      ).map(({ student_id }) => student_id),
      [id.hanna, id.hlib],
    )
    assert.equal(
      (
        await server('select file_name from assignment_files where path = $1', [
          path,
        ])
      )[0].file_name,
      'Дроби.pdf',
    )
    await server(
      "update students set format = 'group', teacher_id = null where id = $1",
      [id.orphan],
    )
    await server(
      'insert into group_members (group_id, student_id) values ($1, $2)',
      [id.group, id.orphan],
    )
    assert.equal((await as('orphan', read, [path])).rows.length, 0)
    assert.equal(
      (
        await as(
          'teacher',
          'insert into submissions (assignment_id, student_id) values ($1, $2)',
          [task, id.orphan],
        )
      ).error,
      '42501',
    )
    assert.equal((await as('teacher', reserve, [individual])).error, undefined)
    assert.equal(
      (
        await as('teacher', save, [
          individual,
          true,
          id.otherSolo,
          null,
          '[]',
          [],
        ])
      ).error,
      '42501',
    )
    assert.equal(
      (await as('teacher', save, [individual, true, id.solo, null, '[]', []]))
        .error,
      undefined,
    )
    assert.deepEqual(
      await server(
        'select student_id from submissions where assignment_id = $1',
        [individual],
      ),
      [{ student_id: id.solo }],
    )

    for (const who of ['teacher', 'hanna', 'hlib', 'admin']) {
      assert.equal((await as(who, read, [path])).rows.length, 1, who)
    }
    for (const who of ['otherTeacher', 'solo', 'anon', 'disabledTeacher']) {
      assert.equal((await as(who, read, [path])).rows.length, 0, who)
    }

    assert.equal((await as('teacher', remove, [path])).changed, 0)
    assert.equal(
      (await as('teacher', save, [task, false, null, null, '[]', [path]]))
        .error,
      undefined,
    )
    assert.equal((await as('hanna', read, [path])).rows.length, 0)
    assert.equal((await as('teacher', remove, [path])).changed, 1)
    assert.equal(
      (await as('teacher', 'select delete_homework($1)', [task])).error,
      undefined,
    )
    assert.equal(
      (
        await server('select id from submissions where assignment_id = $1', [
          task,
        ])
      ).length,
      0,
    )
  }))

test('файли роботи читають учень, його поточний викладач і адміністратор', () =>
  inTransaction(db, async ({ as, server }) => {
    const path = `submissions/${id.otherWork}/${randomUUID()}`
    assert.equal(
      (await as('otherSolo', insert, [path, id.otherSolo])).changed,
      1,
    )
    const assigned = `submissions/${id.soloWork}/${randomUUID()}`
    assert.equal((await as('solo', insert, [assigned, id.solo])).changed, 1)
    for (const [who, submission] of [
      ['hanna', id.hannaWork],
      ['hlib', id.hlibWork],
      ['solo', id.otherWork],
      ['teacher', id.soloWork],
    ]) {
      assert.equal(
        (
          await as(who, insert, [
            `submissions/${submission}/${randomUUID()}`,
            id[who],
          ])
        ).error,
        '42501',
      )
    }
    assert.equal((await as('otherTeacher', read, [path])).rows.length, 0)
    await server(
      'update submission_files set path = $1 where attempt_id = $2 returning id',
      [path, id.otherAttempt],
    )
    await server(
      `insert into submission_files (attempt_id, path, file_name, position)
    values ($1, $2, 'Робота.pdf', 1) on conflict (path) do nothing`,
      [id.otherAttempt, path],
    )
    for (const who of ['otherSolo', 'otherTeacher', 'admin']) {
      assert.equal((await as(who, read, [path])).rows.length, 1, who)
    }
    for (const who of ['solo', 'teacher', 'anon', 'disabledStudent']) {
      assert.equal((await as(who, read, [path])).rows.length, 0, who)
    }
    assert.equal((await as('otherSolo', remove, [path])).changed, 0)
    await server('update students set teacher_id = $1 where id = $2', [
      id.teacher,
      id.otherSolo,
    ])
    assert.equal((await as('otherTeacher', read, [path])).rows.length, 0)
    assert.equal((await as('teacher', read, [path])).rows.length, 1)
    assert.equal(
      (await as('teacher', save, [id.groupTask, false, null, null, '[]', []]))
        .error,
      '42501',
    )
    assert.equal(
      (await as('teacher', 'select delete_homework($1)', [id.groupTask])).error,
      '42501',
    )
  }))
