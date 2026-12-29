-- Облік оплат, частина А: ціни, пакети й платежі. Сайт грошей не приймає.
-- Усе це бачить лише адміністратор. Суми — цілі копійки.
-- Залишок учня = платежі − повернення − нарахування: менше нуля — борг,
-- більше — аванс. Уроки почне нараховувати частина Б.

create type public.charge_kind as enum ('lesson', 'package', 'package_return');
create type public.payment_kind as enum ('lessons', 'package', 'refund');

-- 21. Власна ціна уроку. Немає рядка — діє звичайна ціна за форматом.
-- Нова ціна не змінює того, що вже нараховано: там сума записана окремо.
create table public.student_prices (
  student_id uuid primary key references public.students (id) on delete cascade,
  lesson_price integer not null check (lesson_price between 100 and 10000000),
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);

-- 22. Нарахування: що учень має сплатити. Повернені заняття пакета — рядок
-- із мінусом, який посилається на свій пакет.
create table public.charges (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id),
  kind public.charge_kind not null,
  amount integer not null check (abs(amount) <= 10000000),
  -- Скільки занять пакета додано або, з мінусом, повернено.
  lessons smallint not null default 0,
  package_id uuid references public.charges (id),
  charged_on date not null,
  created_at timestamptz not null default now(),
  cancelled_at timestamptz,
  constraint charge_shape check (case kind
    when 'lesson' then amount >= 0 and lessons = 0 and package_id is null
    when 'package' then amount > 0 and lessons > 0 and package_id is null
    when 'package_return' then amount <= 0 and lessons < 0 and package_id is not null
  end)
);
create index on public.charges (student_id);
create index on public.charges (package_id);

-- 23. Платежі. Помилковий скасовують із причиною, а не видаляють.
create table public.payments (
  -- Номер вигадує форма: повтор після обриву звʼязку не створить другого.
  id uuid primary key,
  student_id uuid not null references public.students (id),
  kind public.payment_kind not null,
  -- Завжди більше нуля, повернення віднімає kind.
  amount integer not null check (amount between 1 and 10000000),
  paid_on date not null check (paid_on >= date '2020-01-01'),
  note text check (trim(note) <> '' and length(note) <= 500),
  -- Пакет, який відкрив цей платіж, або заняття, які повернуто разом із грошима.
  charge_id uuid unique references public.charges (id),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  cancelled_at timestamptz,
  cancelled_by uuid references public.profiles (id) on delete set null,
  cancel_reason text check (trim(cancel_reason) <> '' and length(cancel_reason) <= 500),
  constraint cancel_has_reason check ((cancelled_at is null) = (cancel_reason is null)),
  constraint package_payment_has_charge check (kind <> 'package' or charge_id is not null),
  constraint lessons_payment_has_no_charge check (kind <> 'lessons' or charge_id is null)
);
create index on public.payments (student_id);
create index on public.payments (paid_on desc, created_at desc);
create index on public.payments (created_by);
create index on public.payments (cancelled_by);
create index on public.student_prices (updated_by);

alter table public.student_prices enable row level security;
alter table public.charges enable row level security;
alter table public.payments enable row level security;
grant select on public.student_prices, public.charges, public.payments to authenticated;
grant all on public.student_prices, public.charges, public.payments to service_role;
create policy "Лише адміністратор" on public.student_prices
  for select to authenticated using ((select private.is_admin()));
create policy "Лише адміністратор" on public.charges
  for select to authenticated using ((select private.is_admin()));
create policy "Лише адміністратор" on public.payments
  for select to authenticated using ((select private.is_admin()));

-- ───────────── Розрахунок ─────────────

create function private.lesson_price(p_student_id uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select coalesce(
    p.lesson_price, case s.format when 'group' then 20000 else 35000 end
  )
  from public.students s left join public.student_prices p on p.student_id = s.id
  where s.id = p_student_id
$$;

-- Гроші учня: сплачено без повернень мінус нараховано.
create function private.balance(p_student_id uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select
    coalesce((
      select sum(case p.kind when 'refund' then -p.amount else p.amount end)
      from public.payments p
      where p.student_id = p_student_id and p.cancelled_at is null
    ), 0) - coalesce((
      select sum(c.amount) from public.charges c
      where c.student_id = p_student_id and c.cancelled_at is null
    ), 0)
$$;

-- Чинні пакети, у яких лишилися заняття.
create function private.open_packages(p_student_id uuid)
returns table (id uuid, amount integer, lessons smallint, lessons_left bigint, charged_on date)
language sql stable security definer set search_path = '' as $$
  select c.id, c.amount, c.lessons, l.lessons_left, c.charged_on
  from public.charges c
    cross join lateral (
      select c.lessons + coalesce(sum(r.lessons), 0) as lessons_left
      from public.charges r where r.package_id = c.id and r.cancelled_at is null
    ) l
  where c.student_id = p_student_id and c.kind = 'package'
    and c.cancelled_at is null and l.lessons_left > 0
  order by c.charged_on desc, c.created_at desc, c.id
$$;

-- Усе для сторінки оплат. p_month — будь-який день місяця, порожній — поточний.
-- null — не адміністратор.
create function public.payments_overview(p_month date default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  first_day date := date_trunc(
    'month', coalesce(p_month, (now() at time zone 'Europe/Kyiv')::date)
  )::date;
begin
  if not private.is_admin() then
    return null;
  end if;
  return (
    with people as (
      select s.id, p.first_name || ' ' || p.last_name as name,
        p.last_name, p.first_name,
        private.lesson_price(s.id) as lesson_price, private.balance(s.id) as balance
      from public.students s join public.profiles p on p.id = s.id
    ),
    month as (
      select p.* from public.payments p
      where p.paid_on >= first_day and p.paid_on < first_day + interval '1 month'
    )
    select jsonb_build_object(
      'month', first_day,
      'received', (select coalesce(sum(amount), 0) from month
        where kind <> 'refund' and cancelled_at is null),
      'refunded', (select coalesce(sum(amount), 0) from month
        where kind = 'refund' and cancelled_at is null),
      'debts', (select coalesce(-sum(balance), 0) from people where balance < 0),
      'advances', (select coalesce(sum(balance), 0) from people where balance > 0),
      'students', (select coalesce(jsonb_agg(jsonb_build_object(
          'id', id, 'name', name, 'lesson_price', lesson_price, 'balance', balance
        ) order by last_name, first_name, id), '[]') from people),
      'packages', (select coalesce(jsonb_agg(jsonb_build_object(
          'id', k.id, 'student_id', p.id, 'name', p.name, 'amount', k.amount,
          'lessons', k.lessons, 'lessons_left', k.lessons_left, 'charged_on', k.charged_on
        ) order by p.last_name, p.first_name, p.id, k.charged_on desc), '[]')
        from people p cross join lateral private.open_packages(p.id) k),
      'payments', (select coalesce(jsonb_agg(jsonb_build_object(
          'id', m.id, 'name', p.name, 'kind', m.kind, 'amount', m.amount,
          'paid_on', m.paid_on, 'note', m.note, 'cancel_reason', m.cancel_reason
        ) order by m.paid_on desc, m.created_at desc, m.id), '[]')
        from month m join people p on p.id = m.student_id)
    )
  );
end $$;

-- ───────────── Дії ─────────────

create function public.get_student_price(p_student_id uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select private.lesson_price(p_student_id) where private.is_admin()
$$;

-- Повертає: saved або missing.
create function public.set_student_price(p_student_id uuid, p_price integer) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin()
    or not exists (select 1 from public.students s where s.id = p_student_id) then
    return 'missing';
  end if;
  insert into public.student_prices (student_id, lesson_price, updated_by)
    values (p_student_id, p_price, auth.uid())
    on conflict (student_id) do update
      set lesson_price = excluded.lesson_price, updated_by = excluded.updated_by,
        updated_at = now();
  return 'saved';
end $$;

-- p_package_price — лише для нового пакета. p_return_lessons — лише для
-- повернення: скільки занять пакета учень віддає; береться найновіший, де їх вистачає.
-- Повертає: saved, missing, date (дата в майбутньому), lessons (у пакеті
-- стільки немає), too_much (повернення більше за аванс), exists (платіж із
-- цим номером уже є, але з іншими даними).
create function public.add_payment(
  p_id uuid,
  p_student_id uuid,
  p_kind public.payment_kind,
  p_amount integer,
  p_paid_on date,
  p_note text default null,
  p_package_price integer default null,
  p_return_lessons integer default null
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  package uuid;
  -- Вартість занять пакета, які учень віддає.
  returned integer := 0;
  charge uuid;
  outcome text;
begin
  if not private.is_admin() then
    return 'missing';
  end if;
  -- Дії з грошима одного учня виконуються по черзі.
  perform 1 from public.students where id = p_student_id for update;
  if not found then
    return 'missing';
  end if;
  -- Повтор після обриву звʼязку. Якщо дані встигли змінити — не «збережено».
  select case
      when p.student_id = p_student_id and p.kind = p_kind and p.amount = p_amount
        and p.paid_on = p_paid_on and p.note is not distinct from nullif(trim(p_note), '')
      then 'saved' else 'exists'
    end into outcome
    from public.payments p where p.id = p_id;
  if found then
    return outcome;
  end if;
  if p_paid_on > (now() at time zone 'Europe/Kyiv')::date then
    return 'date';
  end if;

  if p_kind = 'package' then
    insert into public.charges (student_id, kind, amount, lessons, charged_on)
      values (p_student_id, 'package', p_package_price, 8, p_paid_on)
      returning id into charge;
  elsif p_kind = 'refund' then
    if coalesce(p_return_lessons, 0) <> 0 then
      select k.id, round(k.amount::numeric * p_return_lessons / k.lessons)
        into package, returned
        from private.open_packages(p_student_id) k
        where p_return_lessons between 1 and k.lessons_left
        limit 1;
      if package is null then
        return 'lessons';
      end if;
    end if;
    -- Повернути можна лише аванс разом із вартістю відданих занять: інакше
    -- повернення саме створило б борг.
    if p_amount > private.balance(p_student_id) + returned then
      return 'too_much';
    end if;
    if package is not null then
      insert into public.charges
        (student_id, kind, amount, lessons, package_id, charged_on)
        values (
          p_student_id, 'package_return', -returned, -p_return_lessons, package, p_paid_on
        )
        returning id into charge;
    end if;
  end if;

  insert into public.payments
    (id, student_id, kind, amount, paid_on, note, charge_id, created_by)
    values (
      p_id, p_student_id, p_kind, p_amount, p_paid_on, nullif(trim(p_note), ''),
      charge, auth.uid()
    );
  return 'saved';
end $$;

-- Разом із платежем скасовується пакет, який він відкрив, або повернення
-- занять. Повертає: saved, missing, refunded (спершу скасуйте повернення).
create function public.cancel_payment(p_id uuid, p_reason text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  payment public.payments;
begin
  if not private.is_admin() then
    return 'missing';
  end if;
  perform 1 from public.students s
    where s.id = (select p.student_id from public.payments p where p.id = p_id)
    for update;
  select * into payment from public.payments where id = p_id;
  if payment.id is null then
    return 'missing';
  end if;
  if payment.cancelled_at is not null then
    return 'saved';
  end if;
  if payment.kind <> 'refund' and (
    exists (
      select 1 from public.charges c
      where c.package_id = payment.charge_id and c.cancelled_at is null
    )
    or (
      select sum(case p.kind when 'refund' then -p.amount else p.amount end)
      from public.payments p
      where p.student_id = payment.student_id and p.cancelled_at is null and p.id <> p_id
    ) < 0
  ) then
    return 'refunded';
  end if;
  update public.payments
    set cancelled_at = now(), cancelled_by = auth.uid(), cancel_reason = trim(p_reason)
    where id = p_id;
  update public.charges set cancelled_at = now() where id = payment.charge_id;
  return 'saved';
end $$;

revoke all on function
  private.lesson_price, private.balance, private.open_packages
  from public, anon, authenticated;
revoke all on function
  public.payments_overview, public.get_student_price, public.set_student_price,
  public.add_payment, public.cancel_payment
  from public, anon;
grant execute on function
  public.payments_overview, public.get_student_price, public.set_student_price,
  public.add_payment, public.cancel_payment
  to authenticated;
