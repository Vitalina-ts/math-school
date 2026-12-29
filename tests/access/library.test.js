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
const REFUSED = '22023'
const CHECK = '23514'
const check = (name, run) => test(name, () => inTransaction(pg, run))

const open = `select name from storage.objects where bucket_id = 'library' and name = $1`
const upload = `insert into storage.objects (bucket_id, name, owner_id) values ('library', $1, $2)`
const erase = `delete from storage.objects where bucket_id = 'library' and name = $1`
const add = `insert into materials
  (id, title, topic, grade_from, grade_to, level, kind, source, file_name)
  values ($1, 'Нове', 'Алгебра', $2, $3, 'easy', 'notes', 'Школа', 'Нове.pdf')`
const save = `select save_homework($1, $2, $3, null, 'Домашня', null, null, null, '[]', '{}', $4)`
const inTask = async (server, task) =>
  (
    await server(
      'select material_id from assignment_materials where assignment_id = $1',
      [task],
    )
  ).map((row) => row.material_id)

check('сховище закрите: тільки фото й PDF до 10 МБ', async ({ server }) => {
  const [bucket] = await server(
    `select * from storage.buckets where id = 'library'`,
  )
  assert.equal(bucket.public, false)
  assert.equal(Number(bucket.file_size_limit), 10 * 1024 * 1024)
  assert.equal(bucket.allowed_mime_types.length, 4)
})

const files = {
  admin: ['soloMaterial', 'groupMaterial', 'freeMaterial', 'oldMaterial'],
  teacher: ['soloMaterial', 'groupMaterial', 'freeMaterial'],
  otherTeacher: ['soloMaterial', 'freeMaterial'],
  solo: ['soloMaterial'],
  hanna: ['groupMaterial'],
  otherSolo: [],
  disabledTeacher: [],
  disabledStudent: [],
  anon: [],
}
for (const [who, allowed] of Object.entries(files)) {
  check(`${who} за точним шляхом відкриває лише дозволене`, async ({ as }) => {
    for (const name of files.admin) {
      const { rows } = await as(who, open, [id[name]])
      assert.equal(rows.length, allowed.includes(name) ? 1 : 0, name)
    }
  })
}

check('адміністратор додає, змінює і прибирає матеріал', async (t) => {
  const key = randomUUID()
  // Без файлу матеріалу не буває.
  assert.equal((await t.as('admin', add, [key, 5, 6])).error, DENIED)
  assert.equal((await t.as('admin', upload, [key, id.admin])).changed, 1)
  assert.equal((await t.as('admin', add, [key, 6, 5])).error, CHECK)
  assert.equal((await t.as('admin', add, [key, 5, 6])).changed, 1)
  assert.equal(
    (
      await t.as('admin', `update materials set title = 'Б' where id = $1`, [
        key,
      ])
    ).changed,
    1,
  )
  assert.equal(
    (
      await t.as(
        'admin',
        `update materials set archived_at = now() where id = $1`,
        [key],
      )
    ).changed,
    1,
  )
  assert.equal((await t.as('teacher', open, [key])).rows.length, 0)
  // Назву файлу, рядок і сам файл не змінює навіть адміністратор.
  assert.equal(
    (await t.as('admin', `update materials set file_name = 'x'`)).error,
    DENIED,
  )
  assert.equal((await t.as('admin', 'delete from materials')).error, DENIED)
  assert.equal((await t.as('admin', erase, [key])).changed, 0)
})

check('решта прямим запитом бібліотеку не змінює', async (t) => {
  const key = randomUUID()
  await t.server(upload, [key, id.teacher])
  for (const who of ['teacher', 'solo', 'disabledTeacher', 'anon']) {
    const own = randomUUID()
    assert.equal((await t.as(who, upload, [own, id[who]])).error, DENIED, who)
    assert.equal((await t.as(who, add, [key, 5, 6])).error, DENIED, who)
    for (const change of [`title = 'Б'`, 'archived_at = now()']) {
      const { changed } = await t.as(who, `update materials set ${change}`)
      assert.equal(changed, 0, who)
    }
    assert.equal((await t.as(who, 'delete from materials')).error, DENIED, who)
    assert.equal((await t.as(who, erase, [id.freeMaterial])).changed, 0, who)
    for (const sql of [
      `insert into assignment_materials values ('${id.soloTask}', '${id.freeMaterial}')`,
      'delete from assignment_materials',
    ])
      assert.equal((await t.as(who, sql)).error, DENIED, who)
  }
})

check('матеріал із домашки учень бачить лише після призначення', async (t) => {
  const task = randomUUID()
  await t.as('teacher', 'select reserve_homework($1)', [task])
  assert.equal((await t.as('solo', open, [id.freeMaterial])).rows.length, 0)
  const saved = await t.as('teacher', save, [
    task,
    true,
    id.solo,
    [id.freeMaterial, id.freeMaterial],
  ])
  assert.equal(saved.error, undefined, saved.message)
  assert.deepEqual(await inTask(t.server, task), [id.freeMaterial])
  assert.equal((await t.as('solo', open, [id.freeMaterial])).rows.length, 1)
  assert.equal((await t.as('hanna', open, [id.freeMaterial])).rows.length, 0)

  // Прибрали з бібліотеки: у заданому лишається, навіть після зміни завдання.
  await t.as(
    'admin',
    'update materials set archived_at = now() where id = $1',
    [id.freeMaterial],
  )
  assert.equal((await t.as('solo', open, [id.freeMaterial])).rows.length, 1)
  assert.equal(
    (await t.as('teacher', save, [task, false, null, [id.freeMaterial]])).error,
    undefined,
  )
  assert.equal(
    (await t.as('otherTeacher', open, [id.freeMaterial])).rows.length,
    0,
  )

  // null — запит зі старої вкладки, порожній перелік — прибрати все.
  await t.as('teacher', save, [task, false, null, null])
  assert.equal((await inTask(t.server, task)).length, 1)
  await t.as('teacher', save, [task, false, null, []])
  assert.equal((await inTask(t.server, task)).length, 0)
  assert.equal((await t.as('solo', open, [id.freeMaterial])).rows.length, 0)
})

check('прибраного або вигаданого матеріалу не додати', async (t) => {
  for (const material of [id.oldMaterial, randomUUID()]) {
    const task = randomUUID()
    await t.as('teacher', 'select reserve_homework($1)', [task])
    const result = await t.as('teacher', save, [
      task,
      true,
      id.solo,
      [id.soloMaterial, material],
    ])
    assert.equal(result.error, REFUSED)
    assert.equal(
      (await t.server('select 1 from assignments where id = $1', [task]))
        .length,
      0,
    )
  }
})

check('старий запит без матеріалів ще працює', async (t) => {
  const task = randomUUID()
  await t.as('teacher', 'select reserve_homework($1)', [task])
  const { error, message } = await t.as(
    'teacher',
    `select save_homework(p_id => $1, p_create => true, p_student_id => $2,
      p_group_id => null, p_title => 'Х', p_description => null, p_due_at => null,
      p_link_url => null, p_files => '[]', p_remove => '{}')`,
    [task, id.solo],
  )
  assert.equal(error, undefined, message)
})

check('видалення завдання матеріалу не чіпає', async (t) => {
  assert.equal(
    (await t.as('teacher', 'select delete_homework($1)', [id.soloTask])).error,
    undefined,
  )
  assert.equal((await t.as('teacher', open, [id.soloMaterial])).rows.length, 1)
  assert.equal((await t.as('solo', open, [id.soloMaterial])).rows.length, 0)
})

check('залишки перерваного додавання бачить лише адміністратор', async (t) => {
  const key = randomUUID()
  await t.server(
    `insert into storage.objects (bucket_id, name, owner_id, created_at)
     values ('library', $1, $2, now() - interval '2 hours')`,
    [key, id.admin],
  )
  const list = 'select * from abandoned_library_uploads() as name'
  assert.deepEqual((await t.as('admin', list)).rows, [{ name: key }])
  assert.deepEqual((await t.as('teacher', list)).rows, [])
  assert.equal((await t.as('admin', erase, [key])).changed, 1)
})
