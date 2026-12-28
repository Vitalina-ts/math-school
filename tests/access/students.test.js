import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createDatabase, id, inTransaction } from './db.js'

let pg
before(async () => {
  pg = await createDatabase()
})
after(() => pg.close())

const list = `select * from list_students(p_search => $1, p_teacher_id => $2, p_format => $3, p_status => $4, p_page => $5)`
const find = async (as, { q = '', teacher, format, status, page = 1 } = {}) => {
  const result = await as('admin', list, [
    q,
    teacher ?? null,
    format ?? null,
    status ?? null,
    page,
  ])
  assert.equal(result.error, undefined, result.message)
  return result.rows
}
const names = (rows) => rows.map((row) => row.first_name).sort()

const save = `select update_student($1, $2, 'Тест', 8::smallint, null, null, '@nick', $3, $4, '#a9b8ff') as result`
const result = ({ rows, error, message }) => {
  assert.equal(error, undefined, message)
  return rows[0].result
}

test('фільтри працюють окремо й разом, вчителя групи теж знайдено', () =>
  inTransaction(pg, async ({ as }) => {
    assert.equal((await find(as)).length, 6)
    const mine = { teacher: id.teacher }
    assert.deepEqual(names(await find(as, mine)), [
      'disabledStudent',
      'hanna',
      'hlib',
      'solo',
    ])
    assert.deepEqual(names(await find(as, { ...mine, format: 'group' })), [
      'hanna',
      'hlib',
    ])
    assert.deepEqual(
      names(await find(as, { ...mine, format: 'group', q: 'han' })),
      ['hanna'],
    )
    assert.deepEqual(names(await find(as, { status: 'disabled' })), [
      'disabledStudent',
    ])
    assert.deepEqual(await find(as, { ...mine, status: 'paused' }), [])
    const [hanna] = await find(as, { q: 'hanna' })
    assert.equal(hanna.group_name, 'НМТ')
    assert.equal(hanna.teacher_name, 'teacher Тест')
  }))

test('пошук: регістр, порядок слів, апостроф і спецсимволи', () =>
  inTransaction(pg, async ({ as, server }) => {
    await server(
      `update profiles set first_name = 'Дем’ян', last_name = 'Їжак' where id = $1`,
      [id.solo],
    )
    for (const q of ["дем'ян", 'ЇЖАК', '  їжак   ДЕМʼ ', 'ем’я']) {
      assert.deepEqual(names(await find(as, { q })), ['Дем’ян'], q)
    }
    for (const q of ['%', '_', 'їжак петро'])
      assert.deepEqual(await find(as, { q }), [])
  }))

test('по 20 на сторінці, без повторів; завеликий номер — остання сторінка', () =>
  inTransaction(pg, async ({ as, server }) => {
    await server(`
      with new as (
        insert into auth.users (id, email)
        select gen_random_uuid(), 'n' || n || '@example.test' from generate_series(1, 39) n
        returning id
      ), people as (
        insert into profiles (id, role, first_name, last_name)
        select id, 'student', 'Однаковий', 'Учень' from new returning id
      )
      select 1`)
    await server(`insert into profiles (id, role, first_name, last_name)
      select u.id, 'student', 'Однаковий', 'Учень' from auth.users u
      where not exists (select 1 from profiles p where p.id = u.id)`)
    await server(`insert into students (id, grade, telegram, format)
      select p.id, 5, '@x', 'group' from profiles p
      where p.role = 'student' and not exists (select 1 from students s where s.id = p.id)`)
    const pages = []
    for (const page of [1, 2, 3]) pages.push(await find(as, { page }))
    assert.deepEqual(
      pages.map((rows) => rows.length),
      [20, 20, 5],
    )
    assert.equal(new Set(pages.flat().map((row) => row.id)).size, 45)
    assert.equal(Number(pages[0][0].total), 45)
    const last = await find(as, { page: 99 })
    assert.equal(Number(last[0].page), 3)
    assert.deepEqual(
      last.map((row) => row.id),
      pages[2].map((row) => row.id),
    )
    assert.equal((await find(as, { page: -1 })).length, 20)
  }))

test('викладач і учень через функції не бачать чужого', () =>
  inTransaction(pg, async ({ as }) => {
    const params = ['', null, null, null, 1]
    const teacher = await as('otherTeacher', list, params)
    assert.deepEqual(names(teacher.rows), ['otherSolo'])
    const student = await as('solo', list, params)
    assert.deepEqual(names(student.rows), ['solo'])
    assert.equal((await as('anon', list, params)).error, '42501')
    const other = await as('solo', `select * from get_student($1)`, [
      id.otherSolo,
    ])
    assert.deepEqual(other.rows, [])
  }))

test('профіль зберігає лише адміністратор', () =>
  inTransaction(pg, async ({ as, server }) => {
    const params = [id.solo, 'Нове', 'individual', id.teacher]
    for (const who of ['teacher', 'solo']) {
      assert.equal(result(await as(who, save, params)), 'missing')
    }
    assert.equal((await as('anon', save, params)).error, '42501')
    assert.equal(result(await as('admin', save, params)), 'saved')
    const [row] = await server(
      `select first_name, grade, telegram, color from students join profiles using (id) where id = $1`,
      [id.solo],
    )
    assert.deepEqual(row, {
      first_name: 'Нове',
      grade: 8,
      telegram: '@nick',
      color: '#a9b8ff',
    })
  }))

test('з групи на індивідуальне — лише після виходу з групи', () =>
  inTransaction(pg, async ({ as, server }) => {
    const params = [id.hanna, 'Ганна', 'individual', id.teacher]
    assert.equal(result(await as('admin', save, params)), 'group')
    const [{ first_name }] = await server(
      `select first_name from profiles where id = $1`,
      [id.hanna],
    )
    assert.equal(first_name, 'hanna', 'нічого не збережено наполовину')
    await server(
      `update group_members set left_at = now() where student_id = $1`,
      [id.hanna],
    )
    assert.equal(result(await as('admin', save, params)), 'saved')
  }))

test('викладач: обовʼязковий, увімкнений; у групі — порожній', () =>
  inTransaction(pg, async ({ as, server }) => {
    const change = async (student, format, teacher) =>
      result(await as('admin', save, [student, 'Імʼя', format, teacher]))
    assert.equal(await change(id.solo, 'individual', null), 'teacher')
    assert.equal(
      await change(id.solo, 'individual', id.disabledTeacher),
      'teacher',
    )
    assert.equal(await change(id.solo, 'individual', id.hanna), 'teacher')
    // Викладача вимкнули раніше: решту даних усе одно можна змінити.
    assert.equal(
      await change(id.orphan, 'individual', id.disabledTeacher),
      'saved',
    )
    assert.equal(await change(id.solo, 'group', id.teacher), 'saved')
    const [row] = await server(
      `select teacher_id from students where id = $1`,
      [id.solo],
    )
    assert.equal(row.teacher_id, null)
  }))

test('новий викладач бачить учня з історією, попередній — уже ні', () =>
  inTransaction(pg, async ({ as }) => {
    const params = [id.solo, 'solo', 'individual', id.otherTeacher]
    assert.equal(result(await as('admin', save, params)), 'saved')
    for (const [sql, key] of [
      [`select id from students where id = $1`, id.solo],
      [`select id from profiles where id = $1`, id.solo],
      [`select id from lessons where id = $1`, id.soloLesson],
      [`select id from submissions where id = $1`, id.soloWork],
    ]) {
      assert.equal((await as('otherTeacher', sql, [key])).rows.length, 1, sql)
      assert.equal((await as('teacher', sql, [key])).rows.length, 0, sql)
    }
  }))
