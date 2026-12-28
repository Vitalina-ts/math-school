-- Групи: список, збереження та склад для адміністратора, назва й викладач для учня.

create function public.list_groups()
returns table (
  id uuid,
  name text,
  teacher_id uuid,
  teacher_name text,
  lesson_url text,
  color text,
  is_active boolean,
  member_count bigint,
  planned_lesson_count bigint,
  -- Майбутні уроки з теперішнім викладачем: після його зміни лишаться за ним.
  teacher_lesson_count bigint
)
language sql stable set search_path = '' as $$
  select
    g.id, g.name, g.teacher_id, t.first_name || ' ' || t.last_name,
    g.lesson_url, g.color, g.is_active,
    (select count(*) from public.group_members m
     where m.group_id = g.id and m.left_at is null),
    count(l.id),
    count(l.id) filter (where l.teacher_id = g.teacher_id)
  from public.groups g
  join public.profiles t on t.id = g.teacher_id
  left join public.lessons l
    on l.group_id = g.id and l.status = 'planned' and l.starts_at > now()
  where private.is_admin()
  group by g.id, t.id
  order by g.is_active desc, g.name, g.id
$$;

-- Нова група, якщо p_id порожній. Результат: saved, missing (немає або не
-- дозволено), teacher (викладача не вибрано або вимкнено).
create function public.save_group(
  p_id uuid,
  p_name text,
  p_teacher_id uuid,
  p_lesson_url text,
  p_color text
) returns table (result text, group_id uuid)
language plpgsql set search_path = '' as $$
declare
  old_teacher_id uuid;
  saved_id uuid;
begin
  if not private.is_admin() then
    return query select 'missing', null::uuid;
    return;
  end if;
  if p_id is not null then
    select g.teacher_id into old_teacher_id
      from public.groups g where g.id = p_id for update;
    if not found then
      return query select 'missing', null::uuid;
      return;
    end if;
  end if;
  -- Вимкнений викладач може лишитися, але вибрати його знову не можна.
  if p_teacher_id is null or (
    p_teacher_id is distinct from old_teacher_id and not exists (
      select 1 from public.profiles p
      where p.id = p_teacher_id and p.role = 'teacher' and p.is_active
    )
  ) then
    return query select 'teacher', null::uuid;
    return;
  end if;

  if p_id is null then
    insert into public.groups (name, teacher_id, lesson_url, color)
      values (p_name, p_teacher_id, p_lesson_url, p_color)
      returning id into saved_id;
  else
    update public.groups set
      name = p_name, teacher_id = p_teacher_id,
      lesson_url = p_lesson_url, color = p_color
      where id = p_id returning id into saved_id;
  end if;
  return query select 'saved', saved_id;
end $$;

-- Зміна формату й додавання — одна дія: разом або ніяк.
-- Результат: added, missing, closed (групу закрито), inactive (учень на паузі
-- або без доступу), member (уже в цій групі), busy (в іншій групі),
-- format (навчається індивідуально, а згоди змінити формат не було).
create function public.add_group_member(
  p_group_id uuid,
  p_student_id uuid,
  p_change_format boolean default false
) returns text
language plpgsql set search_path = '' as $$
declare
  student record;
  current_group_id uuid;
  group_is_active boolean;
begin
  if not private.is_admin() then
    return 'missing';
  end if;
  -- Рядки блокуємо, щоб двоє адміністраторів не завадили одне одному.
  select g.is_active into group_is_active
    from public.groups g where g.id = p_group_id for share;
  if not found then
    return 'missing';
  end if;
  select s.format, s.status into student
    from public.students s where s.id = p_student_id for update;
  if not found then
    return 'missing';
  end if;
  if not group_is_active then
    return 'closed';
  end if;

  select m.group_id into current_group_id
    from public.group_members m
    where m.student_id = p_student_id and m.left_at is null;
  if found then
    return case when current_group_id = p_group_id then 'member' else 'busy' end;
  end if;
  if student.status <> 'active' or not exists (
    select 1 from public.profiles p where p.id = p_student_id and p.is_active
  ) then
    return 'inactive';
  end if;
  if student.format <> 'group' then
    if not coalesce(p_change_format, false) then
      return 'format';
    end if;
    update public.students set format = 'group', teacher_id = null
      where id = p_student_id;
  end if;

  insert into public.group_members (group_id, student_id)
    values (p_group_id, p_student_id);
  return 'added';
end $$;

-- Час виходу ставить база: годинник компʼютера може відставати.
create function public.remove_group_member(p_group_id uuid, p_student_id uuid)
returns boolean
language plpgsql set search_path = '' as $$
begin
  if not private.is_admin() then
    return false;
  end if;
  update public.group_members set left_at = now()
    where group_id = p_group_id and student_id = p_student_id and left_at is null;
  return found;
end $$;

-- Учень дізнається лише назву своєї групи та імʼя викладача. Доступу до
-- чужих рядків profiles це не дає, про інших учасників не каже нічого.
create function public.my_group()
returns table (name text, teacher_first_name text, teacher_last_name text)
language sql stable security definer set search_path = '' as $$
  select g.name, t.first_name, t.last_name
  from public.group_members m
  join public.groups g on g.id = m.group_id
  join public.profiles t on t.id = g.teacher_id
  where private.is_student() and m.student_id = auth.uid() and m.left_at is null
$$;

revoke all on function
  public.list_groups, public.save_group, public.add_group_member,
  public.remove_group_member, public.my_group
  from public, anon;
grant execute on function
  public.list_groups, public.save_group, public.add_group_member,
  public.remove_group_member, public.my_group
  to authenticated;
