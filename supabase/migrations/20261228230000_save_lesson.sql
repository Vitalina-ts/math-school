-- Урок і приватна нотатка до нього: зберігаємо разом або ніяк.
-- Працює з правами того, хто викликає (security invoker): чи це його учень
-- і його урок, перевіряють правила доступу, а накладання — обмеження таблиці.
-- Групові уроки додасть картка 13, уроки від адміністратора — картка 14.
--
-- p_id порожній — новий урок. Результат: saved, missing (уроку немає або він
-- чужий), student (учень чужий), teacher_busy, student_busy, trial (пробний
-- урок в учня вже є).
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
language plpgsql set search_path = '' as $$
declare
  saved_id uuid;
  violated text;
begin
  if p_type = 'group' or not private.is_teacher() then
    return 'missing';
  end if;

  if p_id is null then
    insert into public.lessons
      (type, teacher_id, student_id, starts_at, ends_at, status, lesson_url, topic, preparation)
    values
      (p_type, auth.uid(), p_student_id, p_starts_at, p_ends_at, p_status,
       p_lesson_url, p_topic, p_preparation)
    returning id into saved_id;
  else
    update public.lessons set
      type = p_type, student_id = p_student_id,
      starts_at = p_starts_at, ends_at = p_ends_at, status = p_status,
      lesson_url = p_lesson_url, topic = p_topic, preparation = p_preparation
      where id = p_id and type <> 'group'
      returning id into saved_id;
    if saved_id is null then
      return 'missing';
    end if;
  end if;

  if trim(coalesce(p_note, '')) = '' then
    delete from public.lesson_notes where lesson_id = saved_id;
  else
    insert into public.lesson_notes (lesson_id, body) values (saved_id, p_note)
      on conflict (lesson_id) do update set body = excluded.body;
  end if;
  return 'saved';
exception
  when exclusion_violation or unique_violation then
    get stacked diagnostics violated = constraint_name;
    return case violated
      when 'teacher_is_free' then 'teacher_busy'
      when 'student_is_free' then 'student_busy'
      when 'one_trial_per_student' then 'trial'
    end;
  when insufficient_privilege then
    return 'student';
end $$;

revoke all on function public.save_lesson from public, anon;
grant execute on function public.save_lesson to authenticated;
