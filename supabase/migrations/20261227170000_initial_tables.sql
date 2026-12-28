-- 13 таблиць першої версії. Опис простими словами — в AGENTS.md.
-- RLS увімкнено всюди, а правил тут немає: доки їх не додасть наступна
-- міграція, через API ніхто нічого не читає й не змінює.

-- Потрібне, щоб база сама не дозволяла накладати уроки.
create extension if not exists btree_gist with schema extensions;

create type public.user_role as enum ('admin', 'teacher', 'student');
create type public.study_format as enum ('individual', 'group');
create type public.student_status as enum ('active', 'paused');
create type public.lead_status as enum (
  'new', 'contacted', 'trial_scheduled', 'trial_done', 'agreeing_terms',
  'active', 'rejected', 'paused'
);
create type public.lesson_type as enum ('individual', 'trial', 'group');
create type public.lesson_status as enum ('planned', 'done', 'missed', 'cancelled');
create type public.submission_status as enum ('assigned', 'submitted', 'returned', 'reviewed');
create type public.attempt_result as enum ('returned', 'reviewed');

-- ───────────── Люди ─────────────

-- 1. Кожен, хто має вхід. Акаунти не видаляють, а вимикають через is_active.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role public.user_role not null,
  first_name text not null check (trim(first_name) <> ''),
  last_name text not null check (trim(last_name) <> ''),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 2. Навчальні дані учня.
create table public.students (
  id uuid primary key references public.profiles (id) on delete cascade,
  grade smallint not null check (grade between 1 and 12),
  goal text,
  phone text,
  telegram text,
  format public.study_format not null,
  -- Один стовпець — один чинний викладач.
  teacher_id uuid references public.profiles (id),
  status public.student_status not null default 'active',
  color text,
  parental_consent_at timestamptz,
  created_at timestamptz not null default now(),
  constraint student_has_contact
    check (coalesce(trim(phone), '') <> '' or coalesce(trim(telegram), '') <> ''),
  -- Учня групи веде викладач групи. Інакше попередній викладач зберіг би доступ.
  constraint group_student_has_no_own_teacher
    check (format = 'individual' or teacher_id is null)
);
create index on public.students (teacher_id);

-- 3. Приватні нотатки. Окрема таблиця, щоб учень не прочитав їх разом зі своїми даними.
create table public.student_notes (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles (id),
  body text not null check (trim(body) <> ''),
  created_at timestamptz not null default now()
);
create index on public.student_notes (student_id);

-- ───────────── Групи ─────────────

-- 4. Закрита група: is_active = false. Рядок не видаляють.
create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (trim(name) <> ''),
  teacher_id uuid not null references public.profiles (id),
  lesson_url text check (lesson_url ~ '^https://\S+$'),
  color text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create index on public.groups (teacher_id);

-- 5. Вихід із групи — це left_at, а не видалення. Повернення — новий рядок.
create table public.group_members (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id),
  student_id uuid not null references public.students (id) on delete cascade,
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  constraint left_after_joined check (left_at >= joined_at)
);
create index on public.group_members (group_id);
create index on public.group_members (student_id);
create unique index one_current_group_per_student
  on public.group_members (student_id) where left_at is null;

-- ───────────── Заявки ─────────────

-- 6. Заявки із сайту. Додає лише серверна функція create-lead.
create table public.leads (
  id uuid primary key default gen_random_uuid(),
  name text not null check (trim(name) <> '' and length(name) <= 200),
  grade smallint check (grade between 1 and 12),
  goal text check (length(goal) <= 500),
  format public.study_format,
  phone text check (length(phone) <= 50),
  telegram text check (length(telegram) <= 100),
  comment text check (length(comment) <= 2000),
  -- Без типового значення: час згоди записують, лише коли її справді дали.
  consent_at timestamptz not null,
  status public.lead_status not null default 'new',
  admin_comment text,
  -- Заповнюється, коли із заявки створили акаунт.
  student_id uuid unique references public.students (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint lead_has_contact
    check (coalesce(trim(phone), '') <> '' or coalesce(trim(telegram), '') <> '')
);
create index on public.leads (status, created_at desc);

-- ───────────── Уроки ─────────────

-- 7. Груповий урок має group_id, решта — student_id. Урок не видаляють, а скасовують.
create table public.lessons (
  id uuid primary key default gen_random_uuid(),
  type public.lesson_type not null,
  teacher_id uuid not null references public.profiles (id),
  student_id uuid references public.students (id),
  group_id uuid references public.groups (id),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status public.lesson_status not null default 'planned',
  topic text,
  -- Що підготувати. Це бачить учень.
  preparation text,
  lesson_url text check (lesson_url ~ '^https://\S+$'),
  -- Спільний для уроків, створених щотижневим повторенням.
  series_id uuid,
  updated_by uuid references public.profiles (id),
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint lesson_has_student_or_group check (
    (type = 'group' and group_id is not null and student_id is null)
    or (type <> 'group' and student_id is not null and group_id is null)
  ),
  constraint lesson_length
    check (ends_at > starts_at and ends_at <= starts_at + interval '8 hours'),
  constraint trial_is_not_repeated check (type <> 'trial' or series_id is null),
  -- Два заплановані уроки не накладаються. Уроки впритул дозволено.
  constraint teacher_is_free exclude using gist (
    teacher_id with =, tstzrange(starts_at, ends_at) with &&
  ) where (status = 'planned'),
  -- Групових уроків не враховує: це додасть картка 13.
  constraint student_is_free exclude using gist (
    student_id with =, tstzrange(starts_at, ends_at) with &&
  ) where (status = 'planned' and student_id is not null)
);
create index on public.lessons (teacher_id, starts_at);
create index on public.lessons (student_id, starts_at);
create index on public.lessons (group_id, starts_at);
create index on public.lessons (series_id) where series_id is not null;
create unique index one_trial_per_student
  on public.lessons (student_id) where type = 'trial' and status <> 'cancelled';

-- 8. Приватна нотатка до уроку: одна на урок, учень її не бачить.
create table public.lesson_notes (
  lesson_id uuid primary key references public.lessons (id) on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles (id),
  body text not null check (trim(body) <> ''),
  created_at timestamptz not null default now()
);

-- ───────────── Домашні завдання ─────────────

-- 9. Завдання. Кому його задано, видно із submissions.
create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.profiles (id),
  -- Порожній, якщо завдання задано одному учню.
  group_id uuid references public.groups (id),
  title text not null check (trim(title) <> ''),
  description text,
  link_url text check (link_url ~ '^https://\S+$'),
  due_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.assignments (teacher_id);
create index on public.assignments (group_id);

-- 10. Файли, які додав викладач. Сам файл лежить у сховищі, тут лише шлях.
create table public.assignment_files (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments (id) on delete cascade,
  path text not null unique,
  file_name text not null check (file_name <> ''),
  created_at timestamptz not null default now()
);
create index on public.assignment_files (assignment_id);

-- 11. Завдання для одного учня та його стан. Для групи — окремий рядок кожному.
create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments (id) on delete cascade,
  student_id uuid not null references public.students (id),
  status public.submission_status not null default 'assigned',
  created_at timestamptz not null default now(),
  unique (assignment_id, student_id)
);
create index on public.submissions (student_id, status);

-- 12. Кожна здача роботи та її оцінка. Попередні спроби не видаляють.
create table public.submission_attempts (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.submissions (id) on delete cascade,
  number smallint not null check (number >= 1),
  student_comment text,
  submitted_at timestamptz not null default now(),
  -- Порожній, доки викладач не перевірив.
  result public.attempt_result,
  score smallint check (score between 0 and 100),
  teacher_comment text,
  reviewed_at timestamptz,
  unique (submission_id, number),
  constraint reviewed_has_time check ((result is null) = (reviewed_at is null)),
  -- Оцінка є в перевіреної роботи й лише в неї.
  constraint only_reviewed_has_score
    check ((result is not distinct from 'reviewed') = (score is not null)),
  constraint returned_needs_comment check (
    result is distinct from 'returned' or coalesce(trim(teacher_comment), '') <> ''
  )
);
-- Подвійне натискання «Надіслати» не створить другої спроби.
create unique index one_unreviewed_attempt
  on public.submission_attempts (submission_id) where result is null;

-- 13. Фото й PDF однієї спроби, до 10 файлів.
create table public.submission_files (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.submission_attempts (id) on delete cascade,
  path text not null unique,
  file_name text not null check (file_name <> ''),
  position smallint not null check (position between 1 and 10),
  created_at timestamptz not null default now(),
  unique (attempt_id, position)
);

-- ───────────── Перевірки між таблицями ─────────────

-- У групу можна додати лише учня з груповим форматом.
create function public.check_group_member_format() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.left_at is null and not exists (
    select 1 from public.students s where s.id = new.student_id and s.format = 'group'
  ) then
    raise exception 'Спершу змініть формат учня на груповий' using errcode = 'check_violation';
  end if;
  return new;
end $$;

create trigger group_member_format before insert or update on public.group_members
  for each row execute function public.check_group_member_format();

-- На індивідуальний формат можна перейти лише після виходу з групи.
create function public.check_student_left_group() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.format = 'individual' and exists (
    select 1 from public.group_members m where m.student_id = new.id and m.left_at is null
  ) then
    raise exception 'Спершу заберіть учня з групи' using errcode = 'check_violation';
  end if;
  return new;
end $$;

create trigger student_left_group before update of format on public.students
  for each row execute function public.check_student_left_group();

-- Хто й коли змінив урок, записує база: підробити це із сайту не можна.
create function public.set_lesson_updated() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_by := auth.uid();
  new.updated_at := now();
  return new;
end $$;

create trigger lesson_updated before insert or update on public.lessons
  for each row execute function public.set_lesson_updated();

-- ───────────── Закрити все, доки немає правил ─────────────

alter table public.profiles enable row level security;
alter table public.students enable row level security;
alter table public.student_notes enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.leads enable row level security;
alter table public.lessons enable row level security;
alter table public.lesson_notes enable row level security;
alter table public.assignments enable row level security;
alter table public.assignment_files enable row level security;
alter table public.submissions enable row level security;
alter table public.submission_attempts enable row level security;
alter table public.submission_files enable row level security;
