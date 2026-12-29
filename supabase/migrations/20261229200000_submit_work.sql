-- Учень здає роботу. Файли вже мають бути у сховищі: тут зʼявляються спроба,
-- записи про файли й новий стан роботи, усе разом або нічого.
-- p_attempt_id вигадує сторінка: повтор того самого запиту не створить другої спроби.
create function public.submit_work(
  p_submission_id uuid, p_attempt_id uuid, p_comment text, p_files jsonb
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  task_id uuid;
  current_status public.submission_status;
begin
  select s.assignment_id into task_id from public.submissions s
    where s.id = p_submission_id and s.student_id = auth.uid() and private.is_student();
  if not found then raise exception 'Ця робота недоступна.' using errcode = '42501'; end if;

  -- Спершу завдання, потім робота: у тому самому порядку, що й у викладача,
  -- який саме зараз може змінювати або видаляти це завдання.
  perform 1 from public.assignments where id = task_id for share;
  select s.status into current_status from public.submissions s
    where s.id = p_submission_id for update;
  if not found then raise exception 'Ця робота недоступна.' using errcode = '42501'; end if;

  if exists (
    select 1 from public.submission_attempts
    where id = p_attempt_id and submission_id = p_submission_id
  ) then return p_attempt_id; end if;

  if current_status not in ('assigned', 'returned') then
    raise exception 'Цю роботу вже надіслано.' using errcode = '22023';
  end if;
  if jsonb_typeof(p_files) is distinct from 'array'
     or jsonb_array_length(p_files) not between 1 and 10 then
    raise exception 'Додайте від 1 до 10 файлів.' using errcode = '22023';
  end if;
  -- P0002 — окремий код: сторінка завантажить файли заново.
  if exists (
    select 1 from jsonb_to_recordset(p_files) f(path text, file_name text)
    where private.homework_path_id(f.path, 'submissions') is distinct from p_submission_id
      or exists (select 1 from public.submission_files where path = f.path)
      or not exists (
        select 1 from storage.objects o
        where o.bucket_id = 'homework' and o.name = f.path and o.owner_id = auth.uid()::text
      )
  ) then raise exception 'Файл не завантажено.' using errcode = 'P0002'; end if;

  insert into public.submission_attempts (id, submission_id, number, student_comment)
    select p_attempt_id, p_submission_id, coalesce(max(a.number), 0) + 1,
      nullif(trim(p_comment), '')
    from public.submission_attempts a where a.submission_id = p_submission_id;
  insert into public.submission_files (attempt_id, path, file_name, position)
    select p_attempt_id, f.value ->> 'path', f.value ->> 'file_name', f.ordinality
    from jsonb_array_elements(p_files) with ordinality f;
  update public.submissions set status = 'submitted' where id = p_submission_id;
  return p_attempt_id;
end;
$$;

revoke all on function public.submit_work(uuid, uuid, text, jsonb) from public, anon;
grant execute on function public.submit_work(uuid, uuid, text, jsonb) to authenticated;

-- Прибирання після перерваного збереження тепер потрібне й учневі.
-- Чужих і прикріплених файлів own_unattached_homework не пропускає.
create or replace function public.abandoned_homework_uploads() returns setof text
language sql stable security definer set search_path = '' as $$
  select o.name from storage.objects o
  where o.bucket_id = 'homework' and o.owner_id = auth.uid()::text
    and o.created_at < now() - interval '1 hour'
    and private.own_unattached_homework(o.name, o.owner_id)
  order by o.created_at limit 100
$$;
