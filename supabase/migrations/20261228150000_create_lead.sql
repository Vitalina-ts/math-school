-- Заявка із сайту. Відвідувач не має доступу до leads: її записує лише
-- Edge Function create-lead через public.create_lead.

-- Скільки заявок надійшло з однієї адреси за годину. Замість IP — відбиток,
-- з якого адресу без серверного ключа не відновити.
create table private.lead_attempts (
  ip_hash text not null,
  created_at timestamptz not null default now()
);
create index on private.lead_attempts (ip_hash, created_at);
alter table private.lead_attempts enable row level security;
revoke all on private.lead_attempts from public, anon, authenticated, service_role;

-- p_id створює форма. Повтор із тим самим id (подвійне натискання або обрив
-- звʼязку після запису) не додає другої заявки.
create function public.create_lead(
  p_id uuid,
  p_ip_hash text,
  p_name text,
  p_grade smallint,
  p_goal text,
  p_format public.study_format,
  p_phone text,
  p_telegram text,
  p_comment text
) returns text
language plpgsql security definer set search_path = '' as $$
begin
  -- Одночасні запити з однієї адреси йдуть по черзі, інакше обійдуть ліміт.
  perform pg_advisory_xact_lock(hashtextextended(p_ip_hash, 0));

  if exists (select 1 from public.leads where id = p_id) then
    return 'created';
  end if;

  delete from private.lead_attempts where created_at < now() - interval '1 hour';
  if (select count(*) from private.lead_attempts where ip_hash = p_ip_hash) >= 5 then
    return 'limited';
  end if;

  insert into public.leads (id, name, grade, goal, format, phone, telegram, comment, consent_at)
    values (p_id, p_name, p_grade, p_goal, p_format, p_phone, p_telegram, p_comment, now())
    on conflict (id) do nothing;
  insert into private.lead_attempts (ip_hash) values (p_ip_hash);
  return 'created';
end $$;

revoke all on function public.create_lead from public, anon, authenticated;
grant execute on function public.create_lead to service_role;
