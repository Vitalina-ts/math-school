import assert from 'node:assert/strict'
import { after, before, describe, test } from 'node:test'
import { createDatabase, id, inTransaction } from './db.js'

const DENIED = '42501' // insufficient_privilege: немає grant або порушено policy
const CHECK = '23514' // check_violation
const NEW_USER = '00000000-0000-4000-8000-000000000999'

let pg
before(async () => {
  pg = await createDatabase()
})
after(() => pg?.close())

const check = (name, run) => test(name, () => inTransaction(pg, run))

function denied(result, note = '') {
  assert.equal(
    result.error,
    DENIED,
    `${note} очікували відмову, отримали ${JSON.stringify(result)}`,
  )
}
/** Рядок не видно, тож запит проходить, але нічого не змінює. */
function untouched(result, note = '') {
  assert.equal(result.error, undefined, `${note} ${result.message}`)
  assert.equal(result.changed, 0, note)
}
function changed(result, count = 1) {
  assert.equal(result.error, undefined, result.message)
  assert.equal(result.changed, count)
}

/* Хто які рядки бачить, якщо попросити таблицю цілком. */
const staff = ['admin', 'teacher', 'otherTeacher', 'disabledTeacher']
const pupils = [
  'solo',
  'otherSolo',
  'hanna',
  'hlib',
  'disabledStudent',
  'orphan',
]
const works = ['soloWork', 'otherWork', 'hannaWork', 'hlibWork']
const attempts = ['otherAttempt', 'hannaAttempt', 'hlibAttempt']
const nothing = {
  profiles: [],
  students: [],
  student_notes: [],
  groups: [],
  group_members: [],
  leads: [],
  lessons: [],
  lesson_notes: [],
  assignments: [],
  assignment_files: [],
  submissions: [],
  submission_attempts: [],
  submission_files: [],
  error_log: [],
  notifications: [],
  working_hours: [],
  time_off: [],
  materials: [],
  assignment_materials: [],
  reschedule_requests: [],
  student_prices: [],
  charges: [],
  payments: [],
  site_versions: [],
  studio_sets: [],
  studio_set_versions: [],
  studio_games: [],
}
const tables = Object.keys(nothing)
const keyColumn = {
  group_members: 'student_id',
  lesson_notes: 'lesson_id',
  assignment_files: 'assignment_id',
  assignment_materials: 'assignment_id',
  submission_files: 'attempt_id',
  student_prices: 'student_id',
  studio_set_versions: 'set_id',
}
const visible = {
  admin: {
    profiles: [...staff, ...pupils],
    students: pupils,
    student_notes: ['soloNote', 'otherNote', 'adminNote'],
    groups: ['group', 'otherGroup'],
    group_members: ['hanna', 'hlib'],
    leads: ['lead'],
    lessons: ['soloLesson', 'otherLesson', 'groupLesson', 'oldGroupLesson'],
    lesson_notes: ['soloLesson', 'otherLesson', 'groupLesson'],
    assignments: ['soloTask', 'otherTask', 'groupTask'],
    assignment_files: ['soloTask', 'otherTask', 'groupTask'],
    submissions: works,
    submission_attempts: attempts,
    submission_files: attempts,
    error_log: ['loggedError'],
    notifications: ['adminNews'],
    working_hours: [
      'teacherHours',
      'otherTeacherHours',
      'disabledTeacherHours',
    ],
    time_off: ['teacherOff', 'otherTeacherOff'],
    materials: ['soloMaterial', 'groupMaterial', 'freeMaterial', 'oldMaterial'],
    assignment_materials: ['soloTask', 'groupTask'],
    reschedule_requests: ['soloMove', 'otherMove'],
    student_prices: ['solo'],
    charges: ['soloPackage'],
    payments: ['soloPayment'],
    site_versions: ['oldSite', 'liveSite', 'draftSite'],
    studio_sets: ['teacherSet', 'otherTeacherSet'],
    studio_set_versions: ['teacherSet', 'otherTeacherSet'],
    studio_games: ['teacherGame', 'otherTeacherGame'],
  },
  teacher: {
    ...nothing,
    profiles: ['teacher', 'solo', 'hanna', 'hlib', 'disabledStudent'],
    students: ['solo', 'hanna', 'hlib', 'disabledStudent'],
    student_notes: ['soloNote'],
    groups: ['group'],
    group_members: ['hanna', 'hlib'],
    lessons: ['soloLesson', 'groupLesson', 'oldGroupLesson'],
    lesson_notes: ['soloLesson', 'groupLesson'],
    assignments: ['soloTask', 'groupTask'],
    assignment_files: ['soloTask', 'groupTask'],
    submissions: ['soloWork', 'hannaWork', 'hlibWork'],
    submission_attempts: ['hannaAttempt', 'hlibAttempt'],
    submission_files: ['hannaAttempt', 'hlibAttempt'],
    notifications: ['teacherNews'],
    studio_sets: ['teacherSet'],
    studio_set_versions: ['teacherSet'],
    studio_games: ['teacherGame'],
    working_hours: ['teacherHours'],
    time_off: ['teacherOff'],
    materials: ['soloMaterial', 'groupMaterial', 'freeMaterial'],
    assignment_materials: ['soloTask', 'groupTask'],
    reschedule_requests: ['soloMove'],
  },
  otherTeacher: {
    ...nothing,
    profiles: ['otherTeacher', 'otherSolo'],
    students: ['otherSolo'],
    student_notes: ['otherNote'],
    groups: ['otherGroup'],
    lessons: ['otherLesson'],
    lesson_notes: ['otherLesson'],
    assignments: ['otherTask'],
    assignment_files: ['otherTask'],
    submissions: ['otherWork'],
    submission_attempts: ['otherAttempt'],
    submission_files: ['otherAttempt'],
    notifications: ['otherTeacherNews'],
    studio_sets: ['otherTeacherSet'],
    studio_set_versions: ['otherTeacherSet'],
    studio_games: ['otherTeacherGame'],
    working_hours: ['otherTeacherHours'],
    time_off: ['otherTeacherOff'],
    materials: ['soloMaterial', 'freeMaterial'],
    assignment_materials: [],
    reschedule_requests: ['otherMove'],
  },
  solo: {
    ...nothing,
    profiles: ['solo'],
    students: ['solo'],
    lessons: ['soloLesson'],
    assignments: ['soloTask'],
    assignment_files: ['soloTask'],
    submissions: ['soloWork'],
    notifications: ['soloNews'],
    materials: ['soloMaterial'],
    assignment_materials: ['soloTask'],
    reschedule_requests: ['soloMove'],
  },
  hanna: {
    ...nothing,
    profiles: ['hanna'],
    students: ['hanna'],
    groups: ['group'],
    group_members: ['hanna'],
    lessons: ['groupLesson'],
    assignments: ['groupTask'],
    assignment_files: ['groupTask'],
    submissions: ['hannaWork'],
    submission_attempts: ['hannaAttempt'],
    submission_files: ['hannaAttempt'],
    notifications: ['hannaNews'],
    materials: ['groupMaterial'],
    assignment_materials: ['groupTask'],
  },
  disabledTeacher: nothing,
  disabledStudent: nothing,
}

describe('Читання: кожен бачить рівно свої рядки', () => {
  for (const [who, expectedTables] of Object.entries(visible)) {
    for (const [table, expected] of Object.entries(expectedTables)) {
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
  for (const table of tables) {
    check(`відвідувач → ${table}: заборонено`, async ({ as }) => {
      denied(await as('anon', `select * from ${table}`))
    })
  }
})

describe('База закрита за замовчуванням', () => {
  check('перевірка читання охоплює всі 27 таблиць', async ({ server }) => {
    const rows = await server(
      `select tablename from pg_tables where schemaname = 'public'`,
    )
    assert.equal(rows.length, 27)
    assert.deepEqual(rows.map((row) => row.tablename).sort(), tables.sort())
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
    'без входу доступне лише опубліковане на сайті та гра за посиланням',
    async ({ server }) => {
      assert.deepEqual(
        await server(`
        select table_name, privilege_type from information_schema.column_privileges
        where grantee in ('anon', 'PUBLIC') and table_schema = 'public'`),
        [],
      )
      assert.deepEqual(
        await server(`
        select p.proname from pg_proc p
        where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace)
          and has_function_privilege('anon', p.oid, 'execute')
        order by 1`),
        [
          { proname: 'is_published_site_photo' },
          { proname: 'published_site' },
          { proname: 'shared_studio_game' },
        ],
      )
    },
  )
  check('токен без профілю не бачить нічого', async ({ server, as }) => {
    await server('delete from student_notes where author_id = $1', [id.admin])
    await server('delete from profiles where id = $1', [id.admin])
    for (const table of tables) {
      assert.deepEqual(
        (await as('admin', `select * from ${table}`)).rows,
        [],
        table,
      )
    }
  })
})

describe('role, is_active, teacher_id змінює лише адміністратор', () => {
  const protectedFields = [
    `update profiles set role = 'admin'`,
    `update profiles set role = 'teacher'`,
    `update profiles set is_active = not is_active`,
    `update profiles set first_name = 'x'`,
    `update students set teacher_id = null`,
    `update groups set teacher_id = teacher_id`,
  ]
  const snapshot = (server) =>
    server(`
      select p.id, p.role, p.is_active, p.first_name, s.teacher_id
      from profiles p left join students s on s.id = p.id order by p.id`)

  for (const who of [
    'solo',
    'hanna',
    'teacher',
    'otherTeacher',
    'disabledStudent',
    'disabledTeacher',
  ]) {
    check(`${who} не змінює їх ні собі, ні іншим`, async ({ as, server }) => {
      const was = await snapshot(server)
      for (const sql of protectedFields) untouched(await as(who, sql), sql)
      untouched(
        await as(who, `update profiles set role = 'admin' where id = $1`, [
          id[who],
        ]),
      )
      assert.deepEqual(await snapshot(server), was)
    })
    check(`${who} не створює і не видаляє профіль`, async ({ as, server }) => {
      await server(`insert into auth.users (id) values ($1)`, [NEW_USER])
      denied(
        await as(
          who,
          `insert into profiles (id, role, first_name, last_name) values ($1, 'admin', 'x', 'x')`,
          [NEW_USER],
        ),
      )
      denied(
        await as(
          who,
          `insert into profiles (id, role, first_name, last_name) values ($1, 'admin', 'x', 'x')
           on conflict (id) do update set role = 'admin'`,
          [id[who]],
        ),
      )
      denied(await as(who, `delete from profiles`))
    })
  }
  check('ніхто інший не додає учня, навіть собі', async ({ as, server }) => {
    await server(`insert into auth.users (id) values ($1)`, [NEW_USER])
    await server(
      `insert into profiles (id, role, first_name, last_name) values ($1, 'student', 'x', 'x')`,
      [NEW_USER],
    )
    for (const who of ['teacher', 'solo', 'disabledTeacher']) {
      denied(
        await as(
          who,
          `insert into students (id, grade, phone, format, teacher_id) values ($1, 5, '1', 'individual', $2)`,
          [NEW_USER, id.teacher],
        ),
      )
    }
  })
  check('відвідувач отримує відмову', async ({ as }) => {
    for (const sql of protectedFields) denied(await as('anon', sql), sql)
  })
  check('адміністратор змінює всі три', async ({ as }) => {
    const set = (sql, ...params) => as('admin', sql, params)
    changed(
      await set(`update profiles set role = 'teacher' where id = $1`, id.solo),
    )
    changed(
      await set(
        `update profiles set is_active = false where id = $1`,
        id.otherSolo,
      ),
    )
    changed(
      await set(
        `update students set teacher_id = $1 where id = $2`,
        id.otherTeacher,
        id.disabledStudent,
      ),
    )
    changed(
      await set(
        `update groups set teacher_id = $1 where id = $2`,
        id.otherTeacher,
        id.group,
      ),
    )
  })
  check(
    'роль береться з бази, а вимкнений акаунт її втрачає',
    async ({ server, as }) => {
      const role = async () =>
        (await as('solo', 'select private.my_role() as role')).rows[0].role
      assert.equal(await role(), 'student')
      await server(`update profiles set is_active = false where id = $1`, [
        id.solo,
      ])
      assert.equal(await role(), null)
    },
  )
})

describe('Учень', () => {
  check('не читає чуже за точним id', async ({ as }) => {
    for (const [table, row, key = 'id'] of [
      ['profiles', 'otherSolo'],
      ['profiles', 'teacher'],
      ['students', 'otherSolo'],
      ['groups', 'group'],
      ['lessons', 'otherLesson'],
      ['lesson_notes', 'soloLesson', 'lesson_id'],
      ['assignments', 'otherTask'],
      ['assignment_files', 'otherTask', 'assignment_id'],
      ['submissions', 'otherWork'],
      ['submission_attempts', 'otherAttempt'],
      ['submission_files', 'otherAttempt', 'attempt_id'],
      ['student_notes', 'soloNote'],
      ['student_notes', 'adminNote'],
      ['leads', 'lead'],
    ]) {
      const result = await as(
        'solo',
        `select * from ${table} where ${key} = $1`,
        [id[row]],
      )
      assert.equal(result.error, undefined, result.message)
      assert.deepEqual(result.rows, [], `${table}/${row}`)
    }
  })
  check('учні групи не бачать одне одного', async ({ as }) => {
    const queries = [
      `select * from profiles where id = $1`,
      `select * from students where id = $1`,
      `select * from group_members where student_id = $1`,
      `select * from submissions where student_id = $1`,
      `select g.name from groups g join group_members m on m.group_id = g.id where m.student_id = $1`,
    ]
    for (const [who, mate] of [
      ['hanna', 'hlib'],
      ['hlib', 'hanna'],
    ]) {
      for (const sql of queries) {
        const result = await as(who, sql, [id[mate]])
        assert.equal(result.error, undefined, result.message)
        assert.deepEqual(result.rows, [], `${who}: ${sql}`)
      }
      for (const table of ['submission_attempts', 'submission_files']) {
        const { rows } = await as(who, `select * from ${table}`)
        assert.equal(rows.length, 1, table)
        assert.equal(rows[0].id === id[`${mate}Attempt`], false)
        assert.notEqual(rows[0].attempt_id, id[`${mate}Attempt`])
      }
      assert.equal(
        (await as(who, 'select count(*)::int as n from group_members')).rows[0]
          .n,
        1,
      )
    }
  })
  check(
    'не змінює оцінку, стан, викладача, уроки чи завдання',
    async ({ as }) => {
      for (const who of ['solo', 'hanna', 'hlib']) {
        for (const sql of [
          `update submissions set status = 'reviewed'`,
          `update submission_attempts set score = 100`,
          `update submission_attempts set result = 'reviewed', score = 100, reviewed_at = now()`,
          `update submission_files set file_name = 'x'`,
          `update lessons set topic = 'x'`,
          `update students set teacher_id = null`,
          `update students set grade = 11`,
          `update assignments set title = 'x'`,
          `update group_members set left_at = now()`,
          `update student_notes set body = 'x'`,
          `update lesson_notes set body = 'x'`,
          `delete from assignments`,
          `delete from assignment_files`,
          `delete from student_notes`,
          `delete from lesson_notes`,
        ]) {
          untouched(await as(who, sql), `${who}: ${sql}`)
        }
        for (const table of [
          'submissions',
          'submission_attempts',
          'submission_files',
          'lessons',
          'group_members',
        ]) {
          denied(await as(who, `delete from ${table}`), table)
        }
      }
    },
  )
  check('не додає нічого, навіть собі', async ({ as }) => {
    for (const [sql, ...params] of [
      [
        `insert into group_members (group_id, student_id) values ($1, $2)`,
        id.otherGroup,
        id.hanna,
      ],
      [
        `insert into lessons (type, teacher_id, student_id, starts_at, ends_at)
         values ('individual', $1, $1, now(), now() + interval '1 hour')`,
        id.hanna,
      ],
      [
        `insert into submissions (assignment_id, student_id) values ($1, $2)`,
        id.otherTask,
        id.hanna,
      ],
      [
        `insert into submission_attempts (submission_id, number, result, score, reviewed_at)
         values ($1, 2, 'reviewed', 100, now())`,
        id.hannaWork,
      ],
      [
        `insert into submission_files (attempt_id, path, file_name, position) values ($1, 'x', 'x', 2)`,
        id.hannaAttempt,
      ],
      [
        `insert into assignments (teacher_id, title) values ($1, 'x')`,
        id.hanna,
      ],
      [
        `insert into assignment_files (assignment_id, path, file_name) values ($1, 'x', 'x')`,
        id.groupTask,
      ],
      [
        `insert into student_notes (student_id, body) values ($1, 'x')`,
        id.hanna,
      ],
      [
        `insert into lesson_notes (lesson_id, body) values ($1, 'x')`,
        id.oldGroupLesson,
      ],
      [`insert into groups (name, teacher_id) values ('x', $1)`, id.hanna],
      [`insert into leads (name, phone, consent_at) values ('x', '1', now())`],
    ]) {
      denied(await as('hanna', sql, params), sql)
    }
  })
  check('бачить уроки групи лише за час участі', async ({ as, server }) => {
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
  const addLesson = `
    insert into lessons (type, teacher_id, student_id, group_id, starts_at, ends_at)
    values ($1, $2, $3, $4, now() + $5::interval, now() + $5::interval + interval '1 hour')
    returning id`

  check('не читає чужого учня за точним id', async ({ as }) => {
    for (const [table, row, key = 'id'] of [
      ['profiles', 'otherSolo'],
      ['profiles', 'otherTeacher'],
      ['profiles', 'orphan'],
      ['students', 'otherSolo'],
      ['student_notes', 'otherNote'],
      ['student_notes', 'adminNote'],
      ['groups', 'otherGroup'],
      ['lessons', 'otherLesson'],
      ['lesson_notes', 'otherLesson', 'lesson_id'],
      ['assignments', 'otherTask'],
      ['assignment_files', 'otherTask', 'assignment_id'],
      ['submissions', 'otherWork'],
      ['submission_attempts', 'otherAttempt'],
      ['submission_files', 'otherAttempt', 'attempt_id'],
      ['leads', 'lead'],
    ]) {
      const result = await as(
        'teacher',
        `select * from ${table} where ${key} = $1`,
        [id[row]],
      )
      assert.equal(result.error, undefined, result.message)
      assert.deepEqual(result.rows, [], `${table}/${row}`)
    }
  })
  check('веде уроки лише своїх учнів і груп', async ({ as, server }) => {
    const add = (...params) => as('teacher', addLesson, params)
    changed(await add('individual', id.teacher, id.solo, null, '5 days'))
    changed(await add('group', id.teacher, null, id.group, '6 days'))
    denied(await add('individual', id.teacher, id.otherSolo, null, '7 days'))
    denied(await add('group', id.teacher, null, id.otherGroup, '7 days'))
    denied(await add('individual', id.otherTeacher, id.solo, null, '7 days'))

    const cancel = `update lessons set status = 'cancelled' where id = $1`
    changed(await as('teacher', cancel, [id.soloLesson]))
    untouched(await as('teacher', cancel, [id.otherLesson]))
    for (const [column, value] of [
      ['student_id', id.otherSolo],
      ['teacher_id', id.otherTeacher],
    ]) {
      denied(
        await as('teacher', `update lessons set ${column} = $1 where id = $2`, [
          value,
          id.soloLesson,
        ]),
        column,
      )
    }
    denied(await as('teacher', `delete from lessons`))

    const [lesson] = await server(
      `select updated_by from lessons where id = $1`,
      [id.soloLesson],
    )
    assert.equal(lesson.updated_by, id.teacher)
    denied(
      await as('teacher', `update lessons set updated_by = $1`, [id.admin]),
    )
  })
  check('веде нотатки лише до своїх уроків', async ({ as }) => {
    const add = `insert into lesson_notes (lesson_id, body) values ($1, 'x')`
    changed(await as('teacher', add, [id.oldGroupLesson]))
    denied(await as('otherTeacher', add, [id.soloLesson]))
    changed(
      await as(
        'teacher',
        `update lesson_notes set body = 'x' where lesson_id = $1`,
        [id.soloLesson],
      ),
    )
    untouched(
      await as(
        'teacher',
        `update lesson_notes set body = 'x' where lesson_id = $1`,
        [id.otherLesson],
      ),
    )
    untouched(
      await as('teacher', `delete from lesson_notes where lesson_id = $1`, [
        id.otherLesson,
      ]),
    )
  })
  check('задає завдання лише своїм учням', async ({ as }) => {
    const create = `insert into assignments (teacher_id, title, group_id) values ($1, 'Нове', $2) returning id`
    const give = `insert into submissions (assignment_id, student_id) values ($1, $2) returning id`
    const task = await as('teacher', create, [id.teacher, id.group])
    denied(task)
    denied(await as('teacher', give, [id.soloTask, id.hanna]))
    denied(await as('teacher', give, [id.soloTask, id.otherSolo]))
    denied(await as('teacher', give, [id.otherTask, id.solo]))
    denied(await as('teacher', create, [id.teacher, id.otherGroup]))
    denied(await as('teacher', create, [id.otherTeacher, null]))
    denied(
      await as(
        'teacher',
        `insert into submissions (assignment_id, student_id, status) values ($1, $2, 'reviewed')`,
        [id.soloTask, id.hanna],
      ),
    )
  })
  check(
    'не змінює і не видаляє завдання, яке вже здали',
    async ({ as, server }) => {
      const rename = `update assignments set title = 'x' where id = $1`
      const remove = `delete from assignments where id = $1`
      const addFile = `insert into assignment_files (assignment_id, path, file_name) values ($1, 'new', 'x')`
      for (const task of [id.groupTask, id.otherTask]) {
        untouched(await as('teacher', rename, [task]))
        untouched(await as('teacher', remove, [task]))
        denied(await as('teacher', addFile, [task]))
        untouched(
          await as(
            'teacher',
            `delete from assignment_files where assignment_id = $1`,
            [task],
          ),
        )
      }
      denied(await as('teacher', addFile, [id.soloTask]))
      changed(await as('teacher', rename, [id.soloTask]))
      changed(await as('teacher', remove, [id.soloTask]))
      assert.equal(
        (await server(`select count(*)::int as n from submissions`))[0].n,
        3,
      )
    },
  )
  check('не змінює стан, спроби й оцінки напряму', async ({ as }) => {
    untouched(await as('teacher', `update submissions set status = 'reviewed'`))
    untouched(await as('teacher', `update submission_attempts set score = 1`))
    untouched(
      await as('teacher', `update submission_files set file_name = 'x'`),
    )
    denied(
      await as(
        'teacher',
        `insert into submission_attempts (submission_id, number) values ($1, 1)`,
        [id.soloWork],
      ),
    )
    denied(
      await as(
        'teacher',
        `insert into submission_files (attempt_id, path, file_name, position) values ($1, 'x', 'x', 2)`,
        [id.hannaAttempt],
      ),
    )
  })
  check('не змінює людей і склад груп, не бачить заявок', async ({ as }) => {
    untouched(await as('teacher', `update students set grade = 1`))
    untouched(await as('teacher', `update groups set name = 'x'`))
    untouched(await as('teacher', `update group_members set left_at = now()`))
    untouched(await as('teacher', `update leads set status = 'rejected'`))
    untouched(await as('teacher', `delete from leads`))
    denied(
      await as(
        'teacher',
        `insert into group_members (group_id, student_id) values ($1, $2)`,
        [id.group, id.hanna],
      ),
    )
    denied(
      await as(
        'teacher',
        `insert into groups (name, teacher_id) values ('x', $1)`,
        [id.teacher],
      ),
    )
  })
  check('пише нотатки лише про своїх учнів і лише від себе', async ({ as }) => {
    const add = `insert into student_notes (student_id, body) values ($1, 'x')`
    changed(await as('teacher', add, [id.solo]))
    denied(await as('teacher', add, [id.otherSolo]))
    denied(
      await as(
        'teacher',
        `insert into student_notes (student_id, body, author_id) values ($1, 'x', $2)`,
        [id.solo, id.admin],
      ),
    )
    denied(
      await as(
        'teacher',
        `update student_notes set student_id = $1 where id = $2`,
        [id.otherSolo, id.soloNote],
      ),
    )
    untouched(
      await as('teacher', `update student_notes set body = 'x' where id = $1`, [
        id.adminNote,
      ]),
    )
    untouched(
      await as('teacher', `delete from student_notes where id = $1`, [
        id.otherNote,
      ]),
    )
  })
  check(
    'після зміни викладача новий бачить учня й роботи, попередній — ні',
    async ({ as }) => {
      changed(
        await as('admin', `update students set teacher_id = $1 where id = $2`, [
          id.teacher,
          id.otherSolo,
        ]),
      )
      for (const [table, row, key = 'id'] of [
        ['profiles', 'otherSolo'],
        ['students', 'otherSolo'],
        ['lessons', 'otherLesson'],
        ['submissions', 'otherWork'],
        ['submission_attempts', 'otherAttempt'],
        ['submission_files', 'otherAttempt', 'attempt_id'],
      ]) {
        const sql = `select * from ${table} where ${key} = $1`
        assert.equal(
          (await as('otherTeacher', sql, [id[row]])).rows.length,
          0,
          `попередній: ${table}`,
        )
        assert.equal(
          (await as('teacher', sql, [id[row]])).rows.length,
          1,
          `новий: ${table}`,
        )
      }
      for (const table of ['assignments', 'assignment_files']) {
        const key = keyColumn[table] ?? 'id'
        assert.equal(
          (
            await as('teacher', `select * from ${table} where ${key} = $1`, [
              id.otherTask,
            ])
          ).rows.length,
          1,
          table,
        )
      }
      /* Приватні нотатки попереднього викладача не бачить ніхто з двох. */
      for (const who of ['teacher', 'otherTeacher']) {
        assert.deepEqual(
          (
            await as(who, `select id from student_notes where id = $1`, [
              id.otherNote,
            ])
          ).rows,
          [],
        )
        assert.deepEqual(
          (
            await as(who, `select * from lesson_notes where lesson_id = $1`, [
              id.otherLesson,
            ])
          ).rows,
          [],
        )
      }
      /* Забрати чужий урок собі, щоб відкрити нотатку, теж не можна. */
      untouched(
        await as(
          'teacher',
          `update lessons set teacher_id = $1 where id = $2`,
          [id.teacher, id.otherLesson],
        ),
      )
    },
  )
  check(
    'попередній викладач не змінює завдання учня, якого вже не веде',
    async ({ as }) => {
      changed(
        await as('admin', `update students set teacher_id = $1 where id = $2`, [
          id.otherTeacher,
          id.solo,
        ]),
      )
      untouched(
        await as(
          'teacher',
          `update assignments set title = 'x' where id = $1`,
          [id.soloTask],
        ),
      )
      untouched(
        await as('teacher', `update lessons set topic = 'x' where id = $1`, [
          id.soloLesson,
        ]),
      )
    },
  )
  check(
    'урок, переданий адміністратором, веде новий викладач',
    async ({ as }) => {
      changed(
        await as('admin', `update students set teacher_id = $1 where id = $2`, [
          id.otherTeacher,
          id.disabledStudent,
        ]),
      )
      changed(
        await as('admin', addLesson, [
          'individual',
          id.otherTeacher,
          id.disabledStudent,
          null,
          '9 days',
        ]),
      )
      changed(
        await as(
          'otherTeacher',
          `update lessons set topic = 'x' where student_id = $1`,
          [id.disabledStudent],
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
  check(
    'після закриття групи не бачить її учнів, але бачить історію',
    async ({ as }) => {
      changed(
        await as('admin', `update groups set is_active = false where id = $1`, [
          id.group,
        ]),
      )
      assert.deepEqual(
        (await as('teacher', `select id from students where format = 'group'`))
          .rows,
        [],
      )
      assert.deepEqual(
        (await as('teacher', `select id from group_members`)).rows,
        [],
      )
      assert.equal(
        (await as('teacher', `select id from lessons where type = 'group'`))
          .rows.length,
        2,
      )
      denied(
        await as('teacher', addLesson, [
          'group',
          id.teacher,
          null,
          id.group,
          '8 days',
        ]),
      )
      untouched(
        await as(
          'teacher',
          `update lessons set topic = 'x' where group_id = $1`,
          [id.group],
        ),
      )
      denied(
        await as(
          'teacher',
          `insert into assignments (teacher_id, title, group_id) values ($1, 'x', $2)`,
          [id.teacher, id.group],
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
      for (const table of tables) {
        assert.deepEqual(
          (await as('teacher', `select * from ${table}`)).rows,
          [],
          table,
        )
      }
      denied(
        await as('teacher', addLesson, [
          'individual',
          id.teacher,
          id.solo,
          null,
          '5 days',
        ]),
      )
      denied(
        await as(
          'teacher',
          `insert into assignments (teacher_id, title) values ($1, 'x')`,
          [id.teacher],
        ),
      )
      denied(
        await as(
          'teacher',
          `insert into student_notes (student_id, body) values ($1, 'x')`,
          [id.solo],
        ),
      )
      untouched(await as('teacher', `update lessons set topic = 'x'`))
      untouched(await as('teacher', `delete from assignments`))
      untouched(await as('teacher', `delete from lesson_notes`))
    },
  )
})

describe('Адміністратор', () => {
  check('додає в кожну таблицю', async ({ as, server }) => {
    await server(`insert into auth.users (id) values ($1)`, [NEW_USER])
    for (const [sql, ...params] of [
      [
        `insert into profiles (id, role, first_name, last_name) values ($1, 'student', 'x', 'x')`,
        NEW_USER,
      ],
      [
        `insert into students (id, grade, phone, format) values ($1, 5, '1', 'group')`,
        NEW_USER,
      ],
      [
        `insert into student_notes (student_id, body) values ($1, 'x')`,
        id.hanna,
      ],
      [`insert into groups (name, teacher_id) values ('x', $1)`, id.teacher],
      [
        `insert into group_members (group_id, student_id) values ($1, $2)`,
        id.group,
        NEW_USER,
      ],
      [`insert into leads (name, phone, consent_at) values ('x', '1', now())`],
      [
        `insert into lessons (type, teacher_id, student_id, starts_at, ends_at)
         values ('trial', $1, $2, now() + interval '5 days', now() + interval '5 days 1 hour')`,
        id.otherTeacher,
        id.otherSolo,
      ],
      [
        `insert into lesson_notes (lesson_id, body) values ($1, 'x')`,
        id.oldGroupLesson,
      ],
      [
        `insert into assignments (teacher_id, title) values ($1, 'x')`,
        id.teacher,
      ],
      [
        `insert into assignment_files (assignment_id, path, file_name) values ($1, 'x', 'x')`,
        id.soloTask,
      ],
      [
        `insert into submissions (assignment_id, student_id) values ($1, $2)`,
        id.soloTask,
        id.otherSolo,
      ],
      [
        `insert into submission_attempts (submission_id, number) values ($1, 1)`,
        id.soloWork,
      ],
      [
        `insert into submission_files (attempt_id, path, file_name, position) values ($1, 'x', 'x', 2)`,
        id.hannaAttempt,
      ],
    ]) {
      changed(await as('admin', sql, params))
    }
  })
  check('змінює всі рядки кожної таблиці', async ({ as, server }) => {
    for (const [table, set] of Object.entries({
      profiles: `last_name = 'x'`,
      students: `grade = 5`,
      student_notes: `body = 'x'`,
      groups: `name = 'x'`,
      group_members: `joined_at = joined_at`,
      leads: `admin_comment = 'x'`,
      lessons: `topic = 'x'`,
      lesson_notes: `body = 'x'`,
      assignments: `title = 'x'`,
      submissions: `status = status`,
      submission_attempts: `teacher_comment = 'x'`,
      submission_files: `file_name = 'x'`,
    })) {
      const [{ n }] = await server(`select count(*)::int as n from ${table}`)
      changed(
        await as('admin', `update ${table} set ${set}`),
        table === 'assignments' ? 1 : n,
      )
    }
  })
  check('не видаляє історію', async ({ as }) => {
    for (const table of [
      'profiles',
      'students',
      'groups',
      'group_members',
      'lessons',
      'submissions',
      'submission_attempts',
      'submission_files',
    ]) {
      denied(await as('admin', `delete from ${table}`), table)
    }
    /* Із трьох завдань видаляється лише те, яке ніхто не здав. */
    changed(await as('admin', `delete from assignments`))
    changed(await as('admin', `delete from student_notes`), 3)
    changed(await as('admin', `delete from lesson_notes`), 3)
    changed(await as('admin', `delete from leads`))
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
})

describe('Відвідувач без входу', () => {
  check('не робить нічого в жодній таблиці', async ({ as }) => {
    for (const table of tables) {
      denied(await as('anon', `delete from ${table}`))
      denied(await as('anon', `truncate ${table}`))
      denied(await as('anon', `insert into ${table} default values`))
    }
    denied(
      await as(
        'anon',
        `insert into leads (name, phone, consent_at) values ('x', '1', now())`,
      ),
    )
    denied(await as('anon', `select private.my_role()`))
  })
})
