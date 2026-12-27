-- Таблиці першої версії. Доступ до них описано в наступній міграції.
-- RLS вмикається одразу: без правил через API ніхто нічого не читає.

create type public.user_role as enum ('admin', 'teacher', 'student');
create type public.study_format as enum ('individual', 'group');
create type public.student_status as enum ('active', 'paused');
create type public.lead_status as enum (
  'new', 'contacted', 'trial_scheduled', 'trial_done', 'negotiation',
  'active', 'rejected', 'paused'
);
create type public.lesson_type as enum ('individual', 'trial', 'group');
create type public.lesson_status as enum ('planned', 'done', 'missed', 'cancelled');
create type public.submission_status as enum ('assigned', 'submitted', 'returned', 'reviewed');

-- Кожен, хто має вхід. Роль задає лише сервер.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role public.user_role not null,
  first_name text not null check (first_name <> ''),
  last_name text not null check (last_name <> ''),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.students (
  id uuid primary key references public.profiles (id) on delete cascade,
  grade smallint not null check (grade between 1 and 11),
  contact text not null,
  format public.study_format not null,
  -- Один стовпець — один чинний викладач.
  teacher_id uuid references public.profiles (id),
  status public.student_status not null default 'active',
  parent_consent_at timestamptz,
  created_at timestamptz not null default now(),
  -- Учня групи веде викладач групи. Інакше попередній викладач зберіг би доступ.
  constraint group_student_has_no_own_teacher
    check (format = 'individual' or teacher_id is null)
);
create index on public.students (teacher_id);

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (name <> ''),
  teacher_id uuid not null references public.profiles (id),
  lesson_url text check (lesson_url ~ '^https://\S+$'),
  color text,
  closed_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.groups (teacher_id);

-- Вихід із групи — це left_at, а не видалення: історія зберігається.
create table public.group_members (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id),
  student_id uuid not null references public.students (id) on delete cascade,
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  check (left_at >= joined_at)
);
create index on public.group_members (group_id);
create index on public.group_members (student_id);
create unique index one_current_group_per_student
  on public.group_members (student_id) where left_at is null;

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 200),
  grade smallint check (grade between 1 and 11),
  goal text check (length(goal) <= 500),
  format public.study_format,
  contact text not null check (length(contact) between 1 and 200),
  comment text check (length(comment) <= 2000),
  consent boolean not null check (consent),
  consent_at timestamptz not null default now(),
  status public.lead_status not null default 'new',
  admin_comment text,
  created_at timestamptz not null default now()
);

create table public.lessons (
  id uuid primary key default gen_random_uuid(),
  type public.lesson_type not null,
  teacher_id uuid not null default auth.uid() references public.profiles (id),
  student_id uuid references public.students (id),
  group_id uuid references public.groups (id),
  starts_at timestamptz not null,
  duration_min smallint not null default 60 check (duration_min between 1 and 480),
  status public.lesson_status not null default 'planned',
  topic text,
  lesson_url text check (lesson_url ~ '^https://\S+$'),
  color text,
  series_id uuid,
  created_at timestamptz not null default now(),
  constraint lesson_has_student_or_group check (
    (type = 'group' and group_id is not null and student_id is null)
    or (type <> 'group' and student_id is not null and group_id is null)
  )
);
create index on public.lessons (teacher_id, starts_at);
create index on public.lessons (student_id, starts_at);
create index on public.lessons (group_id, starts_at);
create unique index one_trial_per_student
  on public.lessons (student_id) where type = 'trial' and status <> 'cancelled';

create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null default auth.uid() references public.profiles (id),
  group_id uuid references public.groups (id),
  title text not null check (title <> ''),
  description text,
  link_url text check (link_url ~ '^https://\S+$'),
  due_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.assignments (teacher_id);
create index on public.assignments (group_id);

-- Робота одного учня. Завдання групі — це окремий рядок для кожного учасника.
create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments (id) on delete cascade,
  student_id uuid not null references public.students (id),
  status public.submission_status not null default 'assigned',
  student_comment text,
  submitted_at timestamptz,
  grade smallint check (grade between 0 and 100),
  teacher_comment text,
  created_at timestamptz not null default now(),
  unique (assignment_id, student_id),
  constraint returned_needs_comment
    check (status <> 'returned' or coalesce(trim(teacher_comment), '') <> ''),
  constraint reviewed_needs_grade check (status <> 'reviewed' or grade is not null)
);
create index on public.submissions (student_id);

create table public.submission_files (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.submissions (id) on delete cascade,
  path text not null unique,
  position smallint not null default 0,
  created_at timestamptz not null default now()
);
create index on public.submission_files (submission_id);

-- Окрема таблиця, щоб учень не міг прочитати нотатку разом зі своїми даними.
create table public.private_notes (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles (id),
  body text not null check (body <> ''),
  created_at timestamptz not null default now()
);
create index on public.private_notes (student_id);

-- Учень навчається або в групі, або індивідуально.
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

alter table public.profiles enable row level security;
alter table public.students enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.leads enable row level security;
alter table public.lessons enable row level security;
alter table public.assignments enable row level security;
alter table public.submissions enable row level security;
alter table public.submission_files enable row level security;
alter table public.private_notes enable row level security;
