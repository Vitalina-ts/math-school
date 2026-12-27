import { URL } from 'node:url'
import { readdir, readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'

const migrations = new URL('../../supabase/migrations/', import.meta.url)

/*
 * Те, що в справжньому проєкті створює Supabase: ролі, auth.users, auth.uid()
 * і стандартні дозволи на все у схемі public. Міграції мають їх забрати.
 */
const supabaseStub = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as $$
    select (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid
  $$;
  grant usage on schema auth, public to anon, authenticated, service_role;
  grant execute on function auth.uid() to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
`

const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

/** Вигадані люди. Ганна й Гліб — в одній групі, решта не повʼязані. */
export const id = {
  admin: uuid(1),
  teacher: uuid(2),
  otherTeacher: uuid(3),
  disabledTeacher: uuid(4),
  solo: uuid(11), // індивідуально у teacher
  otherSolo: uuid(12), // індивідуально в otherTeacher
  hanna: uuid(13), // група teacher
  hlib: uuid(14), // та сама група
  disabledStudent: uuid(15), // індивідуально у teacher, вхід вимкнено
  orphan: uuid(16), // індивідуально в disabledTeacher
  group: uuid(21),
  otherGroup: uuid(22),
  lead: uuid(31),
  soloLesson: uuid(41),
  otherLesson: uuid(42),
  groupLesson: uuid(43),
  oldGroupLesson: uuid(44), // до того, як Ганна й Гліб прийшли в групу
  soloTask: uuid(51),
  otherTask: uuid(52),
  groupTask: uuid(53),
  soloWork: uuid(61),
  otherWork: uuid(62),
  hannaWork: uuid(63),
  hlibWork: uuid(64),
  soloNote: uuid(71),
  otherNote: uuid(72),
  adminNote: uuid(73),
}

const people = [
  ['admin', 'admin', true],
  ['teacher', 'teacher', true],
  ['otherTeacher', 'teacher', true],
  ['disabledTeacher', 'teacher', false],
  ['solo', 'student', true],
  ['otherSolo', 'student', true],
  ['hanna', 'student', true],
  ['hlib', 'student', true],
  ['disabledStudent', 'student', false],
  ['orphan', 'student', true],
]

const seed = `
  ${people
    .map(
      ([name, role, active]) => `
        insert into auth.users values ('${id[name]}', '${name}@example.test');
        insert into profiles (id, role, first_name, last_name, is_active)
          values ('${id[name]}', '${role}', '${name}', 'Тест', ${active});`,
    )
    .join('')}
  insert into students (id, grade, contact, format, teacher_id) values
    ('${id.solo}', 9, '@solo', 'individual', '${id.teacher}'),
    ('${id.otherSolo}', 9, '@other', 'individual', '${id.otherTeacher}'),
    ('${id.hanna}', 10, '@hanna', 'group', null),
    ('${id.hlib}', 10, '@hlib', 'group', null),
    ('${id.disabledStudent}', 8, '@disabled', 'individual', '${id.teacher}'),
    ('${id.orphan}', 8, '@orphan', 'individual', '${id.disabledTeacher}');
  insert into groups (id, name, teacher_id) values
    ('${id.group}', 'НМТ', '${id.teacher}'),
    ('${id.otherGroup}', 'Олімпіадна', '${id.otherTeacher}');
  insert into group_members (group_id, student_id, joined_at) values
    ('${id.group}', '${id.hanna}', now() - interval '10 days'),
    ('${id.group}', '${id.hlib}', now() - interval '10 days');
  insert into leads (id, name, contact, consent) values ('${id.lead}', 'Заявник', '@lead', true);
  insert into lessons (id, type, teacher_id, student_id, group_id, starts_at) values
    ('${id.soloLesson}', 'individual', '${id.teacher}', '${id.solo}', null, now() + interval '1 day'),
    ('${id.otherLesson}', 'individual', '${id.otherTeacher}', '${id.otherSolo}', null, now() + interval '1 day'),
    ('${id.groupLesson}', 'group', '${id.teacher}', null, '${id.group}', now() + interval '1 day'),
    ('${id.oldGroupLesson}', 'group', '${id.teacher}', null, '${id.group}', now() - interval '30 days');
  insert into assignments (id, teacher_id, group_id, title) values
    ('${id.soloTask}', '${id.teacher}', null, 'Дроби'),
    ('${id.otherTask}', '${id.otherTeacher}', null, 'Відсотки'),
    ('${id.groupTask}', '${id.teacher}', '${id.group}', 'Похідна');
  insert into submissions (id, assignment_id, student_id, status, grade) values
    ('${id.soloWork}', '${id.soloTask}', '${id.solo}', 'assigned', null),
    ('${id.otherWork}', '${id.otherTask}', '${id.otherSolo}', 'assigned', null),
    ('${id.hannaWork}', '${id.groupTask}', '${id.hanna}', 'submitted', null),
    ('${id.hlibWork}', '${id.groupTask}', '${id.hlib}', 'reviewed', 55);
  insert into submission_files (submission_id, path) values
    ('${id.soloWork}', 'solo/1.jpg'), ('${id.otherWork}', 'other/1.jpg'),
    ('${id.hannaWork}', 'hanna/1.jpg'), ('${id.hlibWork}', 'hlib/1.jpg');
  insert into private_notes (id, student_id, author_id, body) values
    ('${id.soloNote}', '${id.solo}', '${id.teacher}', 'Нотатка викладача'),
    ('${id.otherNote}', '${id.otherSolo}', '${id.otherTeacher}', 'Нотатка іншого'),
    ('${id.adminNote}', '${id.solo}', '${id.admin}', 'Нотатка адміністратора');
`

export async function createDatabase() {
  const pg = await PGlite.create()
  await pg.exec(supabaseStub)
  for (const file of (await readdir(migrations)).sort()) {
    await pg.exec(await readFile(new URL(file, migrations), 'utf8'))
  }
  await pg.exec(seed)
  return pg
}

/** Обгортка на один тест: усі зміни після нього відкочуються. */
export async function inTransaction(pg, run) {
  await pg.exec('begin')
  try {
    await run({
      /** Запит від сервера, повз правила: підготувати дані або перевірити результат. */
      async server(sql, params) {
        await pg.exec('reset role')
        return (await pg.query(sql, params)).rows
      },
      /** Запит так, як його виконує API: від anon або від людини з токеном. */
      async as(who, sql, params) {
        const claims = who === 'anon' ? '' : JSON.stringify({ sub: id[who] })
        await pg.query(`select set_config('request.jwt.claims', $1, true)`, [
          claims,
        ])
        await pg.exec(
          `set local role ${who === 'anon' ? 'anon' : 'authenticated'}; savepoint attempt`,
        )
        try {
          const result = await pg.query(sql, params)
          return { rows: result.rows, changed: result.affectedRows ?? 0 }
        } catch (error) {
          await pg.exec('rollback to savepoint attempt')
          return {
            error: error.code,
            message: error.message,
            rows: [],
            changed: 0,
          }
        }
      },
    })
  } finally {
    await pg.exec('rollback')
  }
}
