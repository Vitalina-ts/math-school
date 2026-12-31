-- Тестові дані: вигадані люди, уроки й домашки. Входи описано в README.
-- Запускає npm run db:reset, лише в локальній базі на цьому компʼютері.
-- Дати рахуються від поточного тижня за київським часом.

-- Запобіжник: ніколи не додавати вигадані акаунти поруч зі справжніми.
do $$
begin
  if exists (select 1 from auth.users) or exists (select 1 from public.leads) then
    raise exception 'База не порожня. Тестові дані додаються лише після npm run db:reset';
  end if;
end $$;

create temp table person (
  n int, role public.user_role, email text, first_name text, last_name text
);
insert into person values
  (1, 'admin', 'admin@example.test', 'Ірина', 'Тестова'),
  (2, 'teacher', 'teacher1@example.test', 'Олена', 'Тестова'),
  (3, 'teacher', 'teacher2@example.test', 'Андрій', 'Тестовий'),
  (11, 'student', 'student1@example.test', 'Марко', 'Перший'),
  (12, 'student', 'student2@example.test', 'Софія', 'Друга'),
  (13, 'student', 'student3@example.test', 'Данило', 'Третій'),
  (14, 'student', 'student4@example.test', 'Єва', 'Четверта'),
  (15, 'student', 'student5@example.test', 'Ґеник', 'Пʼятий'),
  (16, 'student', 'student6@example.test', 'Юлія', 'Шоста');

-- Короткі номери замість довгих id: pg_temp.uid(11) — перший учень.
create function pg_temp.uid(n int) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;

-- День поточного тижня (0 — понеділок, 7 — наступний, -7 — минулий), київський час.
create function pg_temp.kyiv(day int, at time) returns timestamptz language sql stable as $$
  select (date_trunc('week', now() at time zone 'Europe/Kyiv')::date + day + at)
    at time zone 'Europe/Kyiv'
$$;

-- ───────────── Входи ─────────────

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
)
select
  '00000000-0000-0000-0000-000000000000', pg_temp.uid(n), 'authenticated', 'authenticated',
  email, extensions.crypt('math-school-test', extensions.gen_salt('bf')), now(),
  '{"provider": "email", "providers": ["email"]}', '{}', now(), now(), '', '', '', ''
from person;

insert into auth.identities (
  user_id, provider, provider_id, identity_data, last_sign_in_at, created_at, updated_at
)
select
  pg_temp.uid(n), 'email', pg_temp.uid(n)::text,
  jsonb_build_object('sub', pg_temp.uid(n), 'email', email, 'email_verified', true),
  now(), now(), now()
from person;

-- ───────────── Люди та група ─────────────

insert into public.profiles (id, role, first_name, last_name)
select pg_temp.uid(n), role, first_name, last_name from person;

insert into public.students
  (id, grade, goal, telegram, format, teacher_id, color, parental_consent_at)
values
  (pg_temp.uid(11), 7, 'Підтягнути дроби', '@student1_test', 'individual', pg_temp.uid(2), '#a9b8ff', now()),
  (pg_temp.uid(12), 9, 'Геометрія', '@student2_test', 'individual', pg_temp.uid(2), '#9fe0c0', now()),
  (pg_temp.uid(13), 6, 'Полюбити математику', '@student3_test', 'individual', pg_temp.uid(3), '#ffb3b3', now()),
  (pg_temp.uid(14), 11, 'НМТ', '@student4_test', 'group', null, null, now()),
  (pg_temp.uid(15), 11, 'НМТ', '@student5_test', 'group', null, null, now()),
  (pg_temp.uid(16), 11, 'НМТ', '@student6_test', 'group', null, null, now());

insert into public.groups (id, name, teacher_id, lesson_url, color) values
  (pg_temp.uid(21), 'Підготовка до НМТ', pg_temp.uid(3), 'https://example.test/nmt', '#ffc48a');

insert into public.group_members (group_id, student_id, joined_at)
select pg_temp.uid(21), pg_temp.uid(n), pg_temp.kyiv(-28, '12:00')
from generate_series(14, 16) n;

insert into public.student_notes (student_id, author_id, body) values
  (pg_temp.uid(11), pg_temp.uid(2), 'Приватна нотатка: швидко втомлюється, робити перерви.'),
  (pg_temp.uid(14), pg_temp.uid(3), 'Приватна нотатка: повторити тригонометрію.');

-- ───────────── Уроки: минулий, цей і наступний тижні ─────────────

with week (shift) as (values (-7), (0), (7)),
plan (type, teacher, student, grp, day, at, topic) as (values
  ('individual'::public.lesson_type, 2, 11, null::int, 0, '16:00'::time, 'Дроби'),
  ('individual', 2, 12, null, 2, '17:00', 'Подібні трикутники'),
  ('individual', 3, 13, null, 1, '15:30', 'Рівняння'),
  ('group', 3, null, 21, 3, '18:00', 'Похідна')
)
insert into public.lessons
  (type, teacher_id, student_id, group_id, starts_at, ends_at, topic, preparation, lesson_url, series_id, status)
select
  type, pg_temp.uid(teacher), pg_temp.uid(student), pg_temp.uid(grp),
  pg_temp.kyiv(day + shift, at), pg_temp.kyiv(day + shift, at) + interval '1 hour',
  topic, 'Зошит і ручка', 'https://example.test/lesson',
  pg_temp.uid(100 + coalesce(student, grp)),
  (case when pg_temp.kyiv(day + shift, at) + interval '1 hour' < now()
    then 'done' else 'planned' end)::public.lesson_status
from plan cross join week;

-- Пробний, пропущений і скасований.
insert into public.lessons
  (id, type, teacher_id, student_id, starts_at, ends_at, topic, status)
values
  (pg_temp.uid(41), 'trial', pg_temp.uid(3), pg_temp.uid(13),
    pg_temp.kyiv(-6, '12:00'), pg_temp.kyiv(-6, '12:30'), 'Знайомство', 'done'),
  (pg_temp.uid(42), 'individual', pg_temp.uid(2), pg_temp.uid(11),
    pg_temp.kyiv(-4, '16:00'), pg_temp.kyiv(-4, '17:00'), 'Відсотки', 'missed'),
  (pg_temp.uid(43), 'individual', pg_temp.uid(2), pg_temp.uid(12),
    pg_temp.kyiv(8, '12:00'), pg_temp.kyiv(8, '13:00'), 'Коло', 'cancelled');

insert into public.lesson_notes (lesson_id, author_id, body) values
  (pg_temp.uid(42), pg_temp.uid(2), 'Приватна нотатка: не попередили про пропуск.');

-- ───────────── Домашки в усіх станах ─────────────

insert into public.assignments (id, teacher_id, group_id, title, description, due_at) values
  (pg_temp.uid(51), pg_temp.uid(2), null, 'Дроби: 5 прикладів', 'Сторінка 12, № 1–5', pg_temp.kyiv(9, '20:00')),
  (pg_temp.uid(52), pg_temp.uid(2), null, 'Прострочене завдання', 'Повторити відсотки', pg_temp.kyiv(-3, '20:00')),
  (pg_temp.uid(53), pg_temp.uid(2), null, 'Подібні трикутники', 'Розвʼязати 3 задачі', pg_temp.kyiv(8, '20:00')),
  (pg_temp.uid(54), pg_temp.uid(3), null, 'Рівняння', 'Без терміну', null),
  (pg_temp.uid(55), pg_temp.uid(3), pg_temp.uid(21), 'Похідна', 'Тест НМТ, варіант 1', pg_temp.kyiv(10, '20:00'));

insert into public.submissions (id, assignment_id, student_id, status) values
  (pg_temp.uid(61), pg_temp.uid(51), pg_temp.uid(11), 'assigned'),
  (pg_temp.uid(62), pg_temp.uid(52), pg_temp.uid(11), 'assigned'),
  (pg_temp.uid(63), pg_temp.uid(53), pg_temp.uid(12), 'returned'),
  (pg_temp.uid(64), pg_temp.uid(54), pg_temp.uid(13), 'reviewed'),
  (pg_temp.uid(65), pg_temp.uid(55), pg_temp.uid(14), 'assigned'),
  (pg_temp.uid(66), pg_temp.uid(55), pg_temp.uid(15), 'submitted'),
  (pg_temp.uid(67), pg_temp.uid(55), pg_temp.uid(16), 'reviewed');

-- Робота 64: повернули, виправили, оцінили.
insert into public.submission_attempts
  (id, submission_id, number, student_comment, submitted_at, result, score, teacher_comment, reviewed_at)
values
  (pg_temp.uid(71), pg_temp.uid(63), 1, 'Не вийшла третя', now() - interval '2 days', 'returned', null, 'Перевір третю задачу', now() - interval '1 day'),
  (pg_temp.uid(72), pg_temp.uid(64), 1, null, now() - interval '4 days', 'returned', null, 'Загублено знак', now() - interval '3 days'),
  (pg_temp.uid(73), pg_temp.uid(64), 2, 'Виправлено', now() - interval '2 days', 'reviewed', 92, 'Чудово!', now() - interval '1 day'),
  (pg_temp.uid(74), pg_temp.uid(66), 1, null, now() - interval '3 hours', null, null, null, null),
  (pg_temp.uid(75), pg_temp.uid(67), 1, null, now() - interval '1 day', 'reviewed', 78, null, now() - interval '2 hours');

-- Лише записи про файли: самих фото у сховищі немає, його створить картка 15.
insert into public.submission_files (attempt_id, path, file_name, position)
select id, 'submissions/' || submission_id || '/' || id, 'зошит.jpg', 1
from public.submission_attempts;

-- ───────────── Заявки в усіх статусах ─────────────

insert into public.leads
  (name, grade, goal, format, phone, telegram, comment, status, admin_comment, created_at, consent_at)
select name, grade, goal, format::public.study_format, phone, telegram, comment,
  status::public.lead_status, admin_comment, now() - ago, now() - ago
from (values
  ('Ірина Вигадана', 7, 'Підтягнути алгебру', 'individual', null, '@lead1_test', 'Зручно після 17:00.', 'new', null, interval '2 hours'),
  ('Олег Вигаданий', 11, 'НМТ', 'group', '+380 00 000 00 01', null, null, 'new', null, interval '1 day'),
  ('Наталія Вигадана', 4, null, 'individual', '+380 00 000 00 02', '@lead3_test', null, 'contacted', 'Передзвонити в середу.', interval '2 days'),
  ('Данило Вигаданий', 3, 'Таблиця множення', null, null, '@lead4_test', null, 'trial_scheduled', null, interval '3 days'),
  ('Софія Вигадана', null, null, null, '+380 00 000 00 03', null, null, 'trial_done', null, interval '4 days'),
  ('Анна Вигадана', 9, 'Геометрія', 'group', null, '@lead6_test', null, 'agreeing_terms', null, interval '5 days'),
  ('Петро Вигаданий', 6, null, 'individual', null, '@lead7_test', null, 'active', null, interval '20 days'),
  ('Юлія Вигадана', 10, null, 'group', '+380 00 000 00 04', null, null, 'rejected', 'Обрали іншу школу.', interval '15 days'),
  ('Максим Вигаданий', 8, 'Олімпіада', 'individual', null, '@lead9_test', null, 'paused', 'Повернуться після канікул.', interval '10 days')
) lead (name, grade, goal, format, phone, telegram, comment, status, admin_comment, ago);

-- ───────────── Math Studio: гра викладача 1 ─────────────

insert into public.studio_sets (id, owner_id) values (pg_temp.uid(91), pg_temp.uid(2));
insert into public.studio_set_versions (set_id, number, questions) values (pg_temp.uid(91), 1, '[
  {"id": "1", "text": "6 × 9 = ?", "correct": "54", "wrong": ["56", "45", "63"], "hint": "6 × 10 = 60. Відніміть 6."},
  {"id": "2", "text": "{1/2} + {1/4} = ?", "correct": "{3/4}", "wrong": ["{2/6}", "{1/6}", "{2/4}"], "explanation": "{1/2} = {2/4}, тому разом {3/4}."},
  {"id": "3", "text": "Знайдіть x: x^2 = 49, x > 0", "correct": "7", "wrong": ["−7", "24,5"]}
]');
insert into public.studio_games (id, owner_id, set_id, title, speed, lives, hints, explanations)
  values (pg_temp.uid(92), pg_temp.uid(2), pg_temp.uid(91), 'Розминка', 'calm', 3, true, true);

drop table person;
