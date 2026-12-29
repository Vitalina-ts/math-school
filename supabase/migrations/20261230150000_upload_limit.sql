-- Учень може мати не більше 30 завантажених, але ще не зданих файлів. Без межі
-- один акаунт міг заповнити все сховище. Здача бере до 10 файлів, тож 30
-- вистачає й на невдалі спроби. Здані файли в цю межу не входять.
-- Файли, які завантажують в ту саму мить, можуть трохи перевищити межу:
-- сховище записує рядок уже після перевірки.

-- Скільки файлів учня лежить у сховищі без здачі.
create function private.unsent_uploads() returns bigint
language sql stable security definer set search_path = '' as $$
  select count(*) from storage.objects o
  where o.bucket_id = 'homework'
    and o.owner_id = auth.uid()::text
    and not exists (select 1 from public.submission_files f where f.path = o.name)
$$;
revoke all on function private.unsent_uploads() from public, anon, authenticated;

create or replace function private.can_upload_homework(p_name text) returns boolean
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
    ) and private.unsent_uploads() < 30
  )
$$;
