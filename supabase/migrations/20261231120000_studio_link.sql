-- Посилання на гру: учень відкриває її без входу. Код випадковий, вгадати його
-- не можна. Вимкнене посилання не оживає: наступне матиме інший код.

alter table public.studio_games add column link_code uuid unique;

-- Повторний виклик повертає те саме посилання.
create function public.open_studio_link(p_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  code uuid;
begin
  if not private.is_teacher() then raise exception 'Недостатньо прав.' using errcode = '42501'; end if;
  update public.studio_games set link_code = coalesce(link_code, gen_random_uuid())
    where id = p_id and owner_id = auth.uid() and archived_at is null
    returning link_code into code;
  if not found then raise exception 'Цієї гри вже немає.' using errcode = '42501'; end if;
  return code;
end
$$;

create function public.close_studio_link(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_teacher() then raise exception 'Недостатньо прав.' using errcode = '42501'; end if;
  update public.studio_games set link_code = null
    where id = p_id and owner_id = auth.uid() and archived_at is null;
  if not found then raise exception 'Цієї гри вже немає.' using errcode = '42501'; end if;
end
$$;

-- Єдине, що отримує гість: сама гра з останньою версією завдань. Ні викладача,
-- ні номерів у базі. Немає гри, прибрано, вимкнено — однаково null.
create function public.shared_studio_game(p_code uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'title', g.title,
    'settings', jsonb_build_object(
      'speed', g.speed, 'lives', g.lives, 'hints', g.hints, 'explanations', g.explanations),
    'questions', (
      select v.questions from public.studio_set_versions v
      where v.set_id = g.set_id order by v.number desc limit 1))
  from public.studio_games g
  join public.profiles p on p.id = g.owner_id and p.role = 'teacher' and p.is_active
  where g.link_code = p_code and g.archived_at is null
$$;

revoke all on function public.open_studio_link(uuid), public.close_studio_link(uuid),
  public.shared_studio_game(uuid) from public, anon;
grant execute on function public.open_studio_link(uuid), public.close_studio_link(uuid)
  to authenticated;
grant execute on function public.shared_studio_game(uuid) to anon, authenticated;
