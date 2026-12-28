-- Запрошення учнів і викладачів. Акаунт створює лише Edge Function invite-user
-- серверним ключем, а перевіряє адміністратора вона сама.

-- Профіль, дані учня й заявка записуються разом: або все, або нічого.
-- result: created, lead (заявки немає або акаунт із неї вже є), teacher
-- (викладача немає або його вимкнено). lead_status — щоб повернути заявку,
-- якщо лист не надішлеться.
create function public.create_account(
  p_id uuid,
  p_role public.user_role,
  p_first_name text,
  p_last_name text,
  p_grade smallint default null,
  p_phone text default null,
  p_telegram text default null,
  p_format public.study_format default null,
  p_teacher_id uuid default null,
  p_lead_id uuid default null
) returns jsonb
language plpgsql set search_path = '' as $$
declare
  lead public.leads;
begin
  if p_role not in ('teacher', 'student') then
    raise exception 'Недозволена роль' using errcode = 'check_violation';
  end if;

  if p_role = 'student' then
    if p_lead_id is not null then
      select * into lead from public.leads where id = p_lead_id for update;
      if lead.id is null or lead.student_id is not null then
        return jsonb_build_object('result', 'lead');
      end if;
    end if;
    if p_teacher_id is not null and not exists (
      select 1 from public.profiles
      where id = p_teacher_id and role = 'teacher' and is_active
    ) then
      return jsonb_build_object('result', 'teacher');
    end if;
  end if;

  insert into public.profiles (id, role, first_name, last_name)
    values (p_id, p_role, p_first_name, p_last_name);

  if p_role = 'student' then
    insert into public.students
      (id, grade, goal, phone, telegram, format, teacher_id, parental_consent_at)
      values (p_id, p_grade, lead.goal, p_phone, p_telegram, p_format, p_teacher_id, now());
    update public.leads set student_id = p_id, status = 'active' where id = p_lead_id;
  end if;

  return jsonb_build_object('result', 'created', 'lead_status', lead.status);
end $$;

-- Лист не надіслано: заявка знову без учня. Сам акаунт після цього видаляє
-- функція через Auth, а разом із ним зникають профіль і дані учня.
create function public.release_lead(p_student_id uuid, p_status public.lead_status)
returns void language sql set search_path = '' as $$
  update public.leads
    set student_id = null, status = coalesce(p_status, 'agreeing_terms')
    where student_id = p_student_id
$$;

revoke all on function public.create_account, public.release_lead
  from public, anon, authenticated;
grant execute on function public.create_account, public.release_lead to service_role;

-- ───────────── Що бачить адміністратор ─────────────
-- Пошта й підтвердження запрошення лежать в auth.users, закритій для API.

-- Чи активував запрошення: посилання з листа підтверджує пошту.
create function public.get_account(p_id uuid)
returns table (email text, is_pending boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'Лише для адміністратора' using errcode = 'insufficient_privilege';
  end if;
  return query
    select u.email::text, u.email_confirmed_at is null
    from auth.users u where u.id = p_id;
end $$;

-- Учні — як у private.is_my_student: індивідуальні й поточні в активних групах.
-- Тиждень починається в понеділок за Києвом, скасовані уроки не рахуються.
create function public.list_teachers()
returns table (
  id uuid,
  first_name text,
  last_name text,
  is_active boolean,
  email text,
  is_pending boolean,
  student_count bigint,
  group_names text[],
  week_lesson_count bigint
)
language plpgsql stable security definer set search_path = '' as $$
declare
  week_start timestamp := date_trunc('week', now() at time zone 'Europe/Kyiv');
begin
  if not private.is_admin() then
    raise exception 'Лише для адміністратора' using errcode = 'insufficient_privilege';
  end if;
  return query
    select
      p.id, p.first_name, p.last_name, p.is_active,
      u.email::text, u.email_confirmed_at is null,
      (select count(*) from public.students s where s.teacher_id = p.id)
        + (select count(*)
           from public.group_members m
           join public.groups g on g.id = m.group_id
           where g.teacher_id = p.id and g.is_active and m.left_at is null),
      array(
        select g.name from public.groups g
        where g.teacher_id = p.id and g.is_active order by g.name
      ),
      (select count(*) from public.lessons l
       where l.teacher_id = p.id and l.status <> 'cancelled'
         and l.starts_at >= week_start at time zone 'Europe/Kyiv'
         and l.starts_at < (week_start + interval '7 days') at time zone 'Europe/Kyiv')
    from public.profiles p
    join auth.users u on u.id = p.id
    where p.role = 'teacher'
    order by p.last_name, p.first_name, p.id;
end $$;

revoke all on function public.get_account, public.list_teachers from public, anon;
grant execute on function public.get_account, public.list_teachers to authenticated;
