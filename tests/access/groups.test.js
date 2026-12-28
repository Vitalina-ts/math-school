import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createDatabase, id, inTransaction } from './db.js'

let pg
before(async () => {
  pg = await createDatabase()
})
after(() => pg.close())

const ok = (result) => {
  assert.equal(result.error, undefined, result.message)
  return result.rows
}
const add = async (as, group, student, change = false, who = 'admin') =>
  ok(
    await as(who, `select add_group_member($1, $2, $3) as result`, [
      group,
      student,
      change,
    ]),
  )[0].result
const remove = async (as, group, student, who = 'admin') =>
  ok(
    await as(who, `select remove_group_member($1, $2) as result`, [
      group,
      student,
    ]),
  )[0].result
const save = async (as, params, who = 'admin') =>
  ok(await as(who, `select * from save_group($1, $2, $3, $4, null)`, params))[0]
const memberships = (server, student) =>
  server(
    `select group_id, left_at is null as current from group_members
     where student_id = $1 order by joined_at, left_at nulls last`,
    [student],
  )

test('група: створити, змінити, лише увімкнений викладач і https', () =>
  inTransaction(pg, async ({ as }) => {
    const url = 'https://example.test/a'
    const created = await save(as, [null, 'Нова', id.teacher, url])
    assert.equal(created.result, 'saved')
    const change = [created.group_id, 'Інша', id.otherTeacher, null]
    assert.deepEqual(await save(as, change), created)
    const [group] = ok(
      await as('admin', `select * from list_groups() where id = $1`, [
        created.group_id,
      ]),
    )
    assert.equal(group.name, 'Інша')
    assert.equal(group.teacher_name, 'otherTeacher Тест')
    assert.equal(Number(group.member_count), 0)
    for (const teacher of [null, id.disabledTeacher, id.hanna]) {
      assert.equal(
        (await save(as, [null, 'x', teacher, null])).result,
        'teacher',
      )
    }
    const http = await as(
      'admin',
      `select save_group(null, 'x', $1, $2, null)`,
      [id.teacher, 'http://example.test'],
    )
    assert.equal(http.error, '23514')
  }))

test('список рахує учнів і майбутні уроки, закрита група лишається', () =>
  inTransaction(pg, async ({ as, server }) => {
    await server(`update groups set is_active = false where id = $1`, [
      id.group,
    ])
    const groups = ok(await as('admin', `select * from list_groups()`))
    const group = groups.at(-1)
    assert.equal(group.id, id.group, 'закриті — наприкінці')
    assert.equal(group.is_active, false)
    assert.equal(Number(group.member_count), 2)
    assert.equal(Number(group.planned_lesson_count), 1)
    assert.equal(Number(group.teacher_lesson_count), 1)
  }))

test('учня не можна додати у дві групи чи двічі в одну', () =>
  inTransaction(pg, async ({ as, server }) => {
    assert.equal(await add(as, id.otherGroup, id.hanna, true), 'busy')
    assert.equal(await add(as, id.group, id.hanna), 'member')
    assert.equal((await memberships(server, id.hanna)).length, 1)
    // Навіть повз функцію: другий рядок відхиляє сама база.
    const direct = await as(
      'admin',
      `insert into group_members (group_id, student_id) values ($1, $2)`,
      [id.otherGroup, id.hanna],
    )
    assert.equal(direct.error, '23505')
  }))

test('забрати учня й додати знову: новий рядок, історія лишається', () =>
  inTransaction(pg, async ({ as, server }) => {
    assert.equal(await remove(as, id.group, id.hanna), true)
    assert.equal(await remove(as, id.group, id.hanna), false)
    assert.equal(await add(as, id.group, id.hanna), 'added')
    assert.deepEqual(await memberships(server, id.hanna), [
      { group_id: id.group, current: false },
      { group_id: id.group, current: true },
    ])
    assert.equal(await remove(as, id.group, id.hanna), true)
    assert.equal(await add(as, id.otherGroup, id.hanna), 'added')
  }))

test('індивідуальний учень: лише зі згодою, формат і група разом', () =>
  inTransaction(pg, async ({ as, server }) => {
    const student = async () =>
      (
        await server(`select format, teacher_id from students where id = $1`, [
          id.solo,
        ])
      )[0]
    const before = { format: 'individual', teacher_id: id.teacher }
    assert.equal(await add(as, id.otherGroup, id.solo), 'format')
    assert.deepEqual(await student(), before)
    assert.equal(await add(as, id.otherGroup, id.solo, true), 'added')
    assert.deepEqual(await student(), { format: 'group', teacher_id: null })
    const sees = async (who) =>
      ok(await as(who, `select id from students where id = $1`, [id.solo]))
        .length
    assert.equal(await sees('teacher'), 0)
    assert.equal(await sees('otherTeacher'), 1)
  }))

test('якщо додати не вдалося, формат теж не змінюється', () =>
  inTransaction(pg, async ({ as, server }) => {
    await server(`
      create function fail() returns trigger language plpgsql as
        $$ begin raise exception 'збій'; end $$;
      `)
    await server(`create trigger fail before insert on group_members
      for each row execute function fail()`)
    const failed = await as('admin', `select add_group_member($1, $2, true)`, [
      id.group,
      id.solo,
    ])
    assert.notEqual(failed.error, undefined)
    const [row] = await server(`select format from students where id = $1`, [
      id.solo,
    ])
    assert.equal(row.format, 'individual')
  }))

test('у закриту групу й учня на паузі чи без доступу не додати', () =>
  inTransaction(pg, async ({ as, server }) => {
    assert.equal(await add(as, id.group, id.disabledStudent, true), 'inactive')
    await server(`update students set status = 'paused' where id = $1`, [
      id.solo,
    ])
    assert.equal(await add(as, id.group, id.solo, true), 'inactive')
    await server(`update students set status = 'active' where id = $1`, [
      id.solo,
    ])
    await server(`update groups set is_active = false where id = $1`, [
      id.group,
    ])
    assert.equal(await add(as, id.group, id.solo, true), 'closed')
  }))

test('викладач, учень і гість групами не керують', () =>
  inTransaction(pg, async ({ as }) => {
    for (const who of ['teacher', 'hanna', 'solo']) {
      assert.deepEqual(ok(await as(who, `select * from list_groups()`)), [])
      assert.equal(await add(as, id.group, id.solo, true, who), 'missing')
      assert.equal(await remove(as, id.group, id.hanna, who), false)
      const params = [id.group, 'x', id.teacher, null]
      assert.equal((await save(as, params, who)).result, 'missing')
    }
    for (const sql of [
      `select * from list_groups()`,
      `select * from my_group()`,
      `select add_group_member('${id.group}', '${id.solo}', true)`,
      `select remove_group_member('${id.group}', '${id.hanna}')`,
      `select * from save_group(null, 'x', '${id.teacher}', null, null)`,
    ]) {
      assert.equal((await as('anon', sql)).error, '42501', sql)
    }
  }))

test('учень бачить назву групи й викладача, але не інших учасників', () =>
  inTransaction(pg, async ({ as }) => {
    const mine = async (who) => ok(await as(who, `select * from my_group()`))
    assert.deepEqual(await mine('hanna'), [
      {
        name: 'НМТ',
        teacher_first_name: 'teacher',
        teacher_last_name: 'Тест',
      },
    ])
    for (const who of ['solo', 'teacher', 'admin']) {
      assert.deepEqual(await mine(who), [], who)
    }
    const members = ok(
      await as('hanna', `select student_id from group_members`),
    )
    assert.deepEqual(members, [{ student_id: id.hanna }])
    for (const table of ['students', 'profiles']) {
      assert.deepEqual(ok(await as('hanna', `select id from ${table}`)), [
        { id: id.hanna },
      ])
    }
    // Після виходу група зникає, а колишні одногрупники не зʼявляються.
    await remove(as, id.group, id.hanna)
    assert.deepEqual(await mine('hanna'), [])
    assert.equal(
      ok(await as('hanna', `select student_id from group_members`)).length,
      1,
    )
  }))
