-- Облік оплат, частина Б: проведений урок списує заняття з пакета або
-- нараховує ціну. Нараховує лише база, коли змінюється сам урок.

-- Уроки, що почалися до запуску, не нараховуються, навіть якщо позначити
-- їх проведеними пізніше: школа розрахувалася за них поза сайтом.
create table private.charging_start (starts_at timestamptz not null);
insert into private.charging_start values (now());

alter table public.charges
  add column lesson_id uuid references public.lessons (id),
  drop constraint charge_shape,
  add constraint charge_shape check (case kind
    -- Урок з пакета: мінус одне заняття й нуль гривень, пакет уже нараховано.
    when 'lesson' then lesson_id is not null and (
      (package_id is null and lessons = 0 and amount >= 0)
      or (package_id is not null and lessons = -1 and amount = 0)
    )
    when 'package' then amount > 0 and lessons > 0
      and package_id is null and lesson_id is null
    when 'package_return' then amount <= 0 and lessons < 0
      and package_id is not null and lesson_id is null
  end);
-- Той самий урок не нараховується учневі двічі. Виправлене нарахування
-- скасовується, а не видаляється.
create unique index lesson_is_charged_once on public.charges (lesson_id, student_id)
  where cancelled_at is null;

/*
 * Приводить нарахування у відповідність до уроку. Скільки разів не викликай,
 * результат той самий: зайве скасовується, а те, чого бракує, додається.
 */
create function private.charge_lesson() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  payers uuid[] := '{}';
  payer uuid;
  package uuid;
  lesson_day date := (new.starts_at at time zone 'Europe/Kyiv')::date;
begin
  if new.status = 'done' and new.type <> 'trial'
    and new.starts_at >= (select c.starts_at from private.charging_start c)
  then
    if new.type = 'individual' then
      payers := array[new.student_id];
    else
      -- Кожен, хто був у групі на початок уроку, зокрема й відсутні.
      select coalesce(array_agg(distinct m.student_id), '{}') into payers
        from public.group_members m
        where m.group_id = new.group_id and new.starts_at >= m.joined_at
          and (m.left_at is null or new.starts_at < m.left_at);
    end if;
  end if;

  -- Дії з грошима одного учня виконуються по черзі: інакше два уроки
  -- водночас узяли б те саме останнє заняття пакета.
  perform 1 from public.students s
    where s.id = any (payers) or s.id in (
      select c.student_id from public.charges c
      where c.lesson_id = new.id and c.cancelled_at is null
    )
    order by s.id for no key update;

  update public.charges c set cancelled_at = now()
    where c.lesson_id = new.id and c.cancelled_at is null
      and not c.student_id = any (payers);
  -- Урок перенесли вже після нарахування: сума та сама, змінюється лише день.
  update public.charges c set charged_on = lesson_day
    where c.lesson_id = new.id and c.cancelled_at is null and c.charged_on <> lesson_day;

  for payer in
    select p.id from unnest(payers) p (id)
    where not exists (
      select 1 from public.charges c
      where c.lesson_id = new.id and c.student_id = p.id and c.cancelled_at is null
    )
  loop
    package := null;
    -- Пакет — лише для індивідуальних занять. Спершу витрачаємо найстаріший.
    if new.type = 'individual' then
      select c.id into package
        from private.open_packages(payer) k join public.charges c on c.id = k.id
        order by c.charged_on, c.created_at, c.id
        limit 1;
    end if;
    insert into public.charges
      (student_id, kind, amount, lessons, package_id, lesson_id, charged_on)
      values (
        payer, 'lesson',
        case when package is not null then 0 else coalesce(
          (select p.lesson_price from public.student_prices p where p.student_id = payer),
          -- За видом уроку, а не за нинішнім форматом учня: він міг змінитися.
          case new.type when 'group' then 20000 else 35000 end
        ) end,
        case when package is null then 0 else -1 end,
        package, new.id, lesson_day
      );
  end loop;
  return null;
end $$;

create trigger charge_lesson
  after insert or update of status, type, starts_at, student_id, group_id
  on public.lessons
  for each row execute function private.charge_lesson();

revoke all on private.charging_start from public, anon, authenticated;
revoke all on function private.charge_lesson() from public, anon, authenticated;

-- Те саме, що було, і новий стан used: із пакета вже проводили уроки.
create or replace function public.cancel_payment(p_id uuid, p_reason text) returns text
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
  if payment.kind = 'package' and exists (
    select 1 from public.charges c
    where c.package_id = payment.charge_id and c.kind = 'lesson' and c.cancelled_at is null
  ) then
    return 'used';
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

-- Звідки борг чи аванс одного учня. amount — вплив на залишок: платіж
-- додає, нарахування віднімає. Виправлених нарахувань тут немає.
-- null — не адміністратор або учня немає.
create function public.student_account(p_student_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'balance', private.balance(s.id),
    'lessons_left', (
      select coalesce(sum(k.lessons_left), 0) from private.open_packages(s.id) k
    ),
    'entries', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', e.id, 'kind', e.kind, 'amount', e.amount, 'lessons', e.lessons,
        'day', e.day, 'note', e.note, 'cancelled', e.cancelled
      ) order by e.day desc, e.created_at desc, e.id), '[]')
      from (
        select c.id,
          case when c.kind = 'lesson' then l.type::text || '_lesson' else c.kind::text end as kind,
          -c.amount as amount, c.lessons, c.charged_on as day, l.topic as note,
          false as cancelled, c.created_at
        from public.charges c left join public.lessons l on l.id = c.lesson_id
        where c.student_id = s.id and c.cancelled_at is null
        union all
        select p.id, case p.kind when 'refund' then 'refund' else 'payment' end,
          case p.kind when 'refund' then -p.amount else p.amount end, 0, p.paid_on,
          coalesce(p.cancel_reason, p.note), p.cancelled_at is not null, p.created_at
        from public.payments p where p.student_id = s.id
      ) e
    )
  )
  from public.students s
  where s.id = p_student_id and private.is_admin()
$$;
revoke all on function public.student_account from public, anon;
grant execute on function public.student_account to authenticated;
