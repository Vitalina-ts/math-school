-- Список і профіль учня для адміністратора.
-- Функції працюють із правами того, хто питає (security invoker): хто не
-- адміністратор, отримає лише те, що й так дозволяють правила доступу.

-- Апострофи пишуть по-різному, а регістр не важливий.
create function private.search_text(value text) returns text
language sql immutable set search_path = '' as $$
  select lower(translate(value, '’ʼ`‘', ''''''''''))
$$;
revoke all on function private.search_text from public, anon;
grant execute on function private.search_text to authenticated;

-- По 20 учнів. Якщо сторінки з таким номером немає, повертає останню.
-- p_status: active, paused або disabled (вхід вимкнено).
create function public.list_students(
  p_search text default '',
  p_teacher_id uuid default null,
  p_format public.study_format default null,
  p_status text default null,
  p_page integer default 1
)
returns table (
  id uuid,
  first_name text,
  last_name text,
  grade smallint,
  format public.study_format,
  status public.student_status,
  is_active boolean,
  teacher_name text,
  group_name text,
  total bigint,
  page bigint
)
language sql stable set search_path = '' as $$
  with found as (
    select
      p.id, p.first_name, p.last_name, s.grade, s.format, s.status, p.is_active,
      t.first_name || ' ' || t.last_name as teacher_name,
      g.name as group_name
    from public.students s
    join public.profiles p on p.id = s.id
    left join public.group_members m on m.student_id = s.id and m.left_at is null
    left join public.groups g on g.id = m.group_id
    -- Учня групи веде викладач групи, доки вона активна.
    left join public.profiles t
      on t.id = coalesce(s.teacher_id, case when g.is_active then g.teacher_id end)
    where (p_teacher_id is null or t.id = p_teacher_id)
      and (p_format is null or s.format = p_format)
      and (
        p_status is null
        or (p_status = 'disabled' and not p.is_active)
        or (p_status = s.status::text and p.is_active)
      )
      and not exists (
        select 1
        from unnest(string_to_array(private.search_text(p_search), ' ')) word
        where strpos(private.search_text(p.first_name || ' ' || p.last_name), word) = 0
      )
  ),
  size as (
    select count(*) as total,
      least(greatest(p_page, 1), greatest(ceil(count(*) / 20.0), 1))::bigint as page
    from found
  )
  select found.*, size.total, size.page
  from found cross join size
  order by found.last_name, found.first_name, found.id
  limit 20 offset (select (size.page - 1) * 20 from size)
$$;

create function public.get_student(p_id uuid)
returns table (
  id uuid,
  first_name text,
  last_name text,
  is_active boolean,
  grade smallint,
  goal text,
  phone text,
  telegram text,
  format public.study_format,
  teacher_id uuid,
  status public.student_status,
  color text,
  group_name text,
  group_teacher_name text,
  -- Майбутні уроки з теперішнім викладачем: після його зміни лишаться за ним.
  planned_lesson_count bigint
)
language sql stable set search_path = '' as $$
  select
    p.id, p.first_name, p.last_name, p.is_active,
    s.grade, s.goal, s.phone, s.telegram, s.format, s.teacher_id, s.status, s.color,
    g.name, t.first_name || ' ' || t.last_name,
    (select count(*) from public.lessons l
     where l.student_id = s.id and l.teacher_id = s.teacher_id
       and l.status = 'planned' and l.starts_at > now())
  from public.students s
  join public.profiles p on p.id = s.id
  left join public.group_members m on m.student_id = s.id and m.left_at is null
  left join public.groups g on g.id = m.group_id
  left join public.profiles t on t.id = g.teacher_id
  where s.id = p_id
$$;

-- Імʼя й навчальні дані лежать у двох таблицях: зберігаємо разом або ніяк.
-- Результат: saved, missing (немає або не дозволено), group (учень ще в групі),
-- teacher (викладача не вибрано або вимкнено).
create function public.update_student(
  p_id uuid,
  p_first_name text,
  p_last_name text,
  p_grade smallint,
  p_goal text,
  p_phone text,
  p_telegram text,
  p_format public.study_format,
  p_teacher_id uuid,
  p_color text
) returns text
language plpgsql set search_path = '' as $$
declare
  old_teacher_id uuid;
begin
  if not private.is_admin() then
    return 'missing';
  end if;
  select s.teacher_id into old_teacher_id
    from public.students s where s.id = p_id for update;
  if not found then
    return 'missing';
  end if;

  if p_format = 'individual' then
    if exists (
      select 1 from public.group_members m
      where m.student_id = p_id and m.left_at is null
    ) then
      return 'group';
    end if;
    -- Вимкнений викладач може лишитися, але вибрати його знову не можна.
    if p_teacher_id is null or (
      p_teacher_id is distinct from old_teacher_id and not exists (
        select 1 from public.profiles p
        where p.id = p_teacher_id and p.role = 'teacher' and p.is_active
      )
    ) then
      return 'teacher';
    end if;
  end if;

  update public.profiles set first_name = p_first_name, last_name = p_last_name
    where id = p_id;
  update public.students set
    grade = p_grade, goal = p_goal, phone = p_phone, telegram = p_telegram,
    format = p_format, color = p_color,
    teacher_id = case when p_format = 'individual' then p_teacher_id end
    where id = p_id;
  return 'saved';
end $$;

revoke all on function public.list_students, public.get_student, public.update_student
  from public, anon;
grant execute on function public.list_students, public.get_student, public.update_student
  to authenticated;
