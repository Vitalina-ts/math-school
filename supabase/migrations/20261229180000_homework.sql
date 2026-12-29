-- Метадані файлу створюються після завантаження через Storage API.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('homework', 'homework', false, 10485760,
        array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);

-- Резервує шлях до того, як завдання стане видимим учням.
create table private.homework_uploads (
  id uuid primary key,
  teacher_id uuid not null references public.profiles (id),
  expires_at timestamptz not null
);
alter table private.homework_uploads enable row level security;

create function private.homework_path_id(p_name text, p_folder text) returns uuid
language sql immutable set search_path = '' as $$
  select case when p_folder in ('assignments', 'submissions') and p_name ~ (
    '^' || p_folder || '/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/'
    || '[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
  ) then split_part(p_name, '/', 2)::uuid end
$$;

create function private.own_unattached_homework(p_name text, p_owner text) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_owner = auth.uid()::text and (
    (private.is_teacher() and private.homework_path_id(p_name, 'assignments') is not null
      and not exists (select 1 from public.assignment_files where path = p_name))
    or (private.is_student() and private.homework_path_id(p_name, 'submissions') is not null
      and not exists (select 1 from public.submission_files where path = p_name))
  )
$$;

create function private.can_read_homework(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_admin() or exists (
    select 1 from public.assignment_files f where f.path = p_name
      and f.assignment_id = private.homework_path_id(p_name, 'assignments')
      and private.can_read_assignment(f.assignment_id)
  ) or exists (
    select 1 from public.submission_files f
    join public.submission_attempts a on a.id = f.attempt_id
    where f.path = p_name and a.submission_id = private.homework_path_id(p_name, 'submissions')
      and private.can_read_submission(a.submission_id)
  )
$$;

create function private.can_upload_homework(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select (
    private.is_teacher() and (
      private.can_edit_assignment(private.homework_path_id(p_name, 'assignments'))
      or exists (
        select 1 from private.homework_uploads u
        where u.id = private.homework_path_id(p_name, 'assignments')
          and u.teacher_id = auth.uid() and u.expires_at > now()
      )
    )
  ) or (
    private.is_student() and exists (
      select 1 from public.submissions s
      where s.id = private.homework_path_id(p_name, 'submissions')
        and s.student_id = auth.uid() and s.status in ('assigned', 'returned')
    )
  )
$$;

revoke all on function private.homework_path_id(text, text),
  private.own_unattached_homework(text, text), private.can_read_homework(text),
  private.can_upload_homework(text) from public;
grant execute on function private.own_unattached_homework(text, text),
  private.can_read_homework(text), private.can_upload_homework(text) to authenticated;

create policy "Читання файлів домашніх завдань" on storage.objects for select to authenticated
  using (bucket_id = 'homework' and (
    private.can_read_homework(name) or private.own_unattached_homework(name, owner_id)
  ));
create policy "Завантаження файлів домашніх завдань" on storage.objects for insert to authenticated
  with check (bucket_id = 'homework' and owner_id = (select auth.uid())::text
    and private.can_upload_homework(name));
create policy "Прибирання неприкріплених файлів" on storage.objects for delete to authenticated
  using (bucket_id = 'homework' and private.own_unattached_homework(name, owner_id));

-- Викладач призначає роботи лише через транзакцію зі знімком складу групи.
drop policy "Викладач створює" on public.assignments;
drop policy "Викладач задає своїм учням" on public.submissions;
drop policy "Автор додає, доки не здали" on public.assignment_files;
drop policy "Автор видаляє, доки не здали" on public.assignment_files;
-- Правило адміністратора також має поважати заборону зміни після здачі.
create policy "Здане не змінюють" on public.assignments as restrictive
  for update to authenticated using (not private.has_attempts(id))
  with check (not private.has_attempts(id));

create function public.homework_targets() returns table (id uuid, kind text, label text)
language sql stable security definer set search_path = '' as $$
  select s.id, 'student', concat_ws(' ', p.first_name, p.last_name)
  from public.students s join public.profiles p on p.id = s.id
  where s.status = 'active' and private.is_my_student(s.id)
  union all
  select g.id, 'group', g.name from public.groups g where private.is_my_active_group(g.id)
  order by 3
$$;

create function public.reserve_homework(p_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_teacher() then raise exception 'Недостатньо прав.' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_id::text, 15));
  if private.is_my_assignment(p_id) then return false; end if;
  if exists (select 1 from public.assignments where id = p_id) then
    raise exception 'Цей шлях недоступний.' using errcode = '42501';
  end if;

  delete from private.homework_uploads where expires_at <= now();
  insert into private.homework_uploads (id, teacher_id, expires_at)
    values (p_id, auth.uid(), now() + interval '1 hour')
    on conflict (id) do update set expires_at = excluded.expires_at
      where private.homework_uploads.teacher_id = auth.uid();
  if not found then raise exception 'Цей шлях недоступний.' using errcode = '42501'; end if;
  return true;
end;
$$;

create function public.save_homework(
  p_id uuid, p_create boolean, p_student_id uuid, p_group_id uuid,
  p_title text, p_description text, p_due_at timestamptz, p_link_url text,
  p_files jsonb, p_remove text[]
) returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_teacher() then raise exception 'Недостатньо прав.' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_id::text, 15));

  if p_create then
    if private.is_my_assignment(p_id) then return p_id; end if;
    if not exists (
      select 1 from private.homework_uploads
      where id = p_id and teacher_id = auth.uid() and expires_at > now()
    ) then raise exception 'Час збереження вичерпано. Спробуйте ще раз.' using errcode = '42501'; end if;

    if (p_student_id is null) = (p_group_id is null) then
      raise exception 'Виберіть одного учня або одну групу.' using errcode = '22023';
    end if;
    if p_student_id is not null and not private.is_my_student(p_student_id)
       or p_group_id is not null and not private.is_my_active_group(p_group_id) then
      raise exception 'Цей учень або група недоступні.' using errcode = '42501';
    end if;

    insert into public.assignments (id, teacher_id, group_id, title, description, due_at, link_url)
      values (p_id, auth.uid(), p_group_id, trim(p_title), p_description, p_due_at, p_link_url);

    insert into public.submissions (assignment_id, student_id)
      select p_id, s.id from public.students s
      where s.status = 'active' and (
        (s.id = p_student_id and private.is_my_student(s.id))
        or exists (
          select 1 from public.group_members m
          join public.groups g on g.id = m.group_id
          where m.group_id = p_group_id and m.student_id = s.id and m.left_at is null
            and g.is_active and g.teacher_id = auth.uid()
        )
      );
    if not found then
      raise exception 'Немає активних учнів, яким можна задати домашнє завдання.' using errcode = '22023';
    end if;
  else
    perform 1 from public.assignments where id = p_id for update;
    if not private.can_edit_assignment(p_id) then
      raise exception 'Це завдання вже не можна змінити.' using errcode = '42501';
    end if;
    update public.assignments set title = trim(p_title), description = p_description,
      due_at = p_due_at, link_url = p_link_url where id = p_id;
    delete from public.assignment_files where assignment_id = p_id and path = any(p_remove);
  end if;

  if exists (
    select 1 from jsonb_to_recordset(p_files) f(path text, file_name text)
    where private.homework_path_id(f.path, 'assignments') is distinct from p_id
      or not exists (
        select 1 from storage.objects o
        where o.bucket_id = 'homework' and o.name = f.path and o.owner_id = auth.uid()::text
      )
  ) then raise exception 'Файл не завантажено.' using errcode = '22023'; end if;

  insert into public.assignment_files (assignment_id, path, file_name)
    select p_id, f.path, f.file_name from jsonb_to_recordset(p_files) f(path text, file_name text);
  if p_create then delete from private.homework_uploads where id = p_id; end if;
  return p_id;
end;
$$;

create function public.teacher_homework() returns table (
  id uuid, title text, due_at timestamptz, recipient text, editable boolean
)
language sql stable security definer set search_path = '' as $$
  select a.id, a.title, a.due_at, coalesce(g.name, (
    select concat_ws(' ', p.first_name, p.last_name)
    from public.submissions s join public.profiles p on p.id = s.student_id
    where s.assignment_id = a.id and private.is_my_student(s.student_id)
    limit 1
  )), private.can_edit_assignment(a.id)
  from public.assignments a left join public.groups g on g.id = a.group_id
  where a.teacher_id = auth.uid() and private.is_teacher()
  order by a.created_at desc
$$;

-- Повертає лише власні неприкріплені файли після перерваного збереження.
create function public.abandoned_homework_uploads() returns setof text
language sql stable security definer set search_path = '' as $$
  select o.name from storage.objects o
  where o.bucket_id = 'homework' and o.owner_id = auth.uid()::text
    and o.created_at < now() - interval '1 hour'
    and private.is_teacher() and private.own_unattached_homework(o.name, o.owner_id)
  order by o.created_at limit 100
$$;

revoke all on function public.homework_targets(), public.reserve_homework(uuid),
  public.save_homework(uuid, boolean, uuid, uuid, text, text, timestamptz, text, jsonb, text[]),
  public.teacher_homework(), public.abandoned_homework_uploads() from public, anon;
grant execute on function public.homework_targets(), public.reserve_homework(uuid),
  public.save_homework(uuid, boolean, uuid, uuid, text, text, timestamptz, text, jsonb, text[]),
  public.teacher_homework(), public.abandoned_homework_uploads() to authenticated;
create function public.delete_homework(p_id uuid) returns text[]
language plpgsql security definer set search_path = '' as $$
declare
  paths text[];
begin
  perform pg_advisory_xact_lock(hashtextextended(p_id::text, 15));
  perform 1 from public.assignments where id = p_id for update;
  if not private.can_edit_assignment(p_id) then
    raise exception 'Це завдання вже не можна видалити.' using errcode = '42501';
  end if;

  select coalesce(array_agg(f.path), array[]::text[]) into paths
    from public.assignment_files f where f.assignment_id = p_id;
  delete from public.assignments where id = p_id;
  return paths;
end;
$$;

revoke all on function public.delete_homework(uuid) from public, anon;
grant execute on function public.delete_homework(uuid) to authenticated;
