-- Викладач оцінює останню спробу або повертає її на доопрацювання.
-- p_attempt_id — спроба, яку він бачив на екрані: до новішої оцінка не потрапить.
create function public.review_work(
  p_submission_id uuid, p_attempt_id uuid, p_result public.attempt_result,
  p_score integer, p_comment text
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  work public.submissions;
  last public.submission_attempts;
  note text := nullif(trim(p_comment), '');
begin
  if not exists (
    select 1 from public.submissions s
    where s.id = p_submission_id and private.is_my_student(s.student_id)
  ) then raise exception 'Ця робота недоступна.' using errcode = '42501'; end if;

  if p_result is null then
    raise exception 'Оцініть роботу або поверніть її.' using errcode = '22023';
  end if;
  if p_result = 'reviewed' and (p_score is null or p_score not between 0 and 100) then
    raise exception 'Оцінка має бути від 0 до 100.' using errcode = '22023';
  end if;
  if p_result = 'returned' and p_score is not null then
    raise exception 'Повернена робота не має оцінки.' using errcode = '22023';
  end if;
  if p_result = 'returned' and note is null then
    raise exception 'Напишіть, що треба виправити.' using errcode = '22023';
  end if;

  -- Той самий рядок блокує submit_work: здача й перевірка йдуть по черзі.
  select * into work from public.submissions where id = p_submission_id for update;
  select * into last from public.submission_attempts
    where submission_id = p_submission_id order by number desc limit 1;

  if last.id is distinct from p_attempt_id then
    raise exception 'Учень надіслав нову спробу. Перегляньте її.' using errcode = '22023';
  end if;
  -- Повтор після загубленої відповіді: усе вже збережено.
  if last.result = p_result and last.score is not distinct from p_score
     and last.teacher_comment is not distinct from note then return; end if;
  if work.status <> 'submitted' or last.result is not null then
    raise exception 'Цю роботу вже перевірено.' using errcode = '22023';
  end if;

  update public.submission_attempts
    set result = p_result, score = p_score, teacher_comment = note, reviewed_at = now()
    where id = last.id;
  update public.submissions
    set status = p_result::text::public.submission_status where id = p_submission_id;
end;
$$;

revoke all on function public.review_work(uuid, uuid, public.attempt_result, integer, text)
  from public, anon;
grant execute on function
  public.review_work(uuid, uuid, public.attempt_result, integer, text) to authenticated;
