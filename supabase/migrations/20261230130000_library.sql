-- Бібліотека матеріалів. Наповнює адміністратор, викладач додає матеріал до
-- домашки, учень відкриває лише призначене йому.

create type public.material_kind as enum ('notes', 'tasks', 'test');
create type public.material_level as enum ('easy', 'medium', 'hard');

-- 18. Матеріали. Файл лежить у сховищі library під назвою, що дорівнює id:
-- один матеріал — один файл, і його не замінюють, щоб не змінити задане раніше.
create table public.materials (
  id uuid primary key default gen_random_uuid(),
  title text not null check (trim(title) <> '' and length(title) <= 200),
  topic text not null check (trim(topic) <> '' and length(topic) <= 100),
  grade_from smallint not null check (grade_from between 1 and 12),
  grade_to smallint not null check (grade_to between 1 and 12),
  level public.material_level not null,
  kind public.material_kind not null,
  -- Автор або джерело.
  source text not null check (trim(source) <> '' and length(source) <= 200),
  file_name text not null check (file_name <> ''),
  created_at timestamptz not null default now(),
  -- Прибрано зі списку. Рядок і файл лишаються: матеріал може бути в домашках.
  archived_at timestamptz,
  constraint materials_grades_order check (grade_from <= grade_to)
);

-- 19. Які матеріали додано до завдання.
create table public.assignment_materials (
  assignment_id uuid not null references public.assignments (id) on delete cascade,
  material_id uuid not null references public.materials (id),
  primary key (assignment_id, material_id)
);
create index on public.assignment_materials (material_id);

alter table public.materials enable row level security;
alter table public.assignment_materials enable row level security;
grant select on public.materials, public.assignment_materials to authenticated;
grant insert (id, title, topic, grade_from, grade_to, level, kind, source, file_name)
  on public.materials to authenticated;
grant update (title, topic, grade_from, grade_to, level, kind, source, archived_at)
  on public.materials to authenticated;
grant all on public.materials, public.assignment_materials to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('library', 'library', false, 10485760,
        array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);

-- Чи є матеріал у завданні, яке людина може читати.
create function private.is_assigned_material(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.assignment_materials am
    where am.material_id = p_id and private.can_read_assignment(am.assignment_id)
  )
$$;

create function private.can_read_material(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_admin() or private.is_assigned_material(p_id)
    or (private.is_teacher() and exists (
      select 1 from public.materials m where m.id = p_id and m.archived_at is null
    ))
$$;

create function private.is_library_file(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.materials m where m.id::text = p_name)
$$;

create function private.can_read_library_file(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_admin() or exists (
    select 1 from public.materials m
    where m.id::text = p_name and private.can_read_material(m.id)
  )
$$;

create function private.library_file_uploaded(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from storage.objects o where o.bucket_id = 'library' and o.name = p_id::text
  )
$$;

revoke all on function private.is_assigned_material(uuid), private.can_read_material(uuid),
  private.is_library_file(text), private.can_read_library_file(text),
  private.library_file_uploaded(uuid) from public;
grant execute on function private.is_assigned_material(uuid),
  private.is_library_file(text), private.can_read_library_file(text),
  private.library_file_uploaded(uuid) to authenticated;

create policy "Читають бібліотеку або призначене" on public.materials
  for select to authenticated using (
    (select private.is_admin())
    or ((select private.is_teacher()) and archived_at is null)
    or private.is_assigned_material(id)
  );
create policy "Адміністратор додає, коли файл завантажено" on public.materials
  for insert to authenticated
  with check ((select private.is_admin()) and private.library_file_uploaded(id));
create policy "Адміністратор змінює" on public.materials for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- Записує лише save_homework.
create policy "Читають разом із завданням" on public.assignment_materials
  for select to authenticated using (private.can_read_assignment(assignment_id));

create policy "Читання файлів бібліотеки" on storage.objects for select to authenticated
  using (bucket_id = 'library' and private.can_read_library_file(name));
create policy "Завантаження файлів бібліотеки" on storage.objects for insert to authenticated
  with check (bucket_id = 'library' and owner_id = (select auth.uid())::text
    and private.is_admin() and not private.is_library_file(name)
    and name ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$');
-- Файл матеріалу не видаляє ніхто, лише залишок після перерваного додавання.
create policy "Прибирання зайвих файлів бібліотеки" on storage.objects for delete to authenticated
  using (bucket_id = 'library' and private.is_admin() and not private.is_library_file(name));

create function public.abandoned_library_uploads() returns setof text
language sql stable security definer set search_path = '' as $$
  select o.name from storage.objects o
  where o.bucket_id = 'library' and o.created_at < now() - interval '1 hour'
    and private.is_admin() and not private.is_library_file(o.name)
  order by o.created_at limit 100
$$;
revoke all on function public.abandoned_library_uploads() from public, anon;
grant execute on function public.abandoned_library_uploads() to authenticated;

-- Та сама функція, що й раніше, плюс матеріали. Стару видаляємо: з двома
-- запит без p_materials був би неоднозначним.
drop function public.save_homework(
  uuid, boolean, uuid, uuid, text, text, timestamptz, text, jsonb, text[]
);
create function public.save_homework(
  p_id uuid, p_create boolean, p_student_id uuid, p_group_id uuid,
  p_title text, p_description text, p_due_at timestamptz, p_link_url text,
  p_files jsonb, p_remove text[],
  -- Повний перелік матеріалів. null — не чіпати: так зберігає вкладка зі старим сайтом.
  p_materials uuid[] default null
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

  if p_materials is not null then
    delete from public.assignment_materials
      where assignment_id = p_id and material_id <> all(p_materials);
    -- Уже додане лишається, навіть якщо його прибрали з бібліотеки.
    if exists (
      select 1 from unnest(p_materials) chosen (id)
      where not exists (
        select 1 from public.assignment_materials am
        where am.assignment_id = p_id and am.material_id = chosen.id
      ) and not exists (
        select 1 from public.materials m where m.id = chosen.id and m.archived_at is null
      )
    ) then
      raise exception 'Вибраний матеріал уже прибрали з бібліотеки. Приберіть його із завдання.'
        using errcode = '22023';
    end if;
    insert into public.assignment_materials (assignment_id, material_id)
      select distinct p_id, chosen.id from unnest(p_materials) chosen (id)
      on conflict do nothing;
  end if;
  if p_create then delete from private.homework_uploads where id = p_id; end if;
  return p_id;
end;
$$;

revoke all on function public.save_homework(
  uuid, boolean, uuid, uuid, text, text, timestamptz, text, jsonb, text[], uuid[]
) from public, anon;
grant execute on function public.save_homework(
  uuid, boolean, uuid, uuid, text, text, timestamptz, text, jsonb, text[], uuid[]
) to authenticated;
