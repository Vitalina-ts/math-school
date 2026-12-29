-- Перенесення індивідуального уроку за згодою обох. Поки згоди немає, урок
-- лишається в старий час. Таблицю змінюють лише функції нижче.

create type public.reschedule_status as enum (
  'pending', 'accepted', 'declined', 'withdrawn',
  -- Закрився сам: час минув, урок скасували, змінили чи передали іншому.
  'expired'
);

-- 18. Учня й викладача записуємо окремо від уроку: якщо урок передадуть
-- іншому, той не побачить чужої причини.
create table public.reschedule_requests (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.lessons (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  teacher_id uuid not null references public.profiles (id) on delete cascade,
  asked_by uuid not null references public.profiles (id) on delete cascade,
  old_starts_at timestamptz not null,
  old_ends_at timestamptz not null,
  new_starts_at timestamptz not null,
  new_ends_at timestamptz not null,
  reason text check (trim(reason) <> '' and length(reason) <= 500),
  status public.reschedule_status not null default 'pending',
  answered_by uuid references public.profiles (id) on delete set null,
  answered_at timestamptz,
  created_at timestamptz not null default now(),
  constraint asked_by_student_or_teacher check (asked_by in (student_id, teacher_id)),
  constraint nobody_answers_own_request check (answered_by <> asked_by),
  constraint answer_has_time
    check ((status in ('accepted', 'declined')) = (answered_at is not null))
);
create unique index one_pending_reschedule
  on public.reschedule_requests (lesson_id) where status = 'pending';
create index on public.reschedule_requests (lesson_id);
create index on public.reschedule_requests (student_id);
create index on public.reschedule_requests (teacher_id);
create index on public.reschedule_requests (asked_by);
create index on public.reschedule_requests (answered_by);

alter table public.reschedule_requests enable row level security;
grant select on public.reschedule_requests to authenticated;
grant all on public.reschedule_requests to service_role;
create policy "Адміністратор читає все" on public.reschedule_requests
  for select to authenticated using ((select private.is_admin()));
create policy "Викладач читає запити своїх учнів" on public.reschedule_requests
  for select to authenticated
  using (teacher_id = (select auth.uid()) and private.is_my_student(student_id));
create policy "Учень читає свої" on public.reschedule_requests
  for select to authenticated
  using (student_id = (select auth.uid()) and (select private.is_student()));

-- ───────────── Вільний час ─────────────

-- Робочий час викладача без відпустки, за київським годинником.
create function private.work_time(p_teacher_id uuid, p_from date, p_to date)
returns tsmultirange
language sql stable security definer set search_path = '' as $$
  select coalesce(
      (select range_agg(tsrange(d::date + h.starts_at, d::date + h.ends_at))
       from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') d
         join public.working_hours h
           on h.weekday = extract(isodow from d) and h.teacher_id = p_teacher_id),
      '{}'
    ) - coalesce(
      (select range_agg(tsrange(o.starts_on::timestamp, (o.ends_on + 1)::timestamp))
       from public.time_off o where o.teacher_id = p_teacher_id),
      '{}'
    )
$$;

-- Чи не заважає новому часу інший урок викладача, учня або його групи.
create function private.no_other_lessons(p_lesson public.lessons, p_start timestamptz)
returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (
    select 1 from public.lessons l
    where l.id <> p_lesson.id and l.status = 'planned'
      and l.starts_at < p_start + (p_lesson.ends_at - p_lesson.starts_at)
      and l.ends_at > p_start
      and (
        l.teacher_id = p_lesson.teacher_id or l.student_id = p_lesson.student_id
        or l.group_id in (
          select m.group_id from public.group_members m
          where m.student_id = p_lesson.student_id and m.left_at is null
        )
      )
  )
$$;

-- Куди можна перенести урок: від 12 годин до 30 днів наперед, кроком 30 хвилин.
create function private.free_starts(p_lesson public.lessons) returns setof timestamptz
language sql stable security definer set search_path = '' as $$
  select c.start_at
  from unnest(private.work_time(
      p_lesson.teacher_id,
      (now() at time zone 'Europe/Kyiv')::date,
      (now() at time zone 'Europe/Kyiv')::date + 30
    )) span
    cross join generate_series(
      lower(span), upper(span) - (p_lesson.ends_at - p_lesson.starts_at),
      interval '30 minutes'
    ) t
    -- Порожньо, якщо цю годину пропустило переведення годинника.
    cross join lateral (select private.kyiv_moment(t) as start_at) c
  where c.start_at >= now() + interval '12 hours'
    and c.start_at < now() + interval '30 days'
    and c.start_at <> p_lesson.starts_at
    and private.no_other_lessons(p_lesson, c.start_at)
  order by c.start_at
$$;

-- Урок, про перенесення якого ця людина може домовлятися. Без рядка — ні.
create function private.my_movable_lesson(p_lesson_id uuid) returns setof public.lessons
language sql stable security definer set search_path = '' as $$
  select l.* from public.lessons l
    join public.students s on s.id = l.student_id and s.teacher_id = l.teacher_id
  where l.id = p_lesson_id and l.type = 'individual' and l.status = 'planned'
    and l.starts_at > now()
    and (
      (private.is_teacher() and l.teacher_id = auth.uid())
      or (private.is_student() and l.student_id = auth.uid())
    )
$$;

-- Учень отримує лише вільний час: ні чужих уроків, ні робочих годин тут немає.
-- result: ok, no_hours (викладач не задав робочих годин), missing.
create function public.reschedule_slots(p_lesson_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  lesson public.lessons;
begin
  select * into lesson from private.my_movable_lesson(p_lesson_id);
  if lesson.id is null then
    return '{"result": "missing"}';
  end if;
  if not exists (
    select 1 from public.working_hours h where h.teacher_id = lesson.teacher_id
  ) then
    return '{"result": "no_hours"}';
  end if;
  return jsonb_build_object('result', 'ok', 'slots', coalesce(
    (select jsonb_agg(s order by s) from private.free_starts(lesson) s), '[]'
  ));
end $$;

-- ───────────── Запит і відповідь ─────────────
-- Усі функції спершу блокують урок, а тоді запит, як і звичайна зміна уроку:
-- так дві одночасні дії чекають одна на одну, а не блокують.

create function private.expire_reschedules(p_lesson_id uuid default null) returns void
language sql security definer set search_path = '' as $$
  update public.reschedule_requests set status = 'expired'
    where status = 'pending' and least(old_starts_at, new_starts_at) <= now()
      and (p_lesson_id is null or lesson_id = p_lesson_id)
$$;

-- p_answer_to — запит іншої сторони, на який відповідаємо іншим часом: він
-- відхиляється, а новий чекає вже на її згоду.
-- Повертає: saved, missing, late, pending, closed (той запит уже закрито), busy.
create function public.ask_reschedule(
  p_lesson_id uuid,
  p_starts_at timestamptz,
  p_reason text default null,
  p_answer_to uuid default null
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  lesson public.lessons;
begin
  perform 1 from private.my_movable_lesson(p_lesson_id);
  if not found then
    return 'missing';
  end if;
  perform 1 from public.lessons where id = p_lesson_id for update;
  -- Поки чекали, урок могли змінити.
  select * into lesson from private.my_movable_lesson(p_lesson_id);
  if lesson.id is null then
    return 'missing';
  end if;
  perform private.expire_reschedules(p_lesson_id);

  if p_answer_to is null then
    if lesson.starts_at < now() + interval '12 hours' then
      return 'late';
    end if;
    if exists (
      select 1 from public.reschedule_requests r
      where r.lesson_id = p_lesson_id and r.status = 'pending'
    ) then
      return 'pending';
    end if;
  elsif not exists (
    select 1 from public.reschedule_requests r
    where r.id = p_answer_to and r.lesson_id = p_lesson_id and r.status = 'pending'
      and r.asked_by <> auth.uid()
  ) then
    return 'closed';
  end if;
  if not exists (select 1 from private.free_starts(lesson) s where s = p_starts_at) then
    return 'busy';
  end if;

  update public.reschedule_requests
    set status = 'declined', answered_by = auth.uid(), answered_at = now()
    where id = p_answer_to and status = 'pending';
  insert into public.reschedule_requests
    (lesson_id, student_id, teacher_id, asked_by, old_starts_at, old_ends_at,
     new_starts_at, new_ends_at, reason)
    values (
      lesson.id, lesson.student_id, lesson.teacher_id, auth.uid(),
      lesson.starts_at, lesson.ends_at,
      p_starts_at, p_starts_at + (lesson.ends_at - lesson.starts_at),
      nullif(trim(p_reason), '')
    );
  return 'saved';
end $$;

-- Повертає: saved, closed, busy, missing (запит чужий або власний).
create function public.answer_reschedule(p_id uuid, p_accept boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare
  request public.reschedule_requests;
  lesson public.lessons;
  local_start timestamp;
begin
  select * into request from public.reschedule_requests r
    where r.id = p_id and r.asked_by <> auth.uid() and (
      (r.student_id = auth.uid() and private.is_student())
      or (r.teacher_id = auth.uid() and private.is_my_student(r.student_id))
    );
  if request.id is null then
    return 'missing';
  end if;
  perform 1 from public.lessons where id = request.lesson_id for update;
  perform private.expire_reschedules(request.lesson_id);
  perform 1 from public.reschedule_requests
    where id = p_id and status = 'pending' for update;
  if not found then
    return 'closed';
  end if;
  select * into lesson from private.my_movable_lesson(request.lesson_id);
  if lesson.id is null then
    return 'closed';
  end if;

  if not p_accept then
    update public.reschedule_requests
      set status = 'declined', answered_by = auth.uid(), answered_at = now()
      where id = p_id;
    return 'saved';
  end if;

  local_start := request.new_starts_at at time zone 'Europe/Kyiv';
  if not private.work_time(lesson.teacher_id, local_start::date, local_start::date + 1)
      @> tsrange(
        local_start,
        greatest(local_start, request.new_ends_at at time zone 'Europe/Kyiv')
      )
    or not private.no_other_lessons(lesson, request.new_starts_at)
  then
    return 'busy';
  end if;
  begin
    update public.reschedule_requests
      set status = 'accepted', answered_by = auth.uid(), answered_at = now()
      where id = p_id;
    update public.lessons
      set starts_at = request.new_starts_at, ends_at = request.new_ends_at
      where id = lesson.id;
  exception when exclusion_violation then
    -- Час зайняли тієї ж миті. Запит лишається відкритим, урок — у старий час.
    return 'busy';
  end;
  -- Про новий час скаже сповіщення про згоду, друге було б зайвим.
  delete from private.lesson_changes
    where xid = pg_current_xact_id() and lesson_id = lesson.id;
  return 'saved';
end $$;

create function public.withdraw_reschedule(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if private.my_role() is null then
    return 'missing';
  end if;
  update public.reschedule_requests set status = 'withdrawn'
    where id = p_id and asked_by = auth.uid() and status = 'pending';
  return case when found then 'saved' else 'closed' end;
end $$;

-- ───────────── Запит закривається сам ─────────────

-- Наприкінці транзакції: update_lesson_series на мить скасовує урок, навіть
-- коли змінює лише тему.
create function private.close_reschedule() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.reschedule_requests r set status = 'expired'
    from public.lessons l
    where l.id = new.id and r.lesson_id = l.id and r.status = 'pending'
      and (l.status, l.type, l.starts_at, l.ends_at, l.teacher_id, l.student_id)
        is distinct from (
          'planned'::public.lesson_status, 'individual'::public.lesson_type,
          r.old_starts_at, r.old_ends_at, r.teacher_id, r.student_id
        );
  return null;
end $$;
create constraint trigger close_reschedule after update on public.lessons
  deferrable initially deferred
  for each row execute function private.close_reschedule();

-- Учня передали іншому викладачеві: відповісти вже нікому.
create function private.close_student_reschedules() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.reschedule_requests set status = 'expired'
    where student_id = new.id and status = 'pending'
      and teacher_id is distinct from new.teacher_id;
  return null;
end $$;
create trigger close_student_reschedules after update of teacher_id on public.students
  for each row execute function private.close_student_reschedules();

-- ───────────── Сповіщення ─────────────

alter type public.notification_kind add value if not exists 'reschedule_asked';
alter type public.notification_kind add value if not exists 'reschedule_accepted';
alter type public.notification_kind add value if not exists 'reschedule_declined';

create function private.notify_reschedule() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  other_id uuid := case when new.asked_by = new.student_id
    then new.teacher_id else new.student_id end;
begin
  if tg_op = 'INSERT' then
    -- Інший час замість відмови — одна дія, тож і сповіщення одне.
    delete from public.notifications
      where user_id = other_id and lesson_id = new.lesson_id
        and kind = 'reschedule_declined' and created_at = now();
  else
    -- Відповідати вже нема на що.
    delete from public.notifications
      where user_id = other_id and lesson_id = new.lesson_id
        and kind = 'reschedule_asked' and read_at is null;
  end if;
  if new.status in ('pending', 'accepted', 'declined') then
    insert into public.notifications
      (user_id, kind, lesson_id, student_id, event_at, event_ends_at)
      select p.id,
        (case new.status when 'pending' then 'reschedule_asked'
          when 'accepted' then 'reschedule_accepted'
          else 'reschedule_declined' end)::public.notification_kind,
        new.lesson_id,
        -- Викладачеві — про кого йдеться.
        case when p.id = new.teacher_id then new.student_id end,
        -- Після відмови діє старий час.
        case when new.status = 'declined' then new.old_starts_at else new.new_starts_at end,
        case when new.status = 'declined' then new.old_ends_at else new.new_ends_at end
      from public.profiles p
      where p.is_active
        and p.id = case when new.status = 'pending' then other_id else new.asked_by end;
  end if;
  return null;
end $$;
create trigger notify_new_reschedule after insert on public.reschedule_requests
  for each row execute function private.notify_reschedule();
create trigger notify_reschedule after update on public.reschedule_requests
  for each row when (old.status <> new.status) execute function private.notify_reschedule();

revoke all on function
  private.work_time, private.no_other_lessons, private.free_starts,
  private.my_movable_lesson, private.expire_reschedules, private.close_reschedule,
  private.close_student_reschedules, private.notify_reschedule
  from public, anon, authenticated;
revoke all on function
  public.reschedule_slots, public.ask_reschedule,
  public.answer_reschedule, public.withdraw_reschedule
  from public, anon;
grant execute on function
  public.reschedule_slots, public.ask_reschedule,
  public.answer_reschedule, public.withdraw_reschedule
  to authenticated;

-- У тестовій базі pg_cron немає: там тести викликають функцію самі.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule(
      'expire-reschedules', '*/5 * * * *', 'select private.expire_reschedules()'
    );
  end if;
end $$;
