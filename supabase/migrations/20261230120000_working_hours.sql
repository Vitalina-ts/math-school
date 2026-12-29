-- Робочі години викладача. Час — київський, як на годиннику: зберігаємо
-- «10:00», а не момент у UTC, тому переведення годинника нічого не зсуває.
-- Уроків ці таблиці не змінюють: сайт лише попереджає.

-- 16. Звичайний тиждень. Дня немає — вихідний. Немає жодного рядка — години
-- ще не задано, і сайт не попереджає.
create table public.working_hours (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.profiles (id) on delete cascade,
  -- 1 — понеділок, 7 — неділя.
  weekday smallint not null check (weekday between 1 and 7),
  starts_at time not null,
  -- 24:00 — до кінця дня.
  ends_at time not null,
  constraint working_hours_order check (starts_at < ends_at),
  constraint working_hours_do_not_overlap exclude using gist (
    teacher_id with =, weekday with =,
    int4range(
      extract(epoch from starts_at)::integer, extract(epoch from ends_at)::integer
    ) with &&
  )
);

-- 17. Відпустка й вихідні: цілі дні, обидва включно. Перекриває звичайний тиждень.
create table public.time_off (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.profiles (id) on delete cascade,
  starts_on date not null,
  ends_on date not null,
  constraint time_off_order check (starts_on <= ends_on),
  constraint time_off_does_not_overlap exclude using gist (
    teacher_id with =, daterange(starts_on, ends_on, '[]') with &&
  )
);

alter table public.working_hours enable row level security;
alter table public.time_off enable row level security;
grant select, delete on public.working_hours, public.time_off to authenticated;
grant insert (teacher_id, weekday, starts_at, ends_at) on public.working_hours to authenticated;
grant insert (teacher_id, starts_on, ends_on) on public.time_off to authenticated;
grant all on public.working_hours, public.time_off to service_role;

-- Чи може людина, яка зараз увійшла, керувати годинами цього викладача.
create function private.can_edit_hours(p_teacher_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select (private.is_teacher() and p_teacher_id = auth.uid())
    or (private.is_admin() and exists (
      select 1 from public.profiles p where p.id = p_teacher_id and p.role = 'teacher'
    ))
$$;
revoke all on function private.can_edit_hours(uuid) from public, anon;
grant execute on function private.can_edit_hours(uuid) to authenticated;

create policy "Викладач — свої, адміністратор — усі" on public.working_hours
  for all to authenticated
  using (private.can_edit_hours(teacher_id)) with check (private.can_edit_hours(teacher_id));
create policy "Викладач — свої, адміністратор — усі" on public.time_off
  for all to authenticated
  using (private.can_edit_hours(teacher_id)) with check (private.can_edit_hours(teacher_id));

-- Замінює весь тиждень разом або ніяк. Викладач завжди змінює свій: чужий
-- p_teacher_id не діє. false — змінити не дозволено.
create function public.save_working_hours(p_hours jsonb, p_teacher_id uuid default null)
returns boolean
language plpgsql set search_path = '' as $$
declare
  owner_id uuid := private.lesson_teacher(p_teacher_id);
begin
  if owner_id is null or not private.can_edit_hours(owner_id) then
    return false;
  end if;
  -- Дві вкладки зберігають по черзі, а не впереміш.
  perform pg_advisory_xact_lock(hashtextextended(owner_id::text, 27));
  delete from public.working_hours where teacher_id = owner_id;
  insert into public.working_hours (teacher_id, weekday, starts_at, ends_at)
    select owner_id, h.weekday, h.starts_at, h.ends_at
    from jsonb_to_recordset(p_hours) h(weekday smallint, starts_at time, ends_at time);
  return true;
end $$;
revoke all on function public.save_working_hours(jsonb, uuid) from public, anon;
grant execute on function public.save_working_hours(jsonb, uuid) to authenticated;
