-- Журнал збоїв сайту. Пише лише Edge Function log-error, читає адміністратор.
-- Імен, пошти, телефонів та ідентифікаторів людей тут немає: їх прибирає
-- supabase/functions/log-error/record.ts.

-- Та сама помилка за один день — один рядок із лічильником.
create table public.error_log (
  id uuid primary key default gen_random_uuid(),
  day date not null default (now() at time zone 'Europe/Kyiv')::date,
  kind text not null check (kind in ('page', 'request')),
  page text not null check (length(page) between 1 and 200),
  -- Порожня, якщо людина не ввійшла.
  role public.user_role,
  version text not null check (length(version) between 1 and 20),
  message text not null check (length(message) between 1 and 400),
  count integer not null default 1 check (count > 0),
  first_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  constraint one_row_per_error_a_day
    unique nulls not distinct (day, kind, page, role, version, message)
);
create index on public.error_log (last_at desc);

alter table public.error_log enable row level security;
revoke all on public.error_log from public, anon, authenticated, service_role;
grant select on public.error_log to authenticated;
create policy "Адміністратор читає" on public.error_log for select to authenticated
  using ((select private.is_admin()));

-- Скільки записів надійшло з однієї адреси за годину. Замість IP — відбиток.
create table private.error_quota (
  ip_hash text primary key,
  started_at timestamptz not null default now(),
  used integer not null default 1
);
alter table private.error_quota enable row level security;
revoke all on private.error_quota from public, anon, authenticated, service_role;

create function private.delete_old_errors() returns void
language sql security definer set search_path = '' as $$
  delete from public.error_log where last_at < now() - interval '30 days';
  delete from private.error_quota where started_at < now() - interval '1 hour';
$$;
revoke all on function private.delete_old_errors() from public, anon, authenticated;

create function public.log_error(
  p_ip_hash text,
  p_user_id uuid,
  p_kind text,
  p_page text,
  p_version text,
  p_message text
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  person_role public.user_role;
  attempts integer;
begin
  -- Записи йдуть по черзі, інакше одночасні запити обійдуть обмеження.
  perform pg_advisory_xact_lock(hashtextextended('error_log', 25));
  perform private.delete_old_errors();

  insert into private.error_quota as quota (ip_hash) values (p_ip_hash)
    on conflict (ip_hash) do update set used = quota.used + 1
    returning used into attempts;
  if attempts > 60 then return 'limited'; end if;

  -- Роль — з бази, а не від браузера. Чия це помилка, не записуємо.
  select role into person_role from public.profiles where id = p_user_id;

  update public.error_log set count = count + 1, last_at = now()
    where day = (now() at time zone 'Europe/Kyiv')::date
      and kind = p_kind and page = p_page and version = p_version
      and message = p_message and role is not distinct from person_role;
  if found then return 'logged'; end if;

  if (
    select count(*) from public.error_log
    where day = (now() at time zone 'Europe/Kyiv')::date
  ) >= 200 then return 'full'; end if;

  insert into public.error_log (kind, page, role, version, message)
    values (p_kind, p_page, person_role, p_version, p_message);
  return 'logged';
end $$;
revoke all on function public.log_error(text, uuid, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.log_error(text, uuid, text, text, text, text)
  to service_role;

-- Старе видаляється щоночі, навіть якщо нових помилок немає. У базі для тестів
-- pg_cron немає, там працює лише видалення під час запису.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule(
      'delete-old-errors', '17 1 * * *', 'select private.delete_old_errors()'
    );
  end if;
end $$;
