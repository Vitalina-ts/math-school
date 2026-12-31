import { URL } from 'node:url'
import { readdir, readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'

const migrations = new URL('../../supabase/migrations/', import.meta.url)

/*
 * Те, що в справжньому проєкті створює Supabase: ролі, auth.users, auth.uid()
 * і стандартні дозволи на все у схемі public. Міграції мають їх забрати.
 */
const supabaseStub = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  create schema extensions;
  create extension pgcrypto with schema extensions;
  create schema auth;
  create table auth.users (
    id uuid primary key, email text, instance_id uuid, aud text, role text,
    encrypted_password text, email_confirmed_at timestamptz,
    raw_app_meta_data jsonb, raw_user_meta_data jsonb,
    created_at timestamptz, updated_at timestamptz, confirmation_token text,
    recovery_token text, email_change_token_new text, email_change text
  );
  create table auth.identities (
    user_id uuid references auth.users (id) on delete cascade, provider text,
    provider_id text, identity_data jsonb, last_sign_in_at timestamptz,
    created_at timestamptz, updated_at timestamptz
  );
  create function auth.uid() returns uuid language sql stable as $$
    select (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid
  $$;
  grant usage on schema auth, public to anon, authenticated, service_role;
  grant execute on function auth.uid() to anon, authenticated, service_role;
  create schema storage;
  create table storage.buckets (
    id text primary key, name text not null, public boolean not null,
    file_size_limit bigint, allowed_mime_types text[]
  );
  create table storage.objects (
    bucket_id text references storage.buckets (id), name text, owner_id text,
    created_at timestamptz not null default now(), primary key (bucket_id, name)
  );
  alter table storage.objects enable row level security;
  grant usage on schema storage to anon, authenticated;
  grant select, insert, delete on storage.objects to anon, authenticated;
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
  hannaAttempt: uuid(71), // здано, ще не перевірено
  hlibAttempt: uuid(72), // оцінено
  otherAttempt: uuid(73), // повернуто
  soloNote: uuid(81),
  otherNote: uuid(82),
  adminNote: uuid(83),
  loggedError: uuid(91),
  adminNews: uuid(92),
  teacherNews: uuid(93),
  otherTeacherNews: uuid(94),
  soloNews: uuid(95),
  hannaNews: uuid(96),
  hlibNews: uuid(97),
  disabledTeacherNews: uuid(98),
  disabledStudentNews: uuid(99),
  teacherHours: uuid(101),
  otherTeacherHours: uuid(102),
  disabledTeacherHours: uuid(103),
  teacherOff: uuid(104),
  otherTeacherOff: uuid(105),
  soloMaterial: uuid(121), // у завданні soloTask
  groupMaterial: uuid(122), // у groupTask, з бібліотеки прибрано
  freeMaterial: uuid(123), // нікому не призначено
  oldMaterial: uuid(124), // не призначено, прибрано
  soloMove: uuid(111),
  otherMove: uuid(112),
  soloPackage: uuid(131),
  soloPayment: uuid(132), // 1000 грн із 2800 за пакет
  oldSite: uuid(141), // опубліковано раніше
  liveSite: uuid(142), // зараз на сайті
  draftSite: uuid(143),
  oldPhoto: uuid(144),
  livePhoto: uuid(145),
  draftPhoto: uuid(146),
  teacherSet: uuid(151),
  otherTeacherSet: uuid(152),
  teacherGame: uuid(153),
  otherTeacherGame: uuid(154),
}

/** Найменші тексти сайту, які приймає база. */
export const siteContent = (title, path = null, alt = 'Фото') => ({
  hero: { title },
  benefits: { photo: { path, alt } },
  subjects: {},
  teachers: { items: [] },
  prices: {},
  contacts: {},
})
const site = (title, photo) => JSON.stringify(siteContent(title, id[photo]))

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
  insert into students (id, grade, telegram, format, teacher_id) values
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
  insert into leads (id, name, telegram, consent_at) values ('${id.lead}', 'Заявник', '@lead', now());
  insert into lessons (id, type, teacher_id, student_id, group_id, starts_at, ends_at)
    select l.id::uuid, l.type::lesson_type, l.teacher::uuid, l.student::uuid, l.grp::uuid,
      now() + l.shift::interval, now() + l.shift::interval + interval '1 hour'
    from (values
      ('${id.soloLesson}', 'individual', '${id.teacher}', '${id.solo}', null, '1 day'),
      ('${id.otherLesson}', 'individual', '${id.otherTeacher}', '${id.otherSolo}', null, '1 day'),
      ('${id.groupLesson}', 'group', '${id.teacher}', null, '${id.group}', '2 days'),
      ('${id.oldGroupLesson}', 'group', '${id.teacher}', null, '${id.group}', '-30 days')
    ) l (id, type, teacher, student, grp, shift);
  insert into lesson_notes (lesson_id, author_id, body) values
    ('${id.soloLesson}', '${id.teacher}', 'Нотатка до уроку'),
    ('${id.otherLesson}', '${id.otherTeacher}', 'Нотатка іншого'),
    ('${id.groupLesson}', '${id.teacher}', 'Нотатка про групу');
  insert into assignments (id, teacher_id, group_id, title) values
    ('${id.soloTask}', '${id.teacher}', null, 'Дроби'),
    ('${id.otherTask}', '${id.otherTeacher}', null, 'Відсотки'),
    ('${id.groupTask}', '${id.teacher}', '${id.group}', 'Похідна');
  insert into assignment_files (assignment_id, path, file_name) values
    ('${id.soloTask}', 'a/solo', '1.pdf'), ('${id.otherTask}', 'a/other', '1.pdf'),
    ('${id.groupTask}', 'a/group', '1.pdf');
  insert into storage.objects (bucket_id, name, owner_id)
    select 'library', unnest(array['${id.soloMaterial}', '${id.groupMaterial}',
      '${id.freeMaterial}', '${id.oldMaterial}']), '${id.admin}';
  insert into materials
    (id, title, topic, grade_from, grade_to, level, kind, source, file_name, archived_at) values
    ('${id.soloMaterial}', 'Дроби', 'Дроби', 5, 6, 'easy', 'notes', 'Тест', '1.pdf', null),
    ('${id.groupMaterial}', 'Похідна', 'НМТ', 10, 11, 'hard', 'tasks', 'Тест', '2.pdf', now()),
    ('${id.freeMaterial}', 'Кути', 'Геометрія', 7, 7, 'medium', 'test', 'Тест', '3.pdf', null),
    ('${id.oldMaterial}', 'Старе', 'Алгебра', 7, 9, 'medium', 'notes', 'Тест', '4.pdf', now());
  insert into assignment_materials (assignment_id, material_id) values
    ('${id.soloTask}', '${id.soloMaterial}'), ('${id.groupTask}', '${id.groupMaterial}');
  insert into submissions (id, assignment_id, student_id, status) values
    ('${id.soloWork}', '${id.soloTask}', '${id.solo}', 'assigned'),
    ('${id.otherWork}', '${id.otherTask}', '${id.otherSolo}', 'returned'),
    ('${id.hannaWork}', '${id.groupTask}', '${id.hanna}', 'submitted'),
    ('${id.hlibWork}', '${id.groupTask}', '${id.hlib}', 'reviewed');
  insert into submission_attempts
    (id, submission_id, number, result, score, teacher_comment, reviewed_at) values
    ('${id.hannaAttempt}', '${id.hannaWork}', 1, null, null, null, null),
    ('${id.hlibAttempt}', '${id.hlibWork}', 1, 'reviewed', 55, null, now()),
    ('${id.otherAttempt}', '${id.otherWork}', 1, 'returned', null, 'Перевір', now());
  insert into submission_files (attempt_id, path, file_name, position) values
    ('${id.hannaAttempt}', 's/hanna', '1.jpg', 1), ('${id.hlibAttempt}', 's/hlib', '1.jpg', 1),
    ('${id.otherAttempt}', 's/other', '1.jpg', 1);
  insert into student_notes (id, student_id, author_id, body) values
    ('${id.soloNote}', '${id.solo}', '${id.teacher}', 'Нотатка викладача'),
    ('${id.otherNote}', '${id.otherSolo}', '${id.otherTeacher}', 'Нотатка іншого'),
    ('${id.adminNote}', '${id.solo}', '${id.admin}', 'Нотатка адміністратора');
  insert into error_log (id, kind, page, version, message) values
    ('${id.loggedError}', 'page', '/student', 'dev', 'TypeError: failed');
  insert into working_hours (id, teacher_id, weekday, starts_at, ends_at) values
    ('${id.teacherHours}', '${id.teacher}', 1, '10:00', '18:00'),
    ('${id.otherTeacherHours}', '${id.otherTeacher}', 2, '10:00', '18:00'),
    ('${id.disabledTeacherHours}', '${id.disabledTeacher}', 3, '10:00', '18:00');
  insert into time_off (id, teacher_id, starts_on, ends_on) values
    ('${id.teacherOff}', '${id.teacher}', '2027-08-01', '2027-08-14'),
    ('${id.otherTeacherOff}', '${id.otherTeacher}', '2027-08-01', '2027-08-14');
  insert into reschedule_requests
    (id, lesson_id, student_id, teacher_id, asked_by, old_starts_at, old_ends_at,
     new_starts_at, new_ends_at, reason)
    select r.id::uuid, l.id, l.student_id, l.teacher_id, r.asked_by::uuid, l.starts_at, l.ends_at,
      l.starts_at + interval '7 days', l.ends_at + interval '7 days', 'Причина'
    from (values
      ('${id.soloMove}', '${id.soloLesson}', '${id.solo}'),
      ('${id.otherMove}', '${id.otherLesson}', '${id.otherTeacher}')
    ) r (id, lesson_id, asked_by) join lessons l on l.id = r.lesson_id::uuid;
  insert into student_prices (student_id, lesson_price) values ('${id.solo}', 40000);
  insert into charges (id, student_id, kind, amount, lessons, charged_on) values
    ('${id.soloPackage}', '${id.solo}', 'package', 280000, 8, '2026-01-10');
  insert into payments (id, student_id, kind, amount, paid_on, charge_id) values
    ('${id.soloPayment}', '${id.solo}', 'package', 100000, '2026-01-10', '${id.soloPackage}');
  insert into storage.objects (bucket_id, name, owner_id)
    select 'site', unnest(array['${id.oldPhoto}', '${id.livePhoto}', '${id.draftPhoto}']), '${id.admin}';
  insert into site_versions (id, content, published_at) values
    ('${id.oldSite}', '${site('Старе', 'oldPhoto')}', now() - interval '2 days'),
    ('${id.liveSite}', '${site('Живе', 'livePhoto')}', now() - interval '1 day'),
    ('${id.draftSite}', '${site('Чернетка', 'draftPhoto')}', null);
  insert into studio_sets (id, owner_id) values
    ('${id.teacherSet}', '${id.teacher}'), ('${id.otherTeacherSet}', '${id.otherTeacher}');
  insert into studio_set_versions (set_id, number, questions)
    select id, 1, '[{"id": "q1", "text": "7 × 8", "correct": "56", "wrong": ["54"]}]' from studio_sets;
  insert into studio_games (id, owner_id, set_id, title, speed, lives, hints, explanations) values
    ('${id.teacherGame}', '${id.teacher}', '${id.teacherSet}', 'Множення', 'calm', 3, true, true),
    ('${id.otherTeacherGame}', '${id.otherTeacher}', '${id.otherTeacherSet}', 'Дроби', 'fast', 1, false, false);
  -- Сповіщення, які створили самі ці дані, замінюємо на відомі.
  set constraints all immediate;
  delete from notifications;
  insert into notifications (id, user_id, kind, lead_id, submission_id, lesson_id) values
    ('${id.adminNews}', '${id.admin}', 'lead_new', '${id.lead}', null, null),
    ('${id.teacherNews}', '${id.teacher}', 'work_submitted', null, '${id.hannaWork}', null),
    ('${id.otherTeacherNews}', '${id.otherTeacher}', 'work_submitted', null, '${id.otherWork}', null),
    ('${id.soloNews}', '${id.solo}', 'homework_new', null, '${id.soloWork}', null),
    ('${id.hannaNews}', '${id.hanna}', 'lesson_new', null, null, '${id.groupLesson}'),
    ('${id.hlibNews}', '${id.hlib}', 'lesson_new', null, null, '${id.groupLesson}'),
    ('${id.disabledTeacherNews}', '${id.disabledTeacher}', 'lead_new', null, null, null),
    ('${id.disabledStudentNews}', '${id.disabledStudent}', 'lesson_new', null, null, null);
`

/** Порожня база з усіма міграціями. */
export async function createEmptyDatabase() {
  const pg = await PGlite.create({ extensions: { btree_gist, pgcrypto } })
  await pg.exec(supabaseStub)
  for (const file of (await readdir(migrations)).sort()) {
    await pg.exec(await readFile(new URL(file, migrations), 'utf8'))
  }
  return pg
}

export async function createDatabase() {
  const pg = await createEmptyDatabase()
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
            detail: error.detail,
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
