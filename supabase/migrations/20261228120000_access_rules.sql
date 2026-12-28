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

create function private.is_my_active_group(gid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_teacher() and exists (
    select 1 from public.groups g
    where g.id = gid and g.teacher_id = auth.uid() and g.is_active
  )
$$;

-- «Чи це мій учень» — зараз: індивідуально або в активній групі.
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
        and g.teacher_id = auth.uid() and g.is_active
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

-- Чи був я, учень, у групі на момент уроку.
create function private.was_in_group_at(gid uuid, at timestamptz) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_student() and exists (
    select 1 from public.group_members m
    where m.group_id = gid and m.student_id = auth.uid()
      and at >= m.joined_at and (m.left_at is null or at < m.left_at)
  )
$$;

-- Чи веду цей урок я, викладач, і учень або група досі мої.
create function private.is_my_lesson(lid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_teacher() and exists (
    select 1 from public.lessons l
    where l.id = lid and l.teacher_id = auth.uid()
      and (private.is_my_student(l.student_id) or private.is_my_group(l.group_id))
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

create function private.is_my_assignment(aid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_teacher() and exists (
    select 1 from public.assignments a where a.id = aid and a.teacher_id = auth.uid()
  )
$$;

-- Викладач бачить свої завдання та ті, що задав його учню попередній викладач.
create function private.can_read_assignment(aid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_admin()
    or private.is_my_assignment(aid)
    or private.is_assigned_to_me(aid)
    or (private.is_teacher() and exists (
      select 1 from public.submissions s
      where s.assignment_id = aid and private.is_my_student(s.student_id)
    ))
$$;

-- Чи хтось уже здавав це завдання.
create function private.has_attempts(aid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.submissions s
    where s.assignment_id = aid and (
      s.status <> 'assigned'
      or exists (select 1 from public.submission_attempts t where t.submission_id = s.id)
    )
  )
$$;

-- Завдання можна змінити, доки його ніхто не здав і всі учні досі мої.
create function private.can_edit_assignment(aid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_my_assignment(aid)
    and not private.has_attempts(aid)
    and not exists (
      select 1 from public.submissions s
      where s.assignment_id = aid and not private.is_my_student(s.student_id)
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

create function private.can_read_attempt(att_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.submission_attempts t
    where t.id = att_id and private.can_read_submission(t.submission_id)
  )
$$;

revoke all on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;

-- ───────────── Адміністратор: повний доступ ─────────────
-- Єдиний, хто змінює role, is_active і teacher_id учня та групи.
-- Видалення обмежує grant: де його немає, історію зберігають через статуси.

create policy "Адміністратор" on public.profiles for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "Адміністратор" on public.students for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "Адміністратор" on public.student_notes for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "Адміністратор" on public.groups for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "Адміністратор" on public.group_members for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "Адміністратор" on public.leads for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "Адміністратор" on public.lessons for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "Адміністратор" on public.lesson_notes for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "Адміністратор" on public.assignments for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "Адміністратор" on public.assignment_files for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "Адміністратор" on public.submissions for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "Адміністратор" on public.submission_attempts for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "Адміністратор" on public.submission_files for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- ───────────── Люди ─────────────

grant select, insert, update on public.profiles, public.students to authenticated;

create policy "Читає себе" on public.profiles for select to authenticated
  using (id = (select auth.uid()) and (select private.my_role()) is not null);
create policy "Викладач читає своїх учнів" on public.profiles for select to authenticated
  using (private.is_my_student(id));

create policy "Учень читає себе" on public.students for select to authenticated
  using (id = (select auth.uid()) and (select private.is_student()));
create policy "Викладач читає своїх учнів" on public.students for select to authenticated
  using (private.is_my_student(id));

-- Викладач веде лише власні нотатки. Чи бачить новий викладач старі, школа ще
-- не вирішила, тому поки не бачить.
grant select, insert, update, delete on public.student_notes to authenticated;
create policy "Викладач веде свої нотатки" on public.student_notes for all to authenticated
  using (author_id = (select auth.uid()) and private.is_my_student(student_id))
  with check (author_id = (select auth.uid()) and private.is_my_student(student_id));

-- ───────────── Групи ─────────────

grant select, insert, update on public.groups, public.group_members to authenticated;

create policy "Викладач читає свої групи" on public.groups for select to authenticated
  using (teacher_id = (select auth.uid()) and (select private.is_teacher()));
create policy "Учень читає свою групу" on public.groups for select to authenticated
  using (private.am_in_group(id));

create policy "Викладач читає склад своїх груп" on public.group_members
  for select to authenticated
  using (left_at is null and private.is_my_active_group(group_id));
-- Лише власна участь, а не інші учасники.
create policy "Учень читає свою участь" on public.group_members for select to authenticated
  using (student_id = (select auth.uid()) and (select private.is_student()));

-- ───────────── Заявки ─────────────
-- Лише адміністратор. Заявку із сайту додає серверна функція create-lead.

grant select, insert, update, delete on public.leads to authenticated;

-- ───────────── Уроки ─────────────
-- Видалення немає ні для кого: скасований урок лишається в історії.
-- updated_by і updated_at записує база.

grant select on public.lessons to authenticated;
grant
  insert (type, teacher_id, student_id, group_id, starts_at, ends_at, status, topic, preparation, lesson_url, series_id),
  update (type, teacher_id, student_id, group_id, starts_at, ends_at, status, topic, preparation, lesson_url, series_id)
  on public.lessons to authenticated;

create policy "Учень читає свої уроки" on public.lessons for select to authenticated
  using (
    (student_id = (select auth.uid()) and (select private.is_student()))
    or private.was_in_group_at(group_id, starts_at)
  );
create policy "Викладач читає уроки своїх учнів і груп" on public.lessons
  for select to authenticated
  using (private.is_my_student(student_id) or private.is_my_group(group_id));
create policy "Викладач додає уроки" on public.lessons for insert to authenticated
  with check (
    teacher_id = (select auth.uid())
    and (private.is_my_student(student_id) or private.is_my_active_group(group_id))
  );
-- Уроки попереднього викладача новому передає адміністратор: разом з уроком
-- відкривається і приватна нотатка до нього.
create policy "Викладач змінює свої уроки" on public.lessons for update to authenticated
  using (
    teacher_id = (select auth.uid())
    and (private.is_my_student(student_id) or private.is_my_active_group(group_id))
  )
  with check (
    teacher_id = (select auth.uid())
    and (private.is_my_student(student_id) or private.is_my_active_group(group_id))
  );

grant select, delete on public.lesson_notes to authenticated;
grant insert (lesson_id, body), update (body) on public.lesson_notes to authenticated;
create policy "Викладач веде нотатки до своїх уроків" on public.lesson_notes
  for all to authenticated
  using (private.is_my_lesson(lesson_id)) with check (private.is_my_lesson(lesson_id));

-- ───────────── Завдання ─────────────

grant select, delete on public.assignments to authenticated;
grant insert (teacher_id, group_id, title, description, link_url, due_at),
  update (title, description, link_url, due_at) on public.assignments to authenticated;

-- Стовпці перевірено прямо в правилі, щоб працював insert ... returning.
create policy "Читають автор і ті, кого стосується" on public.assignments
  for select to authenticated
  using (
    (teacher_id = (select auth.uid()) and (select private.is_teacher()))
    or private.can_read_assignment(id)
  );
create policy "Викладач створює" on public.assignments for insert to authenticated
  with check (
    teacher_id = (select auth.uid())
    and (select private.is_teacher())
    and (group_id is null or private.is_my_active_group(group_id))
  );
create policy "Автор змінює, доки не здали" on public.assignments for update to authenticated
  using (private.can_edit_assignment(id)) with check (private.can_edit_assignment(id));
create policy "Автор видаляє, доки не здали" on public.assignments for delete to authenticated
  using (private.can_edit_assignment(id));
-- Діє й на адміністратора: разом із завданням зникли б здані роботи.
create policy "Здане не видаляють" on public.assignments as restrictive
  for delete to authenticated using (not private.has_attempts(id));

grant select, delete on public.assignment_files to authenticated;
grant insert (assignment_id, path, file_name) on public.assignment_files to authenticated;
create policy "Читають разом із завданням" on public.assignment_files
  for select to authenticated using (private.can_read_assignment(assignment_id));
create policy "Автор додає, доки не здали" on public.assignment_files
  for insert to authenticated with check (private.can_edit_assignment(assignment_id));
create policy "Автор видаляє, доки не здали" on public.assignment_files
  for delete to authenticated using (private.can_edit_assignment(assignment_id));

-- ───────────── Роботи учнів ─────────────
-- Учень і викладач напряму не змінюють стан, спроби й оцінки. Це робитимуть
-- функції submit_work (картка 16) і review_work (картка 17).

grant select, insert, update on
  public.submissions, public.submission_attempts, public.submission_files
  to authenticated;

create policy "Учень читає свої роботи" on public.submissions for select to authenticated
  using (student_id = (select auth.uid()) and (select private.is_student()));
create policy "Викладач читає роботи своїх учнів" on public.submissions
  for select to authenticated using (private.is_my_student(student_id));
create policy "Викладач задає своїм учням" on public.submissions
  for insert to authenticated
  with check (
    status = 'assigned'
    and private.is_my_student(student_id)
    and private.is_my_assignment(assignment_id)
  );

create policy "Читають разом із роботою" on public.submission_attempts
  for select to authenticated using (private.can_read_submission(submission_id));
create policy "Читають разом зі спробою" on public.submission_files
  for select to authenticated using (private.can_read_attempt(attempt_id));
