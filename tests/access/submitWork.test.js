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

const upload = `insert into storage.objects (bucket_id, name, owner_id)
  values ('homework', $1, $2)`
const submit = 'select submit_work($1, $2, $3, $4)'
const pathFor = (work) => `submissions/${work}/${randomUUID()}`
const files = (...paths) =>
  JSON.stringify(paths.map((path, i) => ({ path, file_name: `${i + 1}.jpg` })))

/** Завантажує кілька файлів від імені учня й повертає їхні шляхи. */
async function uploaded(as, who, work, count = 1) {
  const paths = Array.from({ length: count }, () => pathFor(work))
  for (const path of paths) {
    assert.equal((await as(who, upload, [path, id[who]])).error, undefined)
  }
  return paths
}
const attempts = (server, work) =>
  server(
    'select * from submission_attempts where submission_id = $1 order by number',
    [work],
  )
const status = async (server, work) =>
  (await server('select status from submissions where id = $1', [work]))[0]
    .status

test('здача створює спробу й файли за порядком, повтор — ту саму спробу', () =>
  inTransaction(db, async ({ as, server }) => {
    const paths = await uploaded(as, 'solo', id.soloWork, 10)
    const attempt = randomUUID()
    const args = [id.soloWork, attempt, '  Не впевнений  ', files(...paths)]
    for (let i = 0; i < 2; i++) {
      const answer = await as('solo', submit, args)
      assert.equal(answer.error, undefined)
      assert.equal(answer.rows[0].submit_work, attempt)
    }
    const [only, ...rest] = await attempts(server, id.soloWork)
    assert.equal(rest.length, 0)
    assert.equal(only.number, 1)
    assert.equal(only.student_comment, 'Не впевнений')
    assert.equal(only.result, null)
    assert.equal(only.score, null)
    assert.equal(await status(server, id.soloWork), 'submitted')
    assert.deepEqual(
      (
        await server(
          'select path from submission_files where attempt_id = $1 order by position',
          [attempt],
        )
      ).map(({ path }) => path),
      paths,
    )
    // Друга вкладка з іншим номером спроби: стан уже не дозволяє.
    assert.equal(
      (await as('solo', submit, [id.soloWork, randomUUID(), null, args[3]]))
        .error,
      '22023',
    )
    // Після здачі файл не додати й не прибрати, завдання не видалити.
    assert.equal(
      (await as('solo', upload, [pathFor(id.soloWork), id.solo])).error,
      '42501',
    )
    assert.equal(
      (
        await as('solo', 'delete from storage.objects where name = $1', [
          paths[0],
        ])
      ).changed,
      0,
    )
    assert.equal(
      (await as('teacher', 'select delete_homework($1)', [id.soloTask])).error,
      '42501',
    )
  }))

test('повернуту роботу здають знову, попередня спроба лишається', () =>
  inTransaction(db, async ({ as, server }) => {
    const [path] = await uploaded(as, 'otherSolo', id.otherWork)
    const send = (p) =>
      as('otherSolo', submit, [id.otherWork, randomUUID(), null, files(p)])
    // Файл попередньої спроби вдруге не прикріпити.
    assert.equal((await send('s/other')).error, 'P0002')
    assert.equal((await send(path)).error, undefined)
    const list = await attempts(server, id.otherWork)
    assert.deepEqual(
      list.map(({ number, result }) => [number, result]),
      [
        [1, 'returned'],
        [2, null],
      ],
    )
    assert.equal(list[0].teacher_comment, 'Перевір')
    assert.equal(await status(server, id.otherWork), 'submitted')
  }))

test('без файлів, із зайвими, чужими чи незавантаженими файлами не здати', () =>
  inTransaction(db, async ({ as, server }) => {
    const paths = await uploaded(as, 'solo', id.soloWork, 11)
    const [foreign] = await uploaded(as, 'otherSolo', id.otherWork)
    for (const [list, code] of [
      ['[]', '22023'],
      [null, '22023'],
      ['{}', '22023'],
      [files(...paths), '22023'],
      [files(pathFor(id.soloWork)), 'P0002'],
      [files(paths[0], foreign), 'P0002'],
      [files('щось'), 'P0002'],
      [JSON.stringify([{}]), 'P0002'],
      [files(paths[0], paths[0]), '23505'],
    ]) {
      const answer = await as('solo', submit, [
        id.soloWork,
        randomUUID(),
        null,
        list,
      ])
      assert.equal(answer.error, code, String(list))
    }
    assert.equal((await attempts(server, id.soloWork)).length, 0)
    assert.equal(await status(server, id.soloWork), 'assigned')
  }))

test('чужу, надіслану й перевірену роботу не здати', () =>
  inTransaction(db, async ({ as }) => {
    for (const [who, work, code] of [
      ['solo', id.otherWork, '42501'],
      ['hanna', id.hlibWork, '42501'],
      ['teacher', id.soloWork, '42501'],
      ['admin', id.soloWork, '42501'],
      ['disabledStudent', id.soloWork, '42501'],
      ['anon', id.soloWork, '42501'],
      ['hanna', id.hannaWork, '22023'],
      ['hlib', id.hlibWork, '22023'],
    ]) {
      const answer = await as(who, submit, [
        work,
        randomUUID(),
        null,
        files(pathFor(work)),
      ])
      assert.equal(answer.error, code, who)
    }
  }))

test('покинуті файли бачить лише той, хто їх завантажив', () =>
  inTransaction(db, async ({ as, server }) => {
    const [old, sent] = await uploaded(as, 'solo', id.soloWork, 2)
    await server(
      "update storage.objects set created_at = now() - interval '2 hours'",
    )
    await uploaded(as, 'solo', id.soloWork) // свіжий: ще завантажується
    await as('solo', submit, [id.soloWork, randomUUID(), null, files(sent)])
    const list = async (who) =>
      (await as(who, 'select abandoned_homework_uploads() as path')).rows
    assert.deepEqual(await list('solo'), [{ path: old }])
    for (const who of ['otherSolo', 'teacher', 'admin', 'disabledStudent']) {
      assert.deepEqual(await list(who), [], who)
    }
  }))
