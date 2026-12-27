import assert from 'node:assert/strict'
import { after, before, describe, test } from 'node:test'
import { createDatabase, id, inTransaction } from './db.js'

const DENIED = '42501' // insufficient_privilege: немає grant або порушено policy
const CHECK = '23514' // check_violation

let pg
before(async () => {
  pg = await createDatabase()
})
after(() => pg.close())

const check = (name, run) => test(name, () => inTransaction(pg, run))

function denied(result) {
  assert.equal(
    result.error,
    DENIED,
    `очікували відмову, отримали ${JSON.stringify(result)}`,
  )
}
/** Рядок не видно, тож запит проходить, але нічого не змінює. */
function untouched(result) {
  assert.equal(result.error, undefined, result.message)
  assert.equal(result.changed, 0)
}
function changed(result, count = 1) {
  assert.equal(result.error, undefined, result.message)
  assert.equal(result.changed, count)
}

/* Хто які рядки бачить, якщо попросити таблицю цілком. */
const everyone = ['admin', 'teacher', 'otherTeacher', 'disabledTeacher']
const pupils = [
  'solo',
  'otherSolo',
  'hanna',
  'hlib',
  'disabledStudent',
  'orphan',
]
const works = ['soloWork', 'otherWork', 'hannaWork', 'hlibWork']
const nothing = {
  profiles: [],
  students: [],
  groups: [],
  group_members: [],
  leads: [],
  lessons: [],
  assignments: [],
  submissions: [],
  submission_files: [],
  private_notes: [],
}
const keyColumn = {
  group_members: 'student_id',
  submission_files: 'submission_id',
}
const visible = {
  admin: {
    profiles: [...everyone, ...pupils],
    students: pupils,
    groups: ['group', 'otherGroup'],
    group_members: ['hanna', 'hlib'],
    leads: ['lead'],
    lessons: ['soloLesson', 'otherLesson', 'groupLesson', 'oldGroupLesson'],
    assignments: ['soloTask', 'otherTask', 'groupTask'],
    submissions: works,
    submission_files: works,
    private_notes: ['soloNote', 'otherNote', 'adminNote'],
  },
  teacher: {
    ...nothing,
    profiles: ['teacher', 'solo', 'hanna', 'hlib', 'disabledStudent'],
    students: ['solo', 'hanna', 'hlib', 'disabledStudent'],
    groups: ['group'],
    group_members: ['hanna', 'hlib'],
    lessons: ['soloLesson', 'groupLesson', 'oldGroupLesson'],
    assignments: ['soloTask', 'groupTask'],
    submissions: ['soloWork', 'hannaWork', 'hlibWork'],
    submission_files: ['soloWork', 'hannaWork', 'hlibWork'],
    private_notes: ['soloNote'],
  },
  otherTeacher: {
    ...nothing,
    profiles: ['otherTeacher', 'otherSolo'],
    students: ['otherSolo'],
    groups: ['otherGroup'],
    lessons: ['otherLesson'],
    assignments: ['otherTask'],
    submissions: ['otherWork'],
    submission_files: ['otherWork'],
    private_notes: ['otherNote'],
  },
  solo: {
    ...nothing,
    profiles: ['solo'],
    students: ['solo'],
    lessons: ['soloLesson'],
    assignments: ['soloTask'],
    submissions: ['soloWork'],
    submission_files: ['soloWork'],
  },
  hanna: {
    ...nothing,
    profiles: ['hanna'],
    students: ['hanna'],
    groups: ['group'],
    group_members: ['hanna'],
    lessons: ['groupLesson'],
    assignments: ['groupTask'],
    submissions: ['hannaWork'],
    submission_files: ['hannaWork'],
  },
  disabledTeacher: nothing,
  disabledStudent: nothing,
}

describe('Читання: кожен бачить рівно свої рядки', () => {
  for (const [who, tables] of Object.entries(visible)) {
    for (const [table, expected] of Object.entries(tables)) {
      check(`${who} → ${table}: ${expected.length}`, async ({ as }) => {
        const key = keyColumn[table] ?? 'id'
        const { rows, error, message } = await as(who, `select * from ${table}`)
        assert.equal(error, undefined, message)
        assert.deepEqual(
          rows.map((row) => row[key]).sort(),
          expected.map((name) => id[name]).sort(),
        )
      })
    }
  }
  for (const table of Object.keys(nothing)) {
    check(`відвідувач → ${table}: заборонено`, async ({ as }) => {
      denied(await as('anon', `select * from ${table}`))
    })
  }
})

describe('База закрита за замовчуванням', () => {
  check('перевірка читання охоплює всі таблиці', async ({ server }) => {
    const rows = await server(
      `select tablename from pg_tables where schemaname = 'public'`,
    )
    assert.deepEqual(
      rows.map((row) => row.tablename).sort(),
      Object.keys(nothing).sort(),
    )
  })
  check('RLS увімкнено на кожній таблиці', async ({ server }) => {
    const rows = await server(
      `select relname from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r','p') and not relrowsecurity`,
    )
    assert.deepEqual(rows, [])
  })
  check(
    'нова таблиця й функція без дозволів недоступні',
    async ({ server, as }) => {
      await server('create table future (secret text)')
      await server(
        'create function future_fn() returns int language sql as $$ select 1 $$',
      )
      for (const who of ['anon', 'solo', 'admin']) {
        denied(await as(who, 'select * from future'))
        denied(await as(who, 'select future_fn()'))
      }
    },
  )
  check(
    'самих дозволів на роль, створення профілю та submit_work зайвим немає',
    async ({ server }) => {
      const [rights] = await server(`select
      has_column_privilege('authenticated', 'profiles', 'role', 'update') as role,
      has_any_column_privilege('authenticated', 'profiles', 'insert') as profile,
      has_function_privilege('anon', 'submit_work(uuid, text)', 'execute') as submit`)
      assert.deepEqual(rights, { role: false, profile: false, submit: false })
    },
  )
  check(
    'відвідувачу доступна лише одна дія — додати заявку',
    async ({ server }) => {
      const rows = await server(`
      select distinct table_name || ':' || privilege_type as right
      from information_schema.column_privileges
      where grantee in ('anon', 'PUBLIC') and table_schema = 'public'`)
      assert.deepEqual(rows, [{ right: 'leads:INSERT' }])
    },
  )
  check('токен без профілю не бачить нічого', async ({ server, as }) => {
    await server('delete from private_notes where author_id = $1', [id.admin])
    await server('delete from profiles where id = $1', [id.admin])
    for (const table of Object.keys(nothing)) {
      assert.deepEqual(
        (await as('admin', `select * from ${table}`)).rows,
        [],
        table,
      )
    }
  })
})

describe('Роль', () => {
  for (const who of [
    'anon',
    'solo',
    'hanna',
    'teacher',
    'admin',
    'disabledStudent',
  ]) {
    check(`${who} не змінює роль`, async ({ as, server }) => {
      denied(
        await as(who, `update profiles set role = 'admin' where id = $1`, [
          id[who] ?? id.solo,
        ]),
      )
      denied(
        await as(who, `update profiles set role = 'admin', first_name = 'x'`),
      )
      const admins = await server(
        `select id from profiles where role = 'admin'`,
      )
      assert.deepEqual(admins, [{ id: id.admin }])
    })
    check(`${who} не створює і не видаляє профіль`, async ({ as }) => {
      denied(
        await as(
          who,
          `insert into profiles (id, role, first_name, last_name) values ($1, 'admin', 'x', 'x')`,
          ['00000000-0000-4000-8000-000000000999'],
        ),
      )
      denied(await as(who, `delete from profiles`))
    })
  }
  check(
    'роль береться з бази, а вимкнений акаунт її втрачає',
    async ({ server, as }) => {
      const { rows } = await as('solo', 'select private.my_role() as role')
      assert.equal(rows[0].role, 'student')
      await server(`update profiles set is_active = false where id = $1`, [
        id.solo,
      ])
      assert.equal(
        (await as('solo', 'select private.my_role() as role')).rows[0].role,
        null,
      )
    },
  )
  check('людина не вмикає собі доступ і не міняє своє імʼя', async ({ as }) => {
    untouched(
      await as(
        'disabledStudent',
        `update profiles set is_active = true where id = $1`,
        [id.disabledStudent],
      ),
    )
    untouched(await as('solo', `update profiles set first_name = 'x'`))
    untouched(await as('teacher', `update profiles set is_active = false`))
  })
})

describe('Учень', () => {
  check('не читає чуже за точним id', async ({ as }) => {
    for (const [table, row] of [
      ['profiles', 'otherSolo'],
      ['profiles', 'teacher'],
      ['students', 'otherSolo'],
      ['groups', 'group'],
      ['lessons', 'otherLesson'],
      ['assignments', 'otherTask'],
      ['submissions', 'otherWork'],
      ['private_notes', 'soloNote'],
      ['private_notes', 'adminNote'],
      ['leads', 'lead'],
    ]) {
      const result = await as('solo', `select * from ${table} where id = $1`, [
        id[row],
      ])
      assert.deepEqual(result.rows, [], `${table}/${row}`)
    }
  })
  check('учні групи не бачать одне одного', async ({ as }) => {
    const queries = [
      `select * from profiles where id = $1`,
      `select * from students where id = $1`,
      `select * from group_members where student_id = $1`,
      `select * from submissions where student_id = $1`,
      `select f.* from submission_files f join submissions s on s.id = f.submission_id where s.student_id = $1`,
      `select g.name from groups g join group_members m on m.group_id = g.id where m.student_id = $1`,
    ]
    for (const [who, mate] of [
      ['hanna', 'hlib'],
      ['hlib', 'hanna'],
    ]) {
      for (const sql of queries) {
        assert.deepEqual(
          (await as(who, sql, [id[mate]])).rows,
          [],
          `${who}: ${sql}`,
        )
      }
      assert.equal(
        (await as(who, 'select count(*)::int as n from group_members')).rows[0]
          .n,
        1,
      )
      denied(
        await as(
          who,
          `insert into submission_files (submission_id, path) values ($1, 'x')`,
          [id[`${mate}Work`]],
        ),
      )
      denied(await as(who, `select submit_work($1)`, [id[`${mate}Work`]]))
    }
  })
  check(
    'не змінює напряму оцінку, стан, заняття чи свої дані',
    async ({ as }) => {
      untouched(
        await as(
          'hanna',
          `update submissions set grade = 100, status = 'reviewed'`,
        ),
      )
      untouched(await as('hlib', `update submissions set grade = 100`))
      denied(
        await as('hanna', `update submissions set student_id = $1`, [id.hlib]),
      )
      untouched(await as('solo', `update lessons set topic = 'x'`))
      untouched(await as('solo', `update students set teacher_id = null`))
      untouched(await as('solo', `update assignments set title = 'x'`))
      untouched(await as('solo', `delete from assignments`))
      denied(await as('solo', `delete from submissions`))
      denied(await as('solo', `delete from lessons`))
    },
  )
  check(
    'не додає себе до групи, занять, завдань чи нотаток',
    async ({ as }) => {
      denied(
        await as(
          'hanna',
          `insert into group_members (group_id, student_id) values ($1, $2)`,
          [id.otherGroup, id.hanna],
        ),
      )
      denied(
        await as(
          'solo',
          `insert into lessons (type, student_id, starts_at) values ('individual', $1, now())`,
          [id.solo],
        ),
      )
      denied(
        await as(
          'solo',
          `insert into submissions (assignment_id, student_id) values ($1, $2)`,
          [id.otherTask, id.solo],
        ),
      )
      denied(await as('solo', `insert into assignments (title) values ('x')`))
      denied(
        await as(
          'solo',
          `insert into private_notes (student_id, body) values ($1, 'x')`,
          [id.solo],
        ),
      )
      denied(
        await as(
          'solo',
          `insert into groups (name, teacher_id) values ('x', $1)`,
          [id.solo],
        ),
      )
    },
  )
  check(
    'надсилає свою роботу, а після цього вже не змінює файли',
    async ({ as, server }) => {
      const addFile = [
        `insert into submission_files (submission_id, path) values ($1, 'solo/2.jpg')`,
        [id.soloWork],
      ]
      changed(await as('solo', ...addFile))
      assert.equal(
        (await as('solo', `select submit_work($1, 'Готово')`, [id.soloWork]))
          .error,
        undefined,
      )
      const [work] = await server(
        `select status, student_comment, submitted_at, grade from submissions where id = $1`,
        [id.soloWork],
      )
      assert.equal(work.status, 'submitted')
      assert.equal(work.student_comment, 'Готово')
      assert.ok(work.submitted_at)
      assert.equal(work.grade, null)
      denied(await as('solo', ...addFile))
      untouched(await as('solo', `delete from submission_files`))
      denied(await as('solo', `select submit_work($1)`, [id.soloWork]))
    },
  )
  check('не надсилає роботу без файлів', async ({ as }) => {
    changed(await as('solo', `delete from submission_files`))
    assert.equal(
      (await as('solo', `select submit_work($1)`, [id.soloWork])).error,
      CHECK,
    )
  })
  check('бачить заняття групи лише за час участі', async ({ as, server }) => {
    await server(
      `update group_members set left_at = now() where student_id = $1`,
      [id.hanna],
    )
    assert.deepEqual((await as('hanna', 'select id from lessons')).rows, [])
    assert.deepEqual((await as('hanna', 'select id from groups')).rows, [])
    assert.equal((await as('hlib', 'select id from lessons')).rows.length, 1)
  })
})

describe('Викладач', () => {
  check('веде заняття лише своїх учнів і груп', async ({ as }) => {
    const add = `insert into lessons (type, student_id, group_id, starts_at) values ($1, $2, $3, now()) returning id`
    changed(await as('teacher', add, ['individual', id.solo, null]))
    changed(await as('teacher', add, ['group', null, id.group]))
    denied(await as('teacher', add, ['individual', id.otherSolo, null]))
    denied(await as('teacher', add, ['group', null, id.otherGroup]))
    denied(
      await as(
        'teacher',
        `insert into lessons (type, teacher_id, student_id, starts_at) values ('individual', $1, $2, now())`,
        [id.otherTeacher, id.solo],
      ),
    )
    changed(
      await as(
        'teacher',
        `update lessons set status = 'cancelled' where id = $1`,
        [id.soloLesson],
      ),
    )
    untouched(
      await as(
        'teacher',
        `update lessons set status = 'cancelled' where id = $1`,
        [id.otherLesson],
      ),
    )
    denied(
      await as('teacher', `update lessons set student_id = $1 where id = $2`, [
        id.otherSolo,
        id.soloLesson,
      ]),
    )
    denied(await as('teacher', `delete from lessons`))
  })
  check('задає завдання лише своїм учням', async ({ as }) => {
    const give = `insert into submissions (assignment_id, student_id) values ($1, $2) returning id`
    const task = await as(
      'teacher',
      `insert into assignments (title, group_id) values ('Нове', $1) returning id`,
      [id.group],
    )
    changed(task)
    changed(await as('teacher', give, [task.rows[0].id, id.hanna]))
    denied(await as('teacher', give, [task.rows[0].id, id.otherSolo]))
    denied(await as('teacher', give, [id.otherTask, id.solo]))
    denied(
      await as(
        'teacher',
        `insert into assignments (title, group_id) values ('x', $1)`,
        [id.otherGroup],
      ),
    )
    denied(
      await as(
        'teacher',
        `insert into assignments (title, teacher_id) values ('x', $1)`,
        [id.otherTeacher],
      ),
    )
    denied(
      await as(
        'teacher',
        `insert into submissions (assignment_id, student_id, grade) values ($1, $2, 100)`,
        [id.soloTask, id.hanna],
      ),
    )
  })
  check(
    'не змінює і не видаляє завдання, яке вже здали',
    async ({ as, server }) => {
      untouched(
        await as(
          'teacher',
          `update assignments set title = 'x' where id = $1`,
          [id.groupTask],
        ),
      )
      untouched(
        await as('teacher', `delete from assignments where id = $1`, [
          id.groupTask,
        ]),
      )
      untouched(
        await as('teacher', `delete from assignments where id = $1`, [
          id.otherTask,
        ]),
      )
      changed(
        await as(
          'teacher',
          `update assignments set title = 'Дроби 2' where id = $1`,
          [id.soloTask],
        ),
      )
      changed(
        await as('teacher', `delete from assignments where id = $1`, [
          id.soloTask,
        ]),
      )
      assert.equal(
        (await server(`select count(*)::int as n from submissions`))[0].n,
        3,
      )
    },
  )
  check('оцінює лише здані роботи своїх учнів', async ({ as }) => {
    const grade = `update submissions set status = 'reviewed', grade = $1 where id = $2`
    changed(await as('teacher', grade, [90, id.hannaWork]))
    changed(
      await as(
        'teacher',
        `update submissions set status = 'returned', teacher_comment = 'Перевір знак' where id = $1`,
        [id.hannaWork],
      ),
    )
    assert.equal((await as('teacher', grade, [101, id.hannaWork])).error, CHECK)
    assert.equal((await as('teacher', grade, [-1, id.hannaWork])).error, CHECK)
    assert.equal(
      (
        await as(
          'teacher',
          `update submissions set status = 'returned', teacher_comment = ' ' where id = $1`,
          [id.hannaWork],
        )
      ).error,
      CHECK,
    )
    untouched(await as('teacher', grade, [90, id.soloWork]))
    untouched(await as('otherTeacher', grade, [0, id.hannaWork]))
    denied(
      await as(
        'teacher',
        `update submissions set status = 'submitted' where id = $1`,
        [id.hannaWork],
      ),
    )
    denied(await as('teacher', `update submissions set student_comment = 'x'`))
  })
  check(
    'не змінює людей, склад груп і файли учнів, не бачить заявок',
    async ({ as }) => {
      untouched(
        await as('teacher', `update students set teacher_id = $1`, [
          id.teacher,
        ]),
      )
      untouched(
        await as('teacher', `update groups set teacher_id = $1`, [id.teacher]),
      )
      untouched(await as('teacher', `update group_members set left_at = now()`))
      denied(
        await as(
          'teacher',
          `insert into group_members (group_id, student_id) values ($1, $2)`,
          [id.group, id.hanna],
        ),
      )
      untouched(await as('teacher', `update leads set status = 'rejected'`))
      untouched(await as('teacher', `delete from submission_files`))
      denied(
        await as(
          'teacher',
          `insert into submission_files (submission_id, path) values ($1, 'x')`,
          [id.soloWork],
        ),
      )
    },
  )
  check('пише нотатки лише про своїх учнів і лише від себе', async ({ as }) => {
    const add = `insert into private_notes (student_id, body) values ($1, 'x')`
    changed(await as('teacher', add, [id.solo]))
    denied(await as('teacher', add, [id.otherSolo]))
    denied(
      await as(
        'teacher',
        `insert into private_notes (student_id, body, author_id) values ($1, 'x', $2)`,
        [id.solo, id.admin],
      ),
    )
    untouched(
      await as('teacher', `update private_notes set body = 'x' where id = $1`, [
        id.adminNote,
      ]),
    )
    untouched(
      await as('teacher', `delete from private_notes where id = $1`, [
        id.otherNote,
      ]),
    )
  })
  check(
    'після зміни викладача новий бачить учня й роботи, попередній — ні',
    async ({ as }) => {
      changed(
        await as('admin', `update students set teacher_id = $1 where id = $2`, [
          id.otherTeacher,
          id.solo,
        ]),
      )
      const queries = {
        profiles: [`select id from profiles where id = $1`, id.solo],
        students: [`select id from students where id = $1`, id.solo],
        lessons: [`select id from lessons where id = $1`, id.soloLesson],
        submissions: [`select id from submissions where id = $1`, id.soloWork],
        files: [
          `select id from submission_files where submission_id = $1`,
          id.soloWork,
        ],
      }
      for (const [name, [sql, key]] of Object.entries(queries)) {
        assert.equal(
          (await as('teacher', sql, [key])).rows.length,
          0,
          `попередній: ${name}`,
        )
        assert.equal(
          (await as('otherTeacher', sql, [key])).rows.length,
          1,
          `новий: ${name}`,
        )
      }
      assert.equal(
        (
          await as('otherTeacher', `select id from assignments where id = $1`, [
            id.soloTask,
          ])
        ).rows.length,
        1,
      )
      assert.equal(
        (await as('teacher', `select id from private_notes`)).rows.length,
        0,
      )
      assert.equal(
        (
          await as(
            'otherTeacher',
            `select id from private_notes where id = $1`,
            [id.soloNote],
          )
        ).rows.length,
        0,
      )
      untouched(
        await as(
          'teacher',
          `update assignments set title = 'x' where id = $1`,
          [id.soloTask],
        ),
      )
    },
  )
  check('після виходу учня з групи більше його не бачить', async ({ as }) => {
    changed(
      await as(
        'admin',
        'update group_members set left_at = now() where student_id = $1',
        [id.hanna],
      ),
    )
    for (const sql of [
      'select id from profiles where id = $1',
      'select id from students where id = $1',
      'select id from group_members where student_id = $1',
      'select id from submissions where student_id = $1',
    ]) {
      assert.deepEqual((await as('teacher', sql, [id.hanna])).rows, [], sql)
      assert.equal((await as('teacher', sql, [id.hlib])).rows.length, 1, sql)
    }
  })
  check('не записує заняття на іншого викладача', async ({ as }) => {
    denied(
      await as('teacher', 'update lessons set teacher_id = $1 where id = $2', [
        id.otherTeacher,
        id.soloLesson,
      ]),
    )
  })
  check(
    'після закриття групи не бачить її учнів, але бачить історію',
    async ({ as }) => {
      changed(
        await as('admin', `update groups set closed_at = now() where id = $1`, [
          id.group,
        ]),
      )
      assert.deepEqual(
        (await as('teacher', `select id from students where format = 'group'`))
          .rows,
        [],
      )
      assert.equal(
        (await as('teacher', `select id from lessons where type = 'group'`))
          .rows.length,
        2,
      )
      denied(
        await as(
          'teacher',
          `insert into lessons (type, group_id, starts_at) values ('group', $1, now())`,
          [id.group],
        ),
      )
    },
  )
  check(
    'вимкнений одразу втрачає і читання, і запис',
    async ({ as, server }) => {
      await server(`update profiles set is_active = false where id = $1`, [
        id.teacher,
      ])
      for (const table of Object.keys(nothing)) {
        assert.deepEqual(
          (await as('teacher', `select * from ${table}`)).rows,
          [],
          table,
        )
      }
      denied(
        await as(
          'teacher',
          `insert into lessons (type, student_id, starts_at) values ('individual', $1, now())`,
          [id.solo],
        ),
      )
      untouched(
        await as(
          'teacher',
          `update submissions set status = 'reviewed', grade = 1`,
        ),
      )
    },
  )
})

describe('Адміністратор', () => {
  check('керує учнями, групами, заявками й заняттями', async ({ as }) => {
    changed(
      await as('admin', `update students set status = 'paused' where id = $1`, [
        id.solo,
      ]),
    )
    changed(
      await as('admin', `update profiles set is_active = false where id = $1`, [
        id.solo,
      ]),
    )
    changed(
      await as(
        'admin',
        `update leads set status = 'contacted', admin_comment = 'x' where id = $1`,
        [id.lead],
      ),
    )
    changed(
      await as(
        'admin',
        `insert into groups (name, teacher_id) values ('Нова', $1) returning id`,
        [id.teacher],
      ),
    )
    changed(
      await as(
        'admin',
        `update lessons set status = 'cancelled' where id = $1`,
        [id.otherLesson],
      ),
    )
    changed(
      await as(
        'admin',
        `insert into private_notes (student_id, body) values ($1, 'x')`,
        [id.hanna],
      ),
    )
  })
  check('не поєднає групу з індивідуальним навчанням', async ({ as }) => {
    const join = [
      `insert into group_members (group_id, student_id) values ($1, $2)`,
      [id.otherGroup, id.solo],
    ]
    assert.equal((await as('admin', ...join)).error, CHECK)
    assert.equal(
      (
        await as(
          'admin',
          `update students set format = 'individual' where id = $1`,
          [id.hanna],
        )
      ).error,
      CHECK,
    )
    assert.equal(
      (
        await as('admin', `update students set teacher_id = $1 where id = $2`, [
          id.teacher,
          id.hanna,
        ])
      ).error,
      CHECK,
    )
    changed(
      await as(
        'admin',
        `update students set format = 'group', teacher_id = null where id = $1`,
        [id.solo],
      ),
    )
    changed(await as('admin', ...join))
  })
  check('читає чужі нотатки, але не змінює їх', async ({ as }) => {
    untouched(
      await as('admin', "update private_notes set body = 'x' where id = $1", [
        id.soloNote,
      ]),
    )
    untouched(
      await as('admin', 'delete from private_notes where id = $1', [
        id.soloNote,
      ]),
    )
    changed(
      await as('admin', "update private_notes set body = 'x' where id = $1", [
        id.adminNote,
      ]),
    )
  })
  check('не ставить оцінок і не видаляє історію', async ({ as }) => {
    untouched(
      await as(
        'admin',
        `update submissions set status = 'reviewed', grade = 100`,
      ),
    )
    denied(await as('admin', `insert into assignments (title) values ('x')`))
    untouched(await as('admin', `delete from assignments`))
    untouched(await as('admin', `delete from submission_files`))
    for (const table of [
      'lessons',
      'students',
      'groups',
      'group_members',
      'submissions',
      'leads',
    ]) {
      denied(await as('admin', `delete from ${table}`))
    }
  })
})

describe('Відвідувач без входу', () => {
  const add = `insert into leads (name, contact, consent) values ('Імʼя', '@contact', $1)`
  check(
    'додає заявку, а статус і час згоди ставить база',
    async ({ as, server }) => {
      changed(await as('anon', add, [true]))
      const [lead] = await server(
        `select status, consent_at from leads where contact = '@contact'`,
      )
      assert.equal(lead.status, 'new')
      assert.ok(lead.consent_at)
    },
  )
  check('не додає без згоди й не читає додане', async ({ as }) => {
    assert.equal((await as('anon', add, [false])).error, CHECK)
    denied(await as('anon', `${add} returning id`, [true]))
  })
  check('не задає службових полів', async ({ as }) => {
    denied(
      await as(
        'anon',
        `insert into leads (name, contact, consent, status) values ('x', 'x', true, 'active')`,
      ),
    )
    denied(
      await as(
        'anon',
        `insert into leads (name, contact, consent, admin_comment) values ('x', 'x', true, 'x')`,
      ),
    )
  })
  check('не змінює й не видаляє нічого в жодній таблиці', async ({ as }) => {
    for (const table of Object.keys(nothing)) {
      denied(await as('anon', `delete from ${table}`))
      denied(await as('anon', `truncate ${table}`))
      denied(await as('anon', `update ${table} set id = id`))
      if (table !== 'leads')
        denied(await as('anon', `insert into ${table} default values`))
    }
  })
  check('не викликає функцій', async ({ as }) => {
    denied(await as('anon', `select submit_work($1)`, [id.soloWork]))
    denied(await as('anon', `select private.my_role()`))
  })
})
