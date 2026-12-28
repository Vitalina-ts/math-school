-- Групові уроки: зайнятість учасників, збереження й щотижневі серії.

-- ───────────── Зайнятість учасників ─────────────
-- Обмеження student_is_free групових уроків не бачить: у них немає student_id.
-- Тригер спрацьовує після правил доступу, тому про чужу групу не розповість.
-- Діє для будь-якого запису. Помилка — exclusion_violation, як у student_is_free:
--   members_are_free — учасник групи має індивідуальний урок, у detail їхні id;
--   student_is_free  — в учня в цей час урок його групи;
--   group_is_free    — у групи вже є урок, наприклад з попереднім викладачем.
create function private.check_members_are_free() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  busy uuid[];
begin
  -- Тему чи посилання можна змінити й тоді, коли накладання вже є.
  if new.status <> 'planned' or (
    tg_op = 'UPDATE' and old.status = 'planned'
    and (new.starts_at, new.ends_at) = (old.starts_at, old.ends_at)
    and new.student_id is not distinct from old.student_id
    and new.group_id is not distinct from old.group_id
  ) then
    return null;
  end if;

  -- Два одночасні записи про того самого учня чекають один на одного, а не
  -- пропускають накладання. Порядок однаковий, щоб не заблокувати одне одного.
  perform pg_advisory_xact_lock(hashtextextended(s.id::text, 0))
    from (
      select new.student_id as id where new.student_id is not null
      union all
      (select m.student_id from public.group_members m
       where m.group_id = new.group_id and m.left_at is null
       order by m.student_id)
    ) s;

  if new.group_id is null then
    if exists (
      select 1 from public.lessons l
      join public.group_members m on m.group_id = l.group_id and m.left_at is null
      where m.student_id = new.student_id and l.status = 'planned'
        and tstzrange(l.starts_at, l.ends_at) && tstzrange(new.starts_at, new.ends_at)
    ) then
      raise exception 'В учня вже є урок групи'
        using errcode = 'exclusion_violation', constraint = 'student_is_free';
    end if;
    return null;
  end if;

  select array_agg(distinct l.student_id) into busy
    from public.group_members m
    join public.lessons l on l.student_id = m.student_id
    where m.group_id = new.group_id and m.left_at is null and l.status = 'planned'
      and tstzrange(l.starts_at, l.ends_at) && tstzrange(new.starts_at, new.ends_at);
  if busy is not null then
    raise exception 'Учасники групи зайняті' using
      errcode = 'exclusion_violation', constraint = 'members_are_free', detail = busy::text;
  end if;
  if exists (
    select 1 from public.lessons l
    where l.group_id = new.group_id and l.id <> new.id and l.status = 'planned'
      and tstzrange(l.starts_at, l.ends_at) && tstzrange(new.starts_at, new.ends_at)
  ) then
    raise exception 'У групи вже є урок'
      using errcode = 'exclusion_violation', constraint = 'group_is_free';
  end if;
  return null;
end $$;
revoke all on function private.check_members_are_free from public, anon;

create trigger members_are_free after insert or update on public.lessons
  for each row execute function private.check_members_are_free();

-- Імена за id. Працює з правами викладача: чужого учня правила не покажуть.
create function private.student_names(p_ids text) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(p.first_name || ' ' || p.last_name order by p.last_name, p.first_name), '[]')
  from public.profiles p
  where p.id = any (coalesce(nullif(p_ids, ''), '{}')::uuid[]) and private.is_my_student(p.id)
$$;

-- ───────────── Один урок ─────────────
-- Результат: {"result": …}: saved, missing (уроку немає або він чужий),
-- student (учень чужий), group (група чужа або закрита), teacher_busy,
-- student_busy, group_busy, trial, members_busy і тоді "students": [імена].
-- Груповий урок не можна перетворити на індивідуальний, і навпаки.

drop function public.save_lesson;
create function public.save_lesson(
  p_id uuid,
  p_type public.lesson_type,
  p_student_id uuid,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_status public.lesson_status,
  p_lesson_url text,
  p_topic text,
  p_preparation text,
  p_note text,
  p_group_id uuid default null
) returns jsonb
language plpgsql set search_path = '' as $$
declare
  saved_id uuid;
  violated text;
  busy_ids text;
begin
  if not private.is_teacher() then
    return '{"result": "missing"}';
  end if;

  if p_id is null then
    insert into public.lessons
      (type, teacher_id, student_id, group_id, starts_at, ends_at, status,
       lesson_url, topic, preparation)
    values
      (p_type, auth.uid(), p_student_id, p_group_id, p_starts_at, p_ends_at, p_status,
       p_lesson_url, p_topic, p_preparation)
    returning id into saved_id;
  else
    update public.lessons set
      type = p_type, student_id = p_student_id, group_id = p_group_id,
      starts_at = p_starts_at, ends_at = p_ends_at, status = p_status,
      lesson_url = p_lesson_url, topic = p_topic, preparation = p_preparation
      where id = p_id and (type = 'group') = (p_type = 'group')
      returning id into saved_id;
    if saved_id is null then
      return '{"result": "missing"}';
    end if;
  end if;

  if trim(coalesce(p_note, '')) = '' then
    delete from public.lesson_notes where lesson_id = saved_id;
  else
    insert into public.lesson_notes (lesson_id, body) values (saved_id, p_note)
      on conflict (lesson_id) do update set body = excluded.body;
  end if;
  return '{"result": "saved"}';
exception
  when exclusion_violation or unique_violation then
    get stacked diagnostics violated = constraint_name, busy_ids = pg_exception_detail;
    if violated = 'members_are_free' then
      return jsonb_build_object(
        'result', 'members_busy', 'students', private.student_names(busy_ids)
      );
    end if;
    return jsonb_build_object('result', case violated
      when 'teacher_is_free' then 'teacher_busy'
      when 'student_is_free' then 'student_busy'
      when 'group_is_free' then 'group_busy'
      when 'one_trial_per_student' then 'trial'
    end);
  when insufficient_privilege then
    return jsonb_build_object(
      'result', case when p_type = 'group' then 'group' else 'student' end
    );
end $$;

-- ───────────── Серії ─────────────
-- Ті самі дії, що й у lesson_series, тепер і для груп. Нові причини в busy:
-- group (у групи вже є урок) і members, тоді є ще й "students": [імена].

drop function private.busy_date;
create function private.busy_date(p_local timestamp, p_constraint text, p_ids text)
returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'at', to_char(p_local, 'YYYY-MM-DD"T"HH24:MI'),
    'reason', case p_constraint
      when 'teacher_is_free' then 'teacher'
      when 'student_is_free' then 'student'
      when 'group_is_free' then 'group'
      when 'members_are_free' then 'members'
      else 'no_time'
    end
  ) || case when p_constraint = 'members_are_free'
    then jsonb_build_object('students', private.student_names(p_ids)) else '{}' end
$$;

drop function private.add_weekly_lessons;
create function private.add_weekly_lessons(
  p_series_id uuid,
  p_student_id uuid,
  p_group_id uuid,
  p_start timestamptz,
  p_length interval,
  p_from integer,
  p_to integer,
  p_lesson_url text,
  p_topic text,
  p_preparation text
) returns jsonb
language plpgsql set search_path = '' as $$
declare
  busy jsonb := '[]';
  local_start timestamp;
  start_at timestamptz;
  violated text;
  busy_ids text;
begin
  for week in p_from..p_to loop
    -- Додаємо дні до київського часу, а не години до UTC.
    local_start := (p_start at time zone 'Europe/Kyiv') + make_interval(days => 7 * week);
    start_at := case when week = 0 then p_start else private.kyiv_moment(local_start) end;
    if start_at is null then
      busy := busy || private.busy_date(local_start, null, null);
      continue;
    end if;
    begin
      insert into public.lessons
        (type, teacher_id, student_id, group_id, starts_at, ends_at, lesson_url, topic, preparation, series_id)
      values
        ((case when p_group_id is null then 'individual' else 'group' end)::public.lesson_type,
         auth.uid(), p_student_id, p_group_id, start_at, start_at + p_length,
         p_lesson_url, p_topic, p_preparation, p_series_id);
    exception when exclusion_violation then
      get stacked diagnostics violated = constraint_name, busy_ids = pg_exception_detail;
      busy := busy || private.busy_date(local_start, violated, busy_ids);
    end;
  end loop;
  if busy <> '[]' then
    raise exception using errcode = 'MS001';
  end if;
  return busy;
exception when sqlstate 'MS001' then
  -- Додані уроки скасовано разом із блоком, а список лишився.
  return busy;
end $$;

drop function public.create_lesson_series;
create function public.create_lesson_series(
  p_weeks integer,
  p_student_id uuid,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_lesson_url text,
  p_topic text,
  p_preparation text,
  p_note text,
  p_group_id uuid default null
) returns jsonb
language plpgsql set search_path = '' as $$
declare
  new_series uuid := gen_random_uuid();
  busy jsonb;
begin
  if not private.is_teacher() then
    return '{"result": "missing"}';
  end if;
  if num_nonnulls(p_student_id, p_group_id) > 1 then
    raise exception 'Або учень, або група' using errcode = '22023';
  end if;
  if p_group_id is null and private.is_my_student(p_student_id) is not true then
    return '{"result": "student"}';
  end if;
  if p_group_id is not null and private.is_my_active_group(p_group_id) is not true then
    return '{"result": "group"}';
  end if;
  if p_weeks is null or p_weeks not between 2 and 12 then
    raise exception 'Від 2 до 12 тижнів' using errcode = '22023';
  end if;

  busy := private.add_weekly_lessons(
    new_series, p_student_id, p_group_id, p_starts_at, p_ends_at - p_starts_at,
    0, p_weeks - 1, p_lesson_url, p_topic, p_preparation
  );
  if busy <> '[]' then
    return jsonb_build_object('result', 'busy', 'busy', busy);
  end if;
  -- Приватна нотатка — лише до першого уроку.
  if trim(coalesce(p_note, '')) <> '' then
    insert into public.lesson_notes (lesson_id, body)
      select id, p_note from public.lessons
      where series_id = new_series and starts_at = p_starts_at;
  end if;
  return '{"result": "saved"}';
end $$;

create or replace function public.extend_lesson_series(
  p_series_id uuid,
  p_last_id uuid,
  p_weeks integer
) returns jsonb
language plpgsql set search_path = '' as $$
declare
  last_lesson public.lessons;
  busy jsonb;
begin
  if not private.is_teacher() then
    return '{"result": "missing"}';
  end if;
  if p_weeks is null or p_weeks not between 1 and 12 then
    raise exception 'Від 1 до 12 тижнів' using errcode = '22023';
  end if;
  -- Другий одночасний запит чекає тут і далі бачить уже продовжену серію.
  perform pg_advisory_xact_lock(hashtextextended(p_series_id::text, 0));

  select * into last_lesson from public.lessons
    where series_id = p_series_id
    order by starts_at desc, id limit 1;
  if last_lesson.id is null
    or last_lesson.teacher_id <> auth.uid()
    or (private.is_my_student(last_lesson.student_id)
      or private.is_my_active_group(last_lesson.group_id)) is not true
  then
    return '{"result": "missing"}';
  end if;
  if last_lesson.id is distinct from p_last_id then
    return '{"result": "extended"}';
  end if;

  busy := private.add_weekly_lessons(
    p_series_id, last_lesson.student_id, last_lesson.group_id, last_lesson.starts_at,
    last_lesson.ends_at - last_lesson.starts_at,
    1, p_weeks, last_lesson.lesson_url, null, null
  );
  if busy <> '[]' then
    return jsonb_build_object('result', 'busy', 'busy', busy);
  end if;
  return '{"result": "saved"}';
end $$;

create or replace function public.update_lesson_series(
  p_id uuid,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_cancel boolean,
  p_lesson_url text,
  p_topic text,
  p_preparation text,
  p_note text
) returns jsonb
language plpgsql set search_path = '' as $$
declare
  old_lesson public.lessons;
  item public.lessons;
  items public.lessons[];
  old_local timestamp;
  new_local timestamp := p_starts_at at time zone 'Europe/Kyiv';
  new_length interval := p_ends_at - p_starts_at;
  same_length boolean;
  local_start timestamp;
  start_at timestamptz;
  busy jsonb := '[]';
  violated text;
  busy_ids text;
begin
  if not private.is_teacher() then
    return '{"result": "missing"}';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(series_id::text, 0))
    from public.lessons where id = p_id;

  select * into old_lesson from public.lessons
    where id = p_id and series_id is not null
      and teacher_id = auth.uid() and status = 'planned' and starts_at > now()
      and (private.is_my_student(student_id) or private.is_my_active_group(group_id))
    for update;
  if old_lesson.id is null then
    return '{"result": "missing"}';
  end if;
  old_local := old_lesson.starts_at at time zone 'Europe/Kyiv';
  same_length := new_length = old_lesson.ends_at - old_lesson.starts_at;

  select array_agg(l order by l.starts_at, l.id) into items
    from public.lessons l
    where l.series_id = old_lesson.series_id and l.teacher_id = auth.uid()
      and l.status = 'planned' and l.starts_at >= old_lesson.starts_at
      and l.starts_at > now();

  -- Спершу звільняємо старий час усіх цих уроків: інакше зсув на тиждень
  -- наштовхнувся б на сусідній урок тієї самої серії.
  update public.lessons set status = 'cancelled'
    where id in (select i.id from unnest(items) i);

  foreach item in array items loop
    local_start := item.starts_at at time zone 'Europe/Kyiv';
    local_start := local_start::date + (new_local::date - old_local::date)
      + case when new_local::time = old_local::time
          then local_start::time else new_local::time end;
    start_at := case
      when item.id = p_id then p_starts_at
      when p_starts_at = old_lesson.starts_at then item.starts_at
      else private.kyiv_moment(local_start)
    end;
    if start_at is null then
      busy := busy || private.busy_date(local_start, null, null);
      continue;
    end if;
    begin
      update public.lessons set
        starts_at = start_at,
        ends_at = start_at
          + case when same_length then item.ends_at - item.starts_at else new_length end,
        status = (case when p_cancel then 'cancelled' else 'planned' end)::public.lesson_status,
        lesson_url = case when p_lesson_url is distinct from old_lesson.lesson_url
          then p_lesson_url else item.lesson_url end,
        topic = case when p_topic is distinct from old_lesson.topic
          then p_topic else item.topic end,
        preparation = case when p_preparation is distinct from old_lesson.preparation
          then p_preparation else item.preparation end
        where id = item.id;
    exception when exclusion_violation then
      get stacked diagnostics violated = constraint_name, busy_ids = pg_exception_detail;
      busy := busy || private.busy_date(local_start, violated, busy_ids);
    end;
  end loop;
  if busy <> '[]' then
    raise exception using errcode = 'MS001';
  end if;

  if trim(coalesce(p_note, '')) = '' then
    delete from public.lesson_notes where lesson_id = p_id;
  else
    insert into public.lesson_notes (lesson_id, body) values (p_id, p_note)
      on conflict (lesson_id) do update set body = excluded.body;
  end if;
  return '{"result": "saved"}';
exception when sqlstate 'MS001' then
  return jsonb_build_object('result', 'busy', 'busy', busy);
end $$;

revoke all on function
  private.student_names, private.busy_date, private.add_weekly_lessons,
  public.save_lesson, public.create_lesson_series
  from public, anon;
grant execute on function
  private.student_names, private.busy_date, private.add_weekly_lessons,
  public.save_lesson, public.create_lesson_series
  to authenticated;
