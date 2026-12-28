-- Накладання під час вступу до групи й відповідь save_lesson для старого сайту.

-- ───────────── Вступ до групи ─────────────
-- Новий учасник не може мати запланованого уроку в час майбутнього уроку групи.
-- Діє для будь-якого запису: вступ, повернення, перехід. Спрацьовує після правил
-- доступу. Помилка exclusion_violation скасовує всю дію add_group_member разом зі
-- зміною формату, а в detail — уроки учня: [{"starts_at": …, "ends_at": …}].
-- Спершу блокуємо групу, потім учня: такий самий порядок у check_members_are_free.
create function private.check_new_member_is_free() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  busy jsonb;
begin
  if new.left_at is not null or (
    tg_op = 'UPDATE' and old.left_at is null
    and (new.group_id, new.student_id) = (old.group_id, old.student_id)
  ) then
    return null;
  end if;

  perform pg_advisory_xact_lock(hashtextextended(new.group_id::text, 0));
  perform pg_advisory_xact_lock(hashtextextended(new.student_id::text, 0));

  select jsonb_agg(
      jsonb_build_object('starts_at', l.starts_at, 'ends_at', l.ends_at) order by l.starts_at
    ) into busy
    from public.lessons l
    where l.student_id = new.student_id and l.status = 'planned' and l.ends_at > now()
      and exists (
        select 1 from public.lessons g
        where g.group_id = new.group_id and g.status = 'planned' and g.ends_at > now()
          and tstzrange(g.starts_at, g.ends_at) && tstzrange(l.starts_at, l.ends_at)
      );
  if busy is not null then
    raise exception 'В учня вже є уроки в час уроків групи' using
      errcode = 'exclusion_violation', constraint = 'new_member_is_free', detail = busy::text;
  end if;
  return null;
end $$;
revoke all on function private.check_new_member_is_free from public, anon;

create trigger new_member_is_free after insert or update on public.group_members
  for each row execute function private.check_new_member_is_free();

-- Та сама перевірка, що й у group_lessons, додано лише блокування групи.
create or replace function private.check_members_are_free() returns trigger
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

  -- Поки йде вступ до групи, її урок чекає: інакше не побачив би нового учасника.
  perform pg_advisory_xact_lock(hashtextextended(new.group_id::text, 0))
    where new.group_id is not null;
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

-- ───────────── save_lesson для старого й нового сайту ─────────────
-- API обирає функцію за назвами полів. Новий сайт завжди надсилає p_group_id
-- й отримує обʼєкт, старий про нього не знає й отримує текст, як раніше.
-- Тому p_group_id більше не має значення за замовчуванням. Решта без змін.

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
  p_group_id uuid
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

-- Для вкладок зі старим сайтом. Прибрати можна, коли їх уже не буде.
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
  p_note text
) returns text
language sql set search_path = '' as $$
  select public.save_lesson(
    p_id, p_type, p_student_id, p_starts_at, p_ends_at, p_status,
    p_lesson_url, p_topic, p_preparation, p_note, null::uuid
  ) ->> 'result'
$$;

revoke all on function
  public.save_lesson(uuid, public.lesson_type, uuid, timestamptz, timestamptz, public.lesson_status, text, text, text, text),
  public.save_lesson(uuid, public.lesson_type, uuid, timestamptz, timestamptz, public.lesson_status, text, text, text, text, uuid)
  from public, anon;
grant execute on function
  public.save_lesson(uuid, public.lesson_type, uuid, timestamptz, timestamptz, public.lesson_status, text, text, text, text),
  public.save_lesson(uuid, public.lesson_type, uuid, timestamptz, timestamptz, public.lesson_status, text, text, text, text, uuid)
  to authenticated;
