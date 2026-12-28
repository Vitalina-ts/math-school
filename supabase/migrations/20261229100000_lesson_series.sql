-- Щотижневі уроки: створити серію, змінити «цей і наступні», продовжити.
-- Правила повторення немає: кожен урок — окремий рядок зі спільним series_id.
-- Функції працюють з правами викладача (security invoker), тож чинні правила
-- доступу діють і тут. Групові серії додасть картка 13.
--
-- Кожна дія виконується повністю або ніяк. Відповідь: {"result": …}, а для
-- busy ще й "busy": [{"at": "2027-01-04T16:00", "reason": …}] за Києвом.
-- reason: teacher, student або no_time (годину пропустило переведення годинника).

-- Київські дата й час → момент. Порожньо, якщо такого часу немає. З двох
-- однакових годин восени — перша, як fromKyivFields на сайті.
create function private.kyiv_moment(p_local timestamp) returns timestamptz
language sql stable set search_path = '' as $$
  select case
    when (m - interval '1 hour') at time zone 'Europe/Kyiv' = p_local
      then m - interval '1 hour'
    when m at time zone 'Europe/Kyiv' = p_local then m
  end
  from (select p_local at time zone 'Europe/Kyiv' as m) t
$$;

create function private.busy_date(p_local timestamp, p_constraint text) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object(
    'at', to_char(p_local, 'YYYY-MM-DD"T"HH24:MI'),
    'reason', case p_constraint
      when 'teacher_is_free' then 'teacher'
      when 'student_is_free' then 'student'
      else 'no_time'
    end
  )
$$;

-- Уроки за p_from…p_to тижнів після p_start. Повертає зайняті дати; якщо вони
-- є, не додає жодного уроку.
create function private.add_weekly_lessons(
  p_series_id uuid,
  p_student_id uuid,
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
begin
  for week in p_from..p_to loop
    -- Додаємо дні до київського часу, а не години до UTC.
    local_start := (p_start at time zone 'Europe/Kyiv') + make_interval(days => 7 * week);
    start_at := case when week = 0 then p_start else private.kyiv_moment(local_start) end;
    if start_at is null then
      busy := busy || private.busy_date(local_start, null);
      continue;
    end if;
    begin
      insert into public.lessons
        (type, teacher_id, student_id, starts_at, ends_at, lesson_url, topic, preparation, series_id)
      values
        ('individual', auth.uid(), p_student_id, start_at, start_at + p_length,
         p_lesson_url, p_topic, p_preparation, p_series_id);
    exception when exclusion_violation then
      get stacked diagnostics violated = constraint_name;
      busy := busy || private.busy_date(local_start, violated);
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

-- Результат: saved, busy, missing (викликав не викладач), student (учень чужий).
create function public.create_lesson_series(
  p_weeks integer,
  p_student_id uuid,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_lesson_url text,
  p_topic text,
  p_preparation text,
  p_note text
) returns jsonb
language plpgsql set search_path = '' as $$
declare
  new_series uuid := gen_random_uuid();
  busy jsonb;
begin
  if not private.is_teacher() then
    return '{"result": "missing"}';
  end if;
  if private.is_my_student(p_student_id) is not true then
    return '{"result": "student"}';
  end if;
  if p_weeks is null or p_weeks not between 2 and 12 then
    raise exception 'Від 2 до 12 тижнів' using errcode = '22023';
  end if;

  busy := private.add_weekly_lessons(
    new_series, p_student_id, p_starts_at, p_ends_at - p_starts_at,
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

-- Продовжити після останнього уроку серії. p_last_id — урок, який викладач
-- бачив останнім. Якщо останній уже інший, серію щойно продовжили: extended.
-- Тему й підготовку не копіюємо: вони в кожного уроку свої.
create function public.extend_lesson_series(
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
    or last_lesson.type <> 'individual'
    or last_lesson.teacher_id <> auth.uid()
    or private.is_my_student(last_lesson.student_id) is not true
  then
    return '{"result": "missing"}';
  end if;
  if last_lesson.id is distinct from p_last_id then
    return '{"result": "extended"}';
  end if;

  busy := private.add_weekly_lessons(
    p_series_id, last_lesson.student_id, last_lesson.starts_at,
    last_lesson.ends_at - last_lesson.starts_at,
    1, p_weeks, last_lesson.lesson_url, null, null
  );
  if busy <> '[]' then
    return jsonb_build_object('result', 'busy', 'busy', busy);
  end if;
  return '{"result": "saved"}';
end $$;

-- «Цей і наступні»: цей урок і пізніші заплановані уроки серії, які ще не
-- почалися. Минулих, проведених, пропущених і скасованих не чіпає. На наступні
-- переносить лише те, що змінили в цьому: новий час — однаковий для всіх, а
-- новий день — зсув на стільки ж днів. Усе за Києвом.
create function public.update_lesson_series(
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
begin
  if not private.is_teacher() then
    return '{"result": "missing"}';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(series_id::text, 0))
    from public.lessons where id = p_id;

  select * into old_lesson from public.lessons
    where id = p_id and series_id is not null and type = 'individual'
      and teacher_id = auth.uid() and status = 'planned' and starts_at > now()
      and private.is_my_student(student_id)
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
      busy := busy || private.busy_date(local_start, null);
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
      get stacked diagnostics violated = constraint_name;
      busy := busy || private.busy_date(local_start, violated);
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

revoke all on function private.kyiv_moment, private.busy_date, private.add_weekly_lessons
  from public, anon;
grant execute on function private.kyiv_moment, private.busy_date, private.add_weekly_lessons
  to authenticated;
revoke all on function public.create_lesson_series, public.extend_lesson_series,
  public.update_lesson_series from public, anon;
grant execute on function public.create_lesson_series, public.extend_lesson_series,
  public.update_lesson_series to authenticated;
