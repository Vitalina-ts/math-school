-- Редактор сайту: тексти, ціни й фото головної сторінки.
-- Таблицю бачить лише адміністратор. Відвідувач отримує опубліковане через
-- published_site, а чернетку й старі версії не отримує ніяк.

-- Адреси фото, які є в цих текстах.
create function private.site_photos(p_content jsonb)
returns table (path text, alt text)
language sql immutable set search_path = '' as $$
  select photo ->> 'path', photo ->> 'alt'
  from (
    select p_content #> '{benefits,photo}'
    union all
    select item -> 'photo'
    from jsonb_array_elements(case jsonb_typeof(p_content #> '{teachers,items}')
      when 'array' then p_content #> '{teachers,items}' else '[]' end) item
  ) p (photo)
  where photo ->> 'path' is not null
$$;

-- 24. Версії головної сторінки. Чернетка одна, опубліковані не змінюються.
create table public.site_versions (
  id uuid primary key default gen_random_uuid(),
  content jsonb not null,
  -- Росте з кожною зміною: так видно, що інша вкладка вже щось зберегла.
  revision bigint generated always as identity unique,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  -- Порожньо — чернетка.
  published_at timestamptz,
  constraint site_content_shape check (
    jsonb_typeof(content) = 'object'
    and content ?& array['hero', 'benefits', 'subjects', 'teachers', 'prices', 'contacts']
    and length(content::text) <= 60000
  )
);
create unique index one_site_draft on public.site_versions ((true)) where published_at is null;
create index on public.site_versions (published_at desc);
create index on public.site_versions (updated_by);

alter table public.site_versions enable row level security;
grant select on public.site_versions to authenticated;
grant all on public.site_versions to service_role;
create policy "Лише адміністратор" on public.site_versions
  for select to authenticated using ((select private.is_admin()));

-- ───────────── Збереження ─────────────

-- p_seen — остання revision, яку бачив редактор, 0 — ще нічого не було.
-- Повертає нову. Повтор того самого після обриву звʼязку нічого не псує.
create function private.write_site(p_content jsonb, p_seen bigint, p_publish boolean)
returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  latest public.site_versions;
  saved bigint;
begin
  if not private.is_admin() then
    raise exception 'Змінювати сайт може лише адміністратор.' using errcode = '42501';
  end if;
  -- Дві вкладки зберігають по черзі.
  lock table public.site_versions in share row exclusive mode;
  select * into latest from public.site_versions order by revision desc limit 1;
  if coalesce(latest.revision, 0) <> p_seen then
    if latest.content = p_content and (latest.published_at is not null) = p_publish then
      return latest.revision;
    end if;
    raise exception 'Сайт уже змінили в іншій вкладці. Скопіюйте свої зміни й оновіть сторінку.'
      using errcode = '22023';
  end if;
  if exists (
    select 1 from private.site_photos(p_content) p
    where not exists (
      select 1 from storage.objects o where o.bucket_id = 'site' and o.name = p.path
    )
  ) then
    raise exception 'Фото не завантажено. Виберіть його ще раз.' using errcode = '22023';
  end if;
  if p_publish and exists (
    select 1 from private.site_photos(p_content) p where coalesce(trim(p.alt), '') = ''
  ) then
    raise exception 'Додайте опис до кожного фото.' using errcode = '22023';
  end if;

  -- Нову чернетку пишемо новим рядком, щоб revision завжди зростала.
  delete from public.site_versions where published_at is null;
  insert into public.site_versions (content, updated_by, published_at)
    values (p_content, auth.uid(), case when p_publish then now() end)
    returning revision into saved;
  return saved;
end $$;

create function public.save_site_draft(p_content jsonb, p_seen bigint) returns bigint
language sql security invoker set search_path = '' as $$
  select private.write_site(p_content, p_seen, false)
$$;
create function public.publish_site(p_content jsonb, p_seen bigint) returns bigint
language sql security invoker set search_path = '' as $$
  select private.write_site(p_content, p_seen, true)
$$;

-- ───────────── Що бачить відвідувач ─────────────

-- Лише остання опублікована версія. null — ще нічого не публікували.
create function public.published_site() returns jsonb
language sql stable security definer set search_path = '' as $$
  select content from public.site_versions
  where published_at is not null order by revision desc limit 1
$$;

create function public.is_published_site_photo(p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from private.site_photos(public.published_site()) p where p.path = p_path
  )
$$;

-- ───────────── Фото ─────────────

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('site', 'site', false, 2097152, array['image/jpeg']);

-- Чи є фото хоч в одній версії: до старої можна повернутися.
create function private.is_site_photo(p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.site_versions v cross join lateral private.site_photos(v.content) p
    where p.path = p_path
  )
$$;

create policy "Фото сайту: опубліковані" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'site' and public.is_published_site_photo(name));
create policy "Фото сайту: адміністратор" on storage.objects
  for select to authenticated using (bucket_id = 'site' and private.is_admin());
create policy "Завантаження фото сайту" on storage.objects for insert to authenticated
  with check (bucket_id = 'site' and owner_id = (select auth.uid())::text and private.is_admin()
    and name ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$');
create policy "Прибирання зайвих фото сайту" on storage.objects for delete to authenticated
  using (bucket_id = 'site' and private.is_admin() and not private.is_site_photo(name));

create function public.abandoned_site_photos() returns setof text
language sql stable security definer set search_path = '' as $$
  select o.name from storage.objects o
  where o.bucket_id = 'site' and o.created_at < now() - interval '1 hour'
    and private.is_admin() and not private.is_site_photo(o.name)
  order by o.created_at limit 100
$$;

revoke all on function private.site_photos(jsonb), private.write_site(jsonb, bigint, boolean),
  private.is_site_photo(text), public.save_site_draft(jsonb, bigint),
  public.publish_site(jsonb, bigint), public.published_site(),
  public.is_published_site_photo(text), public.abandoned_site_photos()
  from public, anon, authenticated;
grant execute on function private.write_site(jsonb, bigint, boolean), private.is_site_photo(text),
  public.save_site_draft(jsonb, bigint), public.publish_site(jsonb, bigint),
  public.abandoned_site_photos() to authenticated;
-- Єдине, що база віддає без входу.
grant execute on function public.published_site(), public.is_published_site_photo(text)
  to anon, authenticated;
