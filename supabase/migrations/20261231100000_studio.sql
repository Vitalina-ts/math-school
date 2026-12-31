-- Math Studio: ігри викладача. Завдання лежать окремо від гри, щоб потім
-- підійшли до інших шаблонів. Гостя й учня тут ще немає: їм закрито все.

create type public.studio_template as enum ('balloons');
create type public.studio_speed as enum ('calm', 'normal', 'fast');

-- 25. Набір завдань. Самі завдання — у версіях.
create table public.studio_sets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  unique (id, owner_id)
);

-- 26. Версії завдань. Їх не змінюють: розпочата гра й майбутні результати
-- мають лишитися на тих завданнях, які бачив учень.
create table public.studio_set_versions (
  id uuid primary key default gen_random_uuid(),
  set_id uuid not null references public.studio_sets (id),
  number integer not null check (number >= 1),
  -- [{id, text, correct, wrong: [], hint, explanation}], перевіряє check_studio_questions.
  questions jsonb not null,
  created_at timestamptz not null default now(),
  unique (set_id, number)
);

-- 27. Гра: шаблон, правила й набір завдань того самого викладача.
create table public.studio_games (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id),
  set_id uuid not null,
  template public.studio_template not null default 'balloons',
  title text not null check (trim(title) <> '' and length(title) <= 100),
  speed public.studio_speed not null,
  lives smallint not null check (lives between 1 and 9),
  hints boolean not null,
  explanations boolean not null,
  updated_at timestamptz not null default now(),
  -- Прибрано зі списку. Рядок лишається для майбутніх результатів.
  archived_at timestamptz,
  foreign key (set_id, owner_id) references public.studio_sets (id, owner_id)
);
create index on public.studio_games (owner_id);
create index on public.studio_games (set_id);

alter table public.studio_sets enable row level security;
alter table public.studio_set_versions enable row level security;
alter table public.studio_games enable row level security;
-- Записують лише функції нижче.
grant select on public.studio_sets, public.studio_set_versions, public.studio_games to authenticated;
grant all on public.studio_sets, public.studio_set_versions, public.studio_games to service_role;

create policy "Читає власник або адміністратор" on public.studio_sets
  for select to authenticated using (
    (select private.is_admin())
    or ((select private.is_teacher()) and owner_id = (select auth.uid()))
  );
create policy "Читають разом із набором" on public.studio_set_versions
  for select to authenticated using (
    exists (select 1 from public.studio_sets s where s.id = set_id)
  );
create policy "Читає власник або адміністратор" on public.studio_games
  for select to authenticated using (
    (select private.is_admin())
    or ((select private.is_teacher()) and owner_id = (select auth.uid()))
  );

-- ───────────── Перевірка завдань ─────────────

create function private.is_studio_text(p_value jsonb, p_max integer) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(
    jsonb_typeof(p_value) = 'string'
      and length(p_value #>> '{}') <= p_max and trim(p_value #>> '{}') <> '',
    false)
$$;

-- Відмовляє з номером завдання, якщо щось не так.
create function private.check_studio_questions(p_questions jsonb) returns void
language plpgsql immutable set search_path = '' as $$
declare
  q jsonb;
  n integer := 0;
  answers text[];
begin
  if jsonb_typeof(p_questions) is distinct from 'array'
    or jsonb_array_length(p_questions) not between 1 and 50 then
    raise exception 'У грі має бути від 1 до 50 завдань.' using errcode = '22023';
  end if;
  for q in select value from jsonb_array_elements(p_questions) loop
    n := n + 1;
    if jsonb_typeof(q) <> 'object'
      or q - array['id', 'text', 'correct', 'wrong', 'hint', 'explanation'] <> '{}'::jsonb
      or not private.is_studio_text(q -> 'id', 36)
      or not private.is_studio_text(q -> 'text', 200)
      or not private.is_studio_text(q -> 'correct', 60)
      or (q ? 'hint' and not private.is_studio_text(q -> 'hint', 500))
      or (q ? 'explanation' and not private.is_studio_text(q -> 'explanation', 500))
      or jsonb_typeof(q -> 'wrong') is distinct from 'array' then
      raise exception 'Завдання %: заповнено не все або текст задовгий.', n using errcode = '22023';
    end if;
    if jsonb_array_length(q -> 'wrong') not between 1 and 3
      or exists (
        select 1 from jsonb_array_elements(q -> 'wrong') w
        where not private.is_studio_text(w.value, 60)
      ) then
      raise exception 'Завдання %: потрібно від 1 до 3 неправильних варіантів.', n
        using errcode = '22023';
    end if;
    select array_agg(trim(value)) into answers
      from jsonb_array_elements_text((q -> 'wrong') || jsonb_build_array(q -> 'correct'));
    if cardinality(answers) <> (select count(distinct a) from unnest(answers) a) then
      raise exception 'Завдання %: варіанти повторюються.', n using errcode = '22023';
    end if;
  end loop;
  if n <> (select count(distinct value ->> 'id') from jsonb_array_elements(p_questions)) then
    raise exception 'Завдання повторюються.' using errcode = '22023';
  end if;
end
$$;

revoke all on function private.is_studio_text(jsonb, integer),
  private.check_studio_questions(jsonb) from public;

-- ───────────── Збереження ─────────────

-- Номер гри вигадує форма, тож повтор після обриву звʼязку не створить другої.
create function public.save_studio_game(
  p_id uuid, p_title text, p_questions jsonb,
  p_speed public.studio_speed, p_lives smallint, p_hints boolean, p_explanations boolean
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  game public.studio_games;
  latest public.studio_set_versions;
begin
  if not private.is_teacher() then raise exception 'Недостатньо прав.' using errcode = '42501'; end if;
  perform private.check_studio_questions(p_questions);
  perform pg_advisory_xact_lock(hashtextextended(p_id::text, 25));

  select * into game from public.studio_games where id = p_id;
  if not found then
    insert into public.studio_sets (owner_id) values (auth.uid()) returning id into game.set_id;
    insert into public.studio_games
      (id, owner_id, set_id, title, speed, lives, hints, explanations)
      values (p_id, auth.uid(), game.set_id, trim(p_title), p_speed, p_lives, p_hints, p_explanations);
  elsif game.owner_id <> auth.uid() or game.archived_at is not null then
    raise exception 'Цю гру вже не можна змінити.' using errcode = '42501';
  else
    update public.studio_games set title = trim(p_title), speed = p_speed, lives = p_lives,
      hints = p_hints, explanations = p_explanations, updated_at = now()
      where id = p_id;
  end if;

  select * into latest from public.studio_set_versions
    where set_id = game.set_id order by number desc limit 1;
  -- Змінили лише назву чи правила — нова версія завдань не потрібна.
  if latest.questions is distinct from p_questions then
    insert into public.studio_set_versions (set_id, number, questions)
      values (game.set_id, coalesce(latest.number, 0) + 1, p_questions);
  end if;
end
$$;

-- Копія має власні завдання: її зміни не торкаються першої гри.
create function public.copy_studio_game(p_id uuid, p_new_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  game public.studio_games;
begin
  if not private.is_teacher() then raise exception 'Недостатньо прав.' using errcode = '42501'; end if;
  -- Повтор після обриву звʼязку.
  if exists (select 1 from public.studio_games where id = p_new_id and owner_id = auth.uid()) then
    return;
  end if;
  select * into game from public.studio_games
    where id = p_id and owner_id = auth.uid() and archived_at is null;
  if not found then raise exception 'Цієї гри вже немає.' using errcode = '42501'; end if;
  perform public.save_studio_game(
    p_new_id, left(game.title, 92) || ' (копія)',
    (select questions from public.studio_set_versions
      where set_id = game.set_id order by number desc limit 1),
    game.speed, game.lives, game.hints, game.explanations);
end
$$;

create function public.archive_studio_game(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_teacher() then raise exception 'Недостатньо прав.' using errcode = '42501'; end if;
  update public.studio_games set archived_at = coalesce(archived_at, now())
    where id = p_id and owner_id = auth.uid();
  if not found then raise exception 'Цієї гри вже немає.' using errcode = '42501'; end if;
end
$$;

revoke all on function
  public.save_studio_game(uuid, text, jsonb, public.studio_speed, smallint, boolean, boolean),
  public.copy_studio_game(uuid, uuid), public.archive_studio_game(uuid) from public, anon;
grant execute on function
  public.save_studio_game(uuid, text, jsonb, public.studio_speed, smallint, boolean, boolean),
  public.copy_studio_game(uuid, uuid), public.archive_studio_game(uuid) to authenticated;
