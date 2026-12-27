-- Правила доступу. Таблиця «хто що може» — у docs/access.md.
--
-- Два рівні захисту:
--   1. grant — які дії та стовпці взагалі доступні через API;
--   2. policy — які саме рядки.
-- Supabase має одну роль authenticated на всіх, хто увійшов, тож
-- адміністратора, викладача й учня розрізняють правила.

-- ───────────── Спершу забираємо все ─────────────

revoke all on all tables in schema public from public, anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
grant all on all tables in schema public to service_role;

-- Нові таблиці й функції теж народжуються закритими.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;
alter default privileges revoke execute on functions from public;

-- ───────────── Допоміжні функції ─────────────
-- Схема private не відкрита в API. security definer потрібен, щоб перевірка
-- бачила таблиці повністю, а правила не викликали одне одного по колу.

create schema private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- «Хто я». Вимкнений акаунт не має ролі, тому не проходить жодного правила.
create function private.my_role() returns public.user_role
language sql stable security definer set search_path = '' as $$
  select p.role from public.profiles p where p.id = auth.uid() and p.is_active
$$;

create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.my_role() = 'admin', false)
$$;

create function private.is_teacher() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.my_role() = 'teacher', false)
$$;

create function private.is_student() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.my_role() = 'student', false)
$$;

-- «Чи це моя група» — для викладача, також закрита.
create function private.is_my_group(gid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_teacher() and exists (
    select 1 from public.groups g where g.id = gid and g.teacher_id = auth.uid()
  )
$$;

create function private.is_my_open_group(gid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_teacher() and exists (
    select 1 from public.groups g
    where g.id = gid and g.teacher_id = auth.uid() and g.closed_at is null
  )
$$;

-- «Чи це мій учень» — зараз: індивідуально або у відкритій групі.
create function private.is_my_student(sid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_teacher() and (
    exists (
      select 1 from public.students s where s.id = sid and s.teacher_id = auth.uid()
    )
    or exists (
      select 1
      from public.group_members m
      join public.groups g on g.id = m.group_id
      where m.student_id = sid and m.left_at is null
        and g.teacher_id = auth.uid() and g.closed_at is null
    )
  )
$$;

-- Чи я, учень, зараз у цій групі.
create function private.am_in_group(gid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_student() and exists (
    select 1 from public.group_members m
    where m.group_id = gid and m.student_id = auth.uid() and m.left_at is null
  )
$$;

-- Чи був я, учень, у групі на момент заняття.
create function private.was_in_group_at(gid uuid, at timestamptz) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_student() and exists (
    select 1 from public.group_members m
    where m.group_id = gid and m.student_id = auth.uid()
      and at >= m.joined_at and (m.left_at is null or at < m.left_at)
  )
$$;

-- Чи задано це завдання мені, учню.
create function private.is_assigned_to_me(aid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_student() and exists (
    select 1 from public.submissions s
    where s.assignment_id = aid and s.student_id = auth.uid()
  )
$$;

-- Чи задано це завдання комусь із моїх учнів (зокрема попереднім викладачем).
create function private.is_assigned_to_my_student(aid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_teacher() and exists (
    select 1 from public.submissions s
    where s.assignment_id = aid and private.is_my_student(s.student_id)
  )
$$;

create function private.is_my_assignment(aid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_teacher() and exists (
    select 1 from public.assignments a where a.id = aid and a.teacher_id = auth.uid()
  )
$$;

-- Завдання можна змінити, доки його ніхто не здав і всі учні досі мої.
create function private.can_edit_assignment(aid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_my_assignment(aid) and not exists (
    select 1 from public.submissions s
    where s.assignment_id = aid
      and (s.status <> 'assigned' or not private.is_my_student(s.student_id))
  )
$$;

create function private.can_read_submission(sub_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.submissions s
    where s.id = sub_id and (
      private.is_admin()
      or (private.is_student() and s.student_id = auth.uid())
      or private.is_my_student(s.student_id)
    )
  )
$$;

-- Файли своєї роботи учень змінює лише до надсилання.
create function private.can_edit_my_submission(sub_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_student() and exists (
    select 1 from public.submissions s
    where s.id = sub_id and s.student_id = auth.uid()
      and s.status in ('assigned', 'returned')
  )
$$;

revoke all on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;

-- ───────────── Люди ─────────────
-- Профілі створює і роль задає лише сервер: стовпця role у grant немає навмисно.

grant select on public.profiles to authenticated;
grant update (first_name, last_name, is_active) on public.profiles to authenticated;

create policy "Профіль: читати" on public.profiles for select to authenticated using (
  (select private.is_admin())
  or (id = (select auth.uid()) and (select private.my_role()) is not null)
  or private.is_my_student(id)
);
create policy "Профіль: змінює адміністратор" on public.profiles for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

grant select on public.students to authenticated;
grant update (grade, contact, format, teacher_id, status) on public.students to authenticated;

create policy "Учень: читати" on public.students for select to authenticated using (
  (select private.is_admin())
  or (id = (select auth.uid()) and (select private.is_student()))
  or private.is_my_student(id)
);
create policy "Учень: змінює адміністратор" on public.students for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

grant select, delete on public.private_notes to authenticated;
grant insert (student_id, body), update (body) on public.private_notes to authenticated;

create policy "Нотатка: читати" on public.private_notes for select to authenticated using (
  (select private.is_admin())
  or (author_id = (select auth.uid()) and private.is_my_student(student_id))
);
create policy "Нотатка: додати" on public.private_notes for insert to authenticated with check (
  author_id = (select auth.uid())
  and ((select private.is_admin()) or private.is_my_student(student_id))
);
create policy "Нотатка: змінити свою" on public.private_notes for update to authenticated
  using (
    author_id = (select auth.uid())
    and ((select private.is_admin()) or private.is_my_student(student_id))
  )
  with check (
    author_id = (select auth.uid())
    and ((select private.is_admin()) or private.is_my_student(student_id))
  );
create policy "Нотатка: видалити свою" on public.private_notes for delete to authenticated using (
  author_id = (select auth.uid())
  and ((select private.is_admin()) or private.is_my_student(student_id))
);

-- ───────────── Групи ─────────────

grant select on public.groups to authenticated;
grant insert (name, teacher_id, lesson_url, color),
  update (name, teacher_id, lesson_url, color, closed_at) on public.groups to authenticated;

create policy "Група: читати" on public.groups for select to authenticated using (
  (select private.is_admin())
  or (teacher_id = (select auth.uid()) and (select private.is_teacher()))
  or private.am_in_group(id)
);
create policy "Група: створює адміністратор" on public.groups for insert to authenticated
  with check ((select private.is_admin()));
create policy "Група: змінює адміністратор" on public.groups for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

grant select on public.group_members to authenticated;
grant insert (group_id, student_id), update (left_at) on public.group_members to authenticated;

-- Учень бачить лише власну участь, а не інших учасників.
create policy "Склад групи: читати" on public.group_members for select to authenticated using (
  (select private.is_admin())
  or (student_id = (select auth.uid()) and (select private.is_student()))
  or (left_at is null and private.is_my_open_group(group_id))
);
create policy "Склад групи: додає адміністратор" on public.group_members for insert to authenticated
  with check ((select private.is_admin()));
create policy "Склад групи: змінює адміністратор" on public.group_members for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- ───────────── Заявки ─────────────
-- Статус і коментар адміністратора відвідувач задати не може: їх немає в grant.

grant insert (name, grade, goal, format, contact, comment, consent)
  on public.leads to anon, authenticated;
grant select, update (status, admin_comment) on public.leads to authenticated;

create policy "Заявка: додає будь-хто" on public.leads for insert to anon, authenticated
  with check (true);
create policy "Заявка: читає адміністратор" on public.leads for select to authenticated
  using ((select private.is_admin()));
create policy "Заявка: змінює адміністратор" on public.leads for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- ───────────── Заняття ─────────────
-- Видалення немає ні для кого: скасоване заняття лишається в історії.

grant select on public.lessons to authenticated;
grant
  insert (type, teacher_id, student_id, group_id, starts_at, duration_min, status, topic, lesson_url, color, series_id),
  update (type, teacher_id, student_id, group_id, starts_at, duration_min, status, topic, lesson_url, color, series_id)
  on public.lessons to authenticated;

create policy "Заняття: читати" on public.lessons for select to authenticated using (
  (select private.is_admin())
  or (student_id = (select auth.uid()) and (select private.is_student()))
  or private.was_in_group_at(group_id, starts_at)
  or private.is_my_student(student_id)
  or private.is_my_group(group_id)
);
create policy "Заняття: додати" on public.lessons for insert to authenticated with check (
  (select private.is_admin())
  or (
    teacher_id = (select auth.uid())
    and (private.is_my_student(student_id) or private.is_my_open_group(group_id))
  )
);
create policy "Заняття: змінити" on public.lessons for update to authenticated
  using (
    (select private.is_admin())
    or private.is_my_student(student_id)
    or private.is_my_open_group(group_id)
  )
  with check (
    (select private.is_admin())
    or (
      teacher_id = (select auth.uid())
      and (private.is_my_student(student_id) or private.is_my_open_group(group_id))
    )
  );

-- ───────────── Завдання ─────────────
-- Адміністратор завдання та роботи лише читає.

grant select, delete on public.assignments to authenticated;
grant insert (teacher_id, group_id, title, description, link_url, due_at),
  update (title, description, link_url, due_at) on public.assignments to authenticated;

create policy "Завдання: читати" on public.assignments for select to authenticated using (
  (select private.is_admin())
  or (teacher_id = (select auth.uid()) and (select private.is_teacher()))
  or private.is_assigned_to_me(id)
  or private.is_assigned_to_my_student(id)
);
create policy "Завдання: створює викладач" on public.assignments for insert to authenticated
  with check (
    teacher_id = (select auth.uid())
    and (select private.is_teacher())
    and (group_id is null or private.is_my_open_group(group_id))
  );
create policy "Завдання: змінює автор" on public.assignments for update to authenticated
  using (private.can_edit_assignment(id)) with check (private.can_edit_assignment(id));
create policy "Завдання: видаляє автор" on public.assignments for delete to authenticated
  using (private.can_edit_assignment(id));

grant select on public.submissions to authenticated;
grant insert (assignment_id, student_id),
  update (status, grade, teacher_comment) on public.submissions to authenticated;

create policy "Робота: читати" on public.submissions for select to authenticated using (
  (select private.is_admin())
  or (student_id = (select auth.uid()) and (select private.is_student()))
  or private.is_my_student(student_id)
);
create policy "Робота: задає викладач" on public.submissions for insert to authenticated
  with check (private.is_my_student(student_id) and private.is_my_assignment(assignment_id));
-- Правила зміни для учня немає: він надсилає роботу через submit_work.
create policy "Робота: оцінює викладач" on public.submissions for update to authenticated
  using (status <> 'assigned' and private.is_my_student(student_id))
  with check (status in ('returned', 'reviewed') and private.is_my_student(student_id));

grant select, delete on public.submission_files to authenticated;
grant insert (submission_id, path, position) on public.submission_files to authenticated;

create policy "Файл роботи: читати" on public.submission_files for select to authenticated
  using (private.can_read_submission(submission_id));
create policy "Файл роботи: додає учень" on public.submission_files for insert to authenticated
  with check (private.can_edit_my_submission(submission_id));
create policy "Файл роботи: видаляє учень" on public.submission_files for delete to authenticated
  using (private.can_edit_my_submission(submission_id));

-- Єдиний спосіб для учня змінити свою роботу. Оцінку він не зачіпає.
create function public.submit_work(submission_id uuid, comment text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.can_edit_my_submission(submit_work.submission_id) then
    raise exception 'Цю роботу не можна надіслати' using errcode = 'insufficient_privilege';
  end if;
  if not exists (
    select 1 from public.submission_files f where f.submission_id = submit_work.submission_id
  ) then
    raise exception 'Додайте хоча б один файл' using errcode = 'check_violation';
  end if;

  update public.submissions s
  set status = 'submitted', submitted_at = now(), student_comment = submit_work.comment
  where s.id = submit_work.submission_id;
end $$;

revoke all on function public.submit_work(uuid, text) from public, anon;
grant execute on function public.submit_work(uuid, text) to authenticated;
