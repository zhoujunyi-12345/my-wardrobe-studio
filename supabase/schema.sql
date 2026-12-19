-- 衣间 / 我的衣柜 · Supabase 可选云备份结构
-- 使用方式：在 Supabase Dashboard → SQL Editor 中完整执行本文件。
-- 注意：本应用只使用 anon public key；绝不要把 service_role key 写进客户端。

create extension if not exists pgcrypto;

create table if not exists public.clothes (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id uuid not null,
  name text not null check (length(trim(name)) between 1 and 60),
  category text not null check (length(trim(category)) > 0),
  color text not null check (length(trim(color)) > 0),
  price numeric(12, 2) not null default 0 check (price >= 0),
  purchase_date date not null,
  wear_count integer not null default 0 check (wear_count >= 0),
  last_worn_at date,
  is_dirty boolean not null default false,
  laundry_started_at timestamptz,
  image_data text,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create table if not exists public.outfits (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id uuid not null,
  name text not null check (length(trim(name)) between 1 and 60),
  occasion text not null default '其他',
  weather text not null default '多云',
  ai_generated boolean not null default false,
  ai_note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create table if not exists public.outfit_clothes (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  outfit_id uuid not null,
  clothes_id uuid not null,
  sort_order integer not null default 0,
  primary key (user_id, outfit_id, clothes_id),
  constraint outfit_clothes_outfit_fk
    foreign key (user_id, outfit_id) references public.outfits(user_id, id) on delete cascade,
  constraint outfit_clothes_clothes_fk
    foreign key (user_id, clothes_id) references public.clothes(user_id, id) on delete cascade
);

create table if not exists public.ai_recommendations (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id uuid not null,
  kind text not null check (kind in ('outfit', 'declutter')),
  request_summary text not null,
  request_json jsonb not null,
  response_json jsonb,
  status text not null check (status in ('success', 'error')),
  error_message text,
  accepted_outfit_id uuid,
  created_at timestamptz not null default now(),
  primary key (user_id, id),
  constraint ai_recommendations_outfit_fk
    foreign key (user_id, accepted_outfit_id) references public.outfits(user_id, id)
    on delete set null (accepted_outfit_id)
);

create table if not exists public.cloud_backup_meta (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  last_backup_at timestamptz not null default now()
);

create index if not exists idx_cloud_clothes_updated_at
  on public.clothes(user_id, updated_at desc);
create index if not exists idx_cloud_outfits_updated_at
  on public.outfits(user_id, updated_at desc);
create index if not exists idx_cloud_outfit_clothes_cloth
  on public.outfit_clothes(user_id, clothes_id);
create index if not exists idx_cloud_ai_created_at
  on public.ai_recommendations(user_id, created_at desc);

alter table public.clothes enable row level security;
alter table public.outfits enable row level security;
alter table public.outfit_clothes enable row level security;
alter table public.ai_recommendations enable row level security;
alter table public.cloud_backup_meta enable row level security;

drop policy if exists "clothes_own_rows" on public.clothes;
create policy "clothes_own_rows" on public.clothes
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "outfits_own_rows" on public.outfits;
create policy "outfits_own_rows" on public.outfits
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "outfit_clothes_own_rows" on public.outfit_clothes;
create policy "outfit_clothes_own_rows" on public.outfit_clothes
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "ai_recommendations_own_rows" on public.ai_recommendations;
create policy "ai_recommendations_own_rows" on public.ai_recommendations
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "cloud_backup_meta_own_rows" on public.cloud_backup_meta;
create policy "cloud_backup_meta_own_rows" on public.cloud_backup_meta
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- 将本机备份在一个数据库事务中替换为当前登录用户的云端数据。
-- security invoker 保证 RLS 仍然生效；任何一步失败都会回滚整个事务。
create or replace function public.replace_cloud_backup(p_payload jsonb)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception 'AUTH_REQUIRED';
  end if;
  if coalesce(p_payload ->> 'app', '') <> 'my-wardrobe' then
    raise exception 'INVALID_BACKUP_APP';
  end if;
  if coalesce((p_payload ->> 'schemaVersion')::integer, 0) <> 1 then
    raise exception 'UNSUPPORTED_BACKUP_VERSION';
  end if;

  delete from public.ai_recommendations where user_id = v_user_id;
  delete from public.outfit_clothes where user_id = v_user_id;
  delete from public.outfits where user_id = v_user_id;
  delete from public.clothes where user_id = v_user_id;

  insert into public.clothes (
    user_id, id, name, category, color, price, purchase_date, wear_count,
    last_worn_at, is_dirty, laundry_started_at, image_data, notes, created_at, updated_at
  )
  select
    v_user_id,
    (item ->> 'id')::uuid,
    item ->> 'name',
    item ->> 'category',
    item ->> 'color',
    coalesce((item ->> 'price')::numeric, 0),
    (item ->> 'purchaseDate')::date,
    coalesce((item ->> 'wearCount')::integer, 0),
    nullif(item ->> 'lastWornAt', '')::date,
    coalesce((item ->> 'isDirty')::boolean, false),
    nullif(item ->> 'laundryStartedAt', '')::timestamptz,
    nullif(item ->> 'imageData', ''),
    coalesce(item ->> 'notes', ''),
    coalesce(nullif(item ->> 'createdAt', '')::timestamptz, now()),
    coalesce(nullif(item ->> 'updatedAt', '')::timestamptz, now())
  from jsonb_array_elements(coalesce(p_payload -> 'data' -> 'clothes', '[]'::jsonb)) as item;

  insert into public.outfits (
    user_id, id, name, occasion, weather, ai_generated, ai_note, created_at, updated_at
  )
  select
    v_user_id,
    (item ->> 'id')::uuid,
    item ->> 'name',
    coalesce(item ->> 'occasion', '其他'),
    coalesce(item ->> 'weather', '多云'),
    coalesce((item ->> 'aiGenerated')::boolean, false),
    coalesce(item ->> 'aiNote', ''),
    coalesce(nullif(item ->> 'createdAt', '')::timestamptz, now()),
    coalesce(nullif(item ->> 'updatedAt', '')::timestamptz, now())
  from jsonb_array_elements(coalesce(p_payload -> 'data' -> 'outfits', '[]'::jsonb)) as item;

  insert into public.outfit_clothes (user_id, outfit_id, clothes_id, sort_order)
  select
    v_user_id,
    (item ->> 'outfitId')::uuid,
    (item ->> 'clothesId')::uuid,
    coalesce((item ->> 'sortOrder')::integer, 0)
  from jsonb_array_elements(coalesce(p_payload -> 'data' -> 'outfitClothes', '[]'::jsonb)) as item;

  insert into public.ai_recommendations (
    user_id, id, kind, request_summary, request_json, response_json,
    status, error_message, accepted_outfit_id, created_at
  )
  select
    v_user_id,
    (item ->> 'id')::uuid,
    item ->> 'kind',
    item ->> 'requestSummary',
    coalesce(nullif(item ->> 'requestJson', '')::jsonb, '{}'::jsonb),
    nullif(item ->> 'responseJson', '')::jsonb,
    item ->> 'status',
    nullif(item ->> 'errorMessage', ''),
    nullif(item ->> 'acceptedOutfitId', '')::uuid,
    coalesce(nullif(item ->> 'createdAt', '')::timestamptz, now())
  from jsonb_array_elements(
    coalesce(p_payload -> 'data' -> 'aiRecommendations', '[]'::jsonb)
  ) as item;

  insert into public.cloud_backup_meta (user_id, last_backup_at)
  values (v_user_id, now())
  on conflict (user_id) do update set last_backup_at = excluded.last_backup_at;
end;
$$;

-- 读取当前登录用户的云端备份，并转换成与本地 JSON 备份一致的形状。
create or replace function public.get_cloud_backup()
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_backup_at timestamptz;
  v_result jsonb;
begin
  if v_user_id is null then
    raise exception 'AUTH_REQUIRED';
  end if;

  select last_backup_at into v_backup_at
  from public.cloud_backup_meta
  where user_id = v_user_id;

  if v_backup_at is null then
    return null;
  end if;

  select jsonb_build_object(
    'app', 'my-wardrobe',
    'schemaVersion', 1,
    'exportedAt', to_char(v_backup_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'data', jsonb_build_object(
      'clothes', coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'id', c.id::text,
            'name', c.name,
            'category', c.category,
            'color', c.color,
            'price', c.price::double precision,
            'purchaseDate', c.purchase_date::text,
            'wearCount', c.wear_count,
            'lastWornAt', c.last_worn_at::text,
            'isDirty', c.is_dirty,
            'laundryStartedAt', c.laundry_started_at,
            'imageData', c.image_data,
            'notes', c.notes,
            'createdAt', c.created_at,
            'updatedAt', c.updated_at
          )
          order by c.updated_at desc
        )
        from public.clothes c
        where c.user_id = v_user_id
      ), '[]'::jsonb),
      'outfits', coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'id', o.id::text,
            'name', o.name,
            'occasion', o.occasion,
            'weather', o.weather,
            'aiGenerated', o.ai_generated,
            'aiNote', o.ai_note,
            'clothesIds', coalesce((
              select jsonb_agg(oc.clothes_id::text order by oc.sort_order, oc.clothes_id)
              from public.outfit_clothes oc
              where oc.user_id = v_user_id and oc.outfit_id = o.id
            ), '[]'::jsonb),
            'createdAt', o.created_at,
            'updatedAt', o.updated_at
          )
          order by o.updated_at desc
        )
        from public.outfits o
        where o.user_id = v_user_id
      ), '[]'::jsonb),
      'outfitClothes', coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'outfitId', oc.outfit_id::text,
            'clothesId', oc.clothes_id::text,
            'sortOrder', oc.sort_order
          )
          order by oc.outfit_id, oc.sort_order
        )
        from public.outfit_clothes oc
        where oc.user_id = v_user_id
      ), '[]'::jsonb),
      'aiRecommendations', coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'id', a.id::text,
            'kind', a.kind,
            'requestSummary', a.request_summary,
            'requestJson', a.request_json::text,
            'responseJson', case when a.response_json is null then null else a.response_json::text end,
            'status', a.status,
            'errorMessage', a.error_message,
            'acceptedOutfitId', a.accepted_outfit_id::text,
            'createdAt', a.created_at
          )
          order by a.created_at desc
        )
        from public.ai_recommendations a
        where a.user_id = v_user_id
      ), '[]'::jsonb)
    )
  ) into v_result;

  return v_result;
end;
$$;

revoke all on function public.replace_cloud_backup(jsonb) from public;
revoke all on function public.get_cloud_backup() from public;
grant execute on function public.replace_cloud_backup(jsonb) to authenticated;
grant execute on function public.get_cloud_backup() to authenticated;
