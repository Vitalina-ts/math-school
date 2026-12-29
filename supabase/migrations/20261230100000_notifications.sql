-- Сповіщення в кабінеті. Їх створює лише база: тригери — коли щось сталося,
-- а розклад — нагадування. Вимкнений акаунт нічого не отримує.

create type public.notification_kind as enum (
  'lesson_new', 'lesson_moved', 'lesson_cancelled', 'lesson_soon',
  'homework_new', 'homework_due', 'homework_reviewed', 'homework_returned',
  'work_submitted', 'student_new', 'group_new', 'lead_new'
);

-- 14. Імен, оцінок і коментарів тут немає, лише посилання на рядок: сторінка
-- читає подробиці за звичайними правилами, доки людина має до них доступ.
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind public.notification_kind not null,
  -- Для серії — найближчий з її уроків.
  lesson_id uuid references public.lessons (id) on delete cascade,
  submission_id uuid references public.submissions (id) on delete cascade,
  student_id uuid references public.students (id) on delete cascade,
  group_id uuid references public.groups (id) on delete cascade,
  lead_id uuid references public.leads (id) on delete cascade,
  -- Час уроку або термін домашки на момент події.
  event_at timestamptz,
  event_ends_at timestamptz,
  -- Скільки уроків серії охоплює це сповіщення.
  lesson_count integer not null default 1 check (lesson_count > 0),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index on public.notifications (user_id, created_at desc, id);
create index on public.notifications (user_id) where read_at is null;
create index on public.notifications (submission_id);
create index on public.notifications (student_id);
create index on public.notifications (group_id);
create index on public.notifications (lead_id);
create index on public.notifications (lesson_id);
-- Про той самий час нагадуємо один раз.
create unique index one_lesson_reminder on public.notifications (user_id, lesson_id, event_at)
  where kind = 'lesson_soon';
create unique index one_homework_reminder on public.notifications (user_id, submission_id, event_at)
  where kind = 'homework_due';

alter table public.notifications enable row level security;
grant select on public.notifications to authenticated;
grant all on public.notifications to service_role;
-- Адміністратор теж бачить лише свої.
create policy "Читає свої" on public.notifications for select to authenticated
  using (user_id = (select auth.uid()) and (select private.my_role()) is not null);

-- Єдине, що людина може змінити: позначити свої сповіщення прочитаними.
create function public.mark_notifications_read(p_ids uuid[]) returns void
language sql security definer set search_path = '' as $$
  update public.notifications set read_at = now()
    where id = any (p_ids) and user_id = auth.uid() and read_at is null
      and private.my_role() is not null
$$;
revoke all on function public.mark_notifications_read(uuid[]) from public, anon;
grant execute on function public.mark_notifications_read(uuid[]) to authenticated;

-- ───────────── Уроки ─────────────
-- Одна дія може змінити десятки уроків, а update_lesson_series ще й на мить
-- скасовує їх. Тому запамʼятовуємо, яким урок був до першої зміни, а
-- порівнюємо наприкінці транзакції й надсилаємо одне сповіщення на серію.

create table private.lesson_changes (
  xid xid8 not null default pg_current_xact_id(),
  lesson_id uuid not null references public.lessons (id) on delete cascade,
  -- Порожній status — урок щойно створено.
  status public.lesson_status,
  student_id uuid,
  group_id uuid,
  starts_at timestamptz,
  ends_at timestamptz,
  primary key (xid, lesson_id)
);
alter table private.lesson_changes enable row level security;

create function private.remember_lesson() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into private.lesson_changes (lesson_id) values (new.id);
  else
    insert into private.lesson_changes
      (lesson_id, status, student_id, group_id, starts_at, ends_at)
      values (old.id, old.status, old.student_id, old.group_id, old.starts_at, old.ends_at)
      on conflict do nothing;
  end if;
  return null;
end $$;

-- Кого стосується урок: учня або нинішніх учасників групи.
create function private.lesson_students(p_student_id uuid, p_group_id uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select p_student_id where p_student_id is not null
  union
  select m.student_id from public.group_members m
    where m.group_id = p_group_id and m.left_at is null
$$;

create function private.notify_lessons() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Тригер спрацьовує на кожен урок, але перший забирає всі зміни одразу.
  with changed as (
    delete from private.lesson_changes c where c.xid = pg_current_xact_id() returning c.*
  ),
  before as (
    select c.lesson_id, s.id as user_id, c.starts_at, c.ends_at
    from changed c cross join private.lesson_students(c.student_id, c.group_id) s(id)
    where c.status = 'planned'
  ),
  after as (
    select l.id as lesson_id, s.id as user_id, l.starts_at, l.ends_at
    from changed c join public.lessons l on l.id = c.lesson_id
      cross join private.lesson_students(l.student_id, l.group_id) s(id)
    where l.status = 'planned' and l.ends_at > now()
  ),
  events as (
    select user_id, lesson_id,
      case when b.starts_at is null then 'lesson_new'
        when a.starts_at is null then 'lesson_cancelled'
        else 'lesson_moved' end::public.notification_kind as kind,
      coalesce(a.starts_at, b.starts_at) as starts_at,
      coalesce(a.ends_at, b.ends_at) as ends_at
    from before b full join after a using (user_id, lesson_id)
    where (a.starts_at, a.ends_at) is distinct from (b.starts_at, b.ends_at)
  )
  insert into public.notifications
    (user_id, kind, lesson_id, event_at, event_ends_at, lesson_count)
  select e.user_id, e.kind,
    (array_agg(e.lesson_id order by e.starts_at))[1],
    min(e.starts_at),
    (array_agg(e.ends_at order by e.starts_at))[1],
    count(*)
  from events e
    join public.lessons l on l.id = e.lesson_id
    join public.profiles p on p.id = e.user_id and p.is_active
  -- Проведений, пропущений і давно минулий урок — не скасування.
  where e.kind <> 'lesson_cancelled' or (
    e.ends_at > now() and (
      l.status = 'cancelled'
      or l.status = 'planned' and e.user_id not in (
        select private.lesson_students(l.student_id, l.group_id)
      )
    )
  )
  group by e.user_id, e.kind, coalesce(l.series_id, l.id);

  -- Нагадування про старий час більше не правдиве.
  delete from public.notifications n using public.lessons l
    where l.id = new.id and n.lesson_id = l.id and n.kind = 'lesson_soon'
      and (l.status = 'cancelled' or n.event_at <> l.starts_at);
  return null;
end $$;

create trigger remember_lesson after insert or update on public.lessons
  for each row execute function private.remember_lesson();
create constraint trigger notify_lessons after insert or update on public.lessons
  deferrable initially deferred
  for each row execute function private.notify_lessons();

-- ───────────── Домашні завдання ─────────────

create function private.notify_work() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'submitted' then
    -- Нинішньому викладачеві: лише він може перевірити роботу.
    insert into public.notifications (user_id, kind, submission_id)
      select p.id, 'work_submitted', new.id
      from public.profiles p
      where p.is_active and p.id in (
        select s.teacher_id from public.students s where s.id = new.student_id
        union
        select g.teacher_id from public.group_members m
          join public.groups g on g.id = m.group_id
          where m.student_id = new.student_id and m.left_at is null and g.is_active
      );
  else
    insert into public.notifications (user_id, kind, submission_id)
      select p.id, (case new.status
        when 'assigned' then 'homework_new'
        when 'reviewed' then 'homework_reviewed'
        else 'homework_returned' end)::public.notification_kind, new.id
      from public.profiles p where p.id = new.student_id and p.is_active;
  end if;
  return null;
end $$;

create trigger notify_new_work after insert on public.submissions
  for each row when (new.status = 'assigned') execute function private.notify_work();
create trigger notify_work after update on public.submissions
  for each row when (old.status <> new.status and new.status <> 'assigned')
  execute function private.notify_work();

-- ───────────── Новий учень ─────────────

create function private.notify_student() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.teacher_id is not distinct from old.teacher_id then
    return null;
  end if;
  insert into public.notifications (user_id, kind, student_id)
    select p.id, 'student_new', new.id
    from public.profiles p where p.id = new.teacher_id and p.is_active;
  return null;
end $$;
create trigger notify_student after insert or update on public.students
  for each row execute function private.notify_student();

create function private.notify_member() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications (user_id, kind, student_id, group_id)
    select p.id, 'student_new', new.student_id, g.id
    from public.groups g join public.profiles p on p.id = g.teacher_id
    where g.id = new.group_id and g.is_active and p.is_active;
  return null;
end $$;
create trigger notify_member after insert on public.group_members
  for each row when (new.left_at is null) execute function private.notify_member();

-- Групу передали іншому викладачеві: одне сповіщення, а не по одному на учня.
create function private.notify_group() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications (user_id, kind, group_id)
    select p.id, 'group_new', new.id
    from public.profiles p where p.id = new.teacher_id and p.is_active;
  return null;
end $$;
create trigger notify_group after update on public.groups
  for each row when (old.teacher_id <> new.teacher_id and new.is_active)
  execute function private.notify_group();

-- ───────────── Заявки ─────────────

create function private.notify_lead() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications (user_id, kind, lead_id)
    select p.id, 'lead_new', new.id
    from public.profiles p where p.role = 'admin' and p.is_active;
  return null;
end $$;
create trigger notify_lead after insert on public.leads
  for each row execute function private.notify_lead();

-- ───────────── Нагадування ─────────────
-- За годину до уроку й за день до терміну домашки. Якщо урок додали або
-- завдання задали пізніше за цей момент, вистачає сповіщення про новий.

create function private.send_reminders() returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, kind, lesson_id, event_at, event_ends_at)
    select p.id, 'lesson_soon', l.id, l.starts_at, l.ends_at
    from public.lessons l
      cross join private.lesson_students(l.student_id, l.group_id) s(id)
      join public.profiles p on p.id = s.id and p.is_active
    where l.status = 'planned'
      and l.starts_at > now() and l.starts_at <= now() + interval '1 hour'
      and l.created_at <= l.starts_at - interval '1 hour'
    on conflict do nothing;

  insert into public.notifications (user_id, kind, submission_id, event_at)
    select p.id, 'homework_due', w.id, a.due_at
    from public.submissions w
      join public.assignments a on a.id = w.assignment_id
      join public.profiles p on p.id = w.student_id and p.is_active
    where w.status in ('assigned', 'returned')
      and a.due_at > now() and a.due_at <= now() + interval '1 day'
      and w.created_at <= a.due_at - interval '1 day'
    on conflict do nothing;
$$;

revoke all on function
  private.remember_lesson, private.lesson_students, private.notify_lessons,
  private.notify_work, private.notify_student, private.notify_member,
  private.notify_group, private.notify_lead, private.send_reminders
  from public, anon, authenticated;

-- У тестовій базі pg_cron немає: там тести викликають функцію самі.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule(
      'send-reminders', '*/5 * * * *', 'select private.send_reminders()'
    );
  end if;
end $$;
