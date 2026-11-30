create table if not exists public.favorites (
  id          bigint generated always as identity primary key,
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  recipe_id   text not null,
  recipe_name text not null,
  servings    int  not null default 1 check (servings between 1 and 10),
  ingredients text[] not null default '{}',
  created_at  timestamptz not null default now(),
  unique (user_id, recipe_id)
);

create index if not exists favorites_user_created_idx
  on public.favorites (user_id, created_at desc);

alter table public.favorites enable row level security;

drop policy if exists "favorites: select own" on public.favorites;
create policy "favorites: select own" on public.favorites
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "favorites: insert own" on public.favorites;
create policy "favorites: insert own" on public.favorites
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "favorites: update own" on public.favorites;
create policy "favorites: update own" on public.favorites
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "favorites: delete own" on public.favorites;
create policy "favorites: delete own" on public.favorites
  for delete to authenticated
  using ((select auth.uid()) = user_id);


-- ============================================================
-- 사용자 레시피
-- ============================================================

create extension if not exists pgcrypto;

create table if not exists public.user_recipes (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  author_name   text not null check (char_length(author_name) between 1 and 20),
  name          text not null check (char_length(name) between 1 and 40),
  cuisine       text not null check (cuisine in ('korean', 'western', 'chinese', 'japanese')),
  minutes       int  not null check (minutes between 1 and 240),
  level         int  not null check (level between 1 and 3),
  tools         text[] not null check (cardinality(tools) between 1 and 4
                                       and tools <@ array['pan', 'pot', 'micro', 'none']),
  base_servings int  not null default 1 check (base_servings between 1 and 10),
  kcal          int  check (kcal between 0 and 5000),
  items         jsonb not null check (jsonb_typeof(items) = 'array'
                                      and jsonb_array_length(items) between 1 and 30),
  steps         text[] not null check (cardinality(steps) between 1 and 20),
  tip           text check (char_length(tip) <= 300),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index if not exists user_recipes_created_idx on public.user_recipes (created_at desc);
create index if not exists user_recipes_user_idx on public.user_recipes (user_id, created_at desc);

create or replace function public.user_recipes_touch()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists user_recipes_touch on public.user_recipes;
create trigger user_recipes_touch before update on public.user_recipes
  for each row execute function public.user_recipes_touch();

alter table public.user_recipes enable row level security;

drop policy if exists "user_recipes: read all" on public.user_recipes;
create policy "user_recipes: read all" on public.user_recipes
  for select to anon, authenticated
  using (true);

drop policy if exists "user_recipes: insert own" on public.user_recipes;
create policy "user_recipes: insert own" on public.user_recipes
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "user_recipes: update own" on public.user_recipes;
create policy "user_recipes: update own" on public.user_recipes
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "user_recipes: delete own" on public.user_recipes;
create policy "user_recipes: delete own" on public.user_recipes
  for delete to authenticated
  using ((select auth.uid()) = user_id);


-- ============================================================
-- 추천 · 따라 만들기 후기
-- ============================================================

create table if not exists public.recipe_likes (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  recipe_id  text not null check (char_length(recipe_id) between 1 and 80),
  created_at timestamptz not null default now(),
  primary key (user_id, recipe_id)
);

create index if not exists recipe_likes_recipe_idx on public.recipe_likes (recipe_id);
create index if not exists recipe_likes_created_idx on public.recipe_likes (created_at desc);

alter table public.recipe_likes enable row level security;

drop policy if exists "recipe_likes: read all" on public.recipe_likes;
create policy "recipe_likes: read all" on public.recipe_likes
  for select to anon, authenticated
  using (true);

drop policy if exists "recipe_likes: insert own" on public.recipe_likes;
create policy "recipe_likes: insert own" on public.recipe_likes
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "recipe_likes: delete own" on public.recipe_likes;
create policy "recipe_likes: delete own" on public.recipe_likes
  for delete to authenticated
  using ((select auth.uid()) = user_id);

create or replace view public.recipe_like_counts with (security_invoker = on) as
  select recipe_id,
         count(*)::int as likes,
         (count(*) filter (where created_at > now() - interval '7 days'))::int as week_likes
  from public.recipe_likes
  group by recipe_id;

create or replace view public.monthly_chefs with (security_invoker = on) as
  select r.user_id,
         max(r.author_name) as author_name,
         count(*)::int as likes,
         count(distinct r.id)::int as recipes
  from public.recipe_likes l
  join public.user_recipes r on l.recipe_id = 'u:' || r.id::text
  where l.created_at >= date_trunc('month', now())
  group by r.user_id;

grant select on public.recipe_like_counts, public.monthly_chefs to anon, authenticated;

create table if not exists public.recipe_reviews (
  id          uuid primary key default gen_random_uuid(),
  recipe_id   text not null check (char_length(recipe_id) between 1 and 80),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  author_name text not null check (char_length(author_name) between 1 and 20),
  body        text not null check (char_length(body) between 1 and 200),
  photo_path  text check (photo_path is null or char_length(photo_path) <= 200),
  created_at  timestamptz not null default now()
);

create index if not exists recipe_reviews_recipe_idx on public.recipe_reviews (recipe_id, created_at desc);

-- 사진 경로는 반드시 `작성자id/파일.jpg|webp` (남의 사진 경로를 적어 관리자 삭제 때 지우게 하는 것을 막음)
-- not valid: 이미 있는 행은 검사하지 않고, 새로 넣거나 고치는 행부터 검사
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'recipe_reviews_photo_path_own') then
    alter table public.recipe_reviews add constraint recipe_reviews_photo_path_own
      check (photo_path is null or photo_path ~ ('^' || user_id::text || '/[A-Za-z0-9_-]+\.(jpg|webp)$')) not valid;
  end if;
end $$;

alter table public.recipe_reviews enable row level security;

drop policy if exists "recipe_reviews: read all" on public.recipe_reviews;
create policy "recipe_reviews: read all" on public.recipe_reviews
  for select to anon, authenticated
  using (true);

drop policy if exists "recipe_reviews: insert own" on public.recipe_reviews;
create policy "recipe_reviews: insert own" on public.recipe_reviews
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "recipe_reviews: delete own" on public.recipe_reviews;
create policy "recipe_reviews: delete own" on public.recipe_reviews
  for delete to authenticated
  using ((select auth.uid()) = user_id);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('review-photos', 'review-photos', true, 2097152, array['image/jpeg', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "review-photos: upload own" on storage.objects;
create policy "review-photos: upload own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'review-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "review-photos: delete own" on storage.objects;
create policy "review-photos: delete own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'review-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ============================================================
-- 회원 프로필
-- ============================================================

create or replace function public.is_reserved_name(p text)
returns boolean language sql immutable set search_path = '' as $$
  select lower(trim(coalesce(p, ''))) = any (array[
    'admin', 'administrator', 'root', 'system', 'support', 'help', 'master', 'manager', 'operator',
    'staff', 'official', 'null', 'undefined', 'test', '운영자', '관리자', '운영진', '공식', '냉장고퍼먹기'
  ])
$$;

create table if not exists public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  username   text not null check (username ~ '^[a-z][a-z0-9_]{3,15}$' and not public.is_reserved_name(username)),
  nickname   text not null check (nickname ~ '^[가-힣a-zA-Z0-9_]{2,12}$' and not public.is_reserved_name(nickname)),
  full_name  text not null check (char_length(full_name) between 2 and 20 and full_name ~ '^[가-힣a-zA-Z]+( [가-힣a-zA-Z]+)*$'),
  agreed_at  timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create unique index if not exists profiles_username_key on public.profiles (username);
create unique index if not exists profiles_nickname_key on public.profiles (lower(nickname));

alter table public.profiles enable row level security;

drop policy if exists "profiles: select own" on public.profiles;
create policy "profiles: select own" on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id);

drop policy if exists "profiles: insert own" on public.profiles;
create policy "profiles: insert own" on public.profiles
  for insert to authenticated
  with check ((select auth.uid()) = id);

drop policy if exists "profiles: update own" on public.profiles;
create policy "profiles: update own" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

revoke update on public.profiles from anon, authenticated;
grant update (nickname, full_name) on public.profiles to authenticated;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  if m ? 'username' then
    insert into public.profiles (id, username, nickname, full_name)
    values (new.id, lower(trim(m ->> 'username')), trim(m ->> 'nickname'), trim(m ->> 'full_name'));
  end if;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.signup_available(p_username text, p_nickname text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'username', p_username is null or (
      not public.is_reserved_name(p_username)
      and not exists (select 1 from public.profiles where username = lower(trim(p_username)))),
    'nickname', p_nickname is null or (
      not public.is_reserved_name(p_nickname)
      and not exists (select 1 from public.profiles
                      where lower(nickname) = lower(trim(p_nickname)) and id is distinct from auth.uid()))
  )
$$;
revoke all on function public.signup_available(text, text) from public;
grant execute on function public.signup_available(text, text) to anon, authenticated;

create or replace function public.login_email(p_username text)
returns text language sql stable security definer set search_path = '' as $$
  select u.email
  from auth.users u
  join public.profiles p on p.id = u.id
  where p.username = lower(trim(p_username))
$$;
revoke all on function public.login_email(text) from public, anon, authenticated;
grant execute on function public.login_email(text) to service_role;

-- ============================================================
-- 재료 시세
-- ============================================================
create table if not exists public.ingredient_prices (
  ing_id      text primary key check (char_length(ing_id) between 1 and 40),
  won_per_100 numeric not null check (won_per_100 >= 0 and won_per_100 < 1000000),
  source      text not null default 'kamis',
  item        text,
  price_date  date not null,
  updated_at  timestamptz not null default now()
);

alter table public.ingredient_prices enable row level security;

drop policy if exists "ingredient_prices: read all" on public.ingredient_prices;
create policy "ingredient_prices: read all" on public.ingredient_prices
  for select to anon, authenticated
  using (true);

-- ============================================================
-- 보안 강화
-- ============================================================

create or replace function public.set_author_name()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  nick text;
begin
  select nickname into nick from public.profiles where id = new.user_id;
  if nick is null then
    raise exception '회원 정보(닉네임)를 먼저 완성해 주세요.';
  end if;
  new.author_name := nick;
  return new;
end $$;

drop trigger if exists user_recipes_author on public.user_recipes;
create trigger user_recipes_author
  before insert or update on public.user_recipes
  for each row execute function public.set_author_name();

drop trigger if exists recipe_reviews_author on public.recipe_reviews;
create trigger recipe_reviews_author
  before insert or update on public.recipe_reviews
  for each row execute function public.set_author_name();

create or replace function public.sync_author_name()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.nickname is distinct from old.nickname then
    update public.user_recipes set author_name = new.nickname where user_id = new.id;
    update public.recipe_reviews set author_name = new.nickname where user_id = new.id;
  end if;
  return new;
end $$;

drop trigger if exists profiles_sync_author on public.profiles;
create trigger profiles_sync_author
  after update of nickname on public.profiles
  for each row execute function public.sync_author_name();

create or replace function public.max_text_len(a text[])
returns int language sql immutable set search_path = '' as $$
  select coalesce(max(char_length(x)), 0) from unnest(a) as x
$$;

alter table public.user_recipes drop constraint if exists user_recipes_items_size;
alter table public.user_recipes add constraint user_recipes_items_size
  check (octet_length(items::text) <= 20000) not valid;

alter table public.user_recipes drop constraint if exists user_recipes_step_len;
alter table public.user_recipes add constraint user_recipes_step_len
  check (public.max_text_len(steps) <= 300) not valid;

alter table public.favorites drop constraint if exists favorites_sizes;
alter table public.favorites add constraint favorites_sizes
  check (char_length(recipe_id) <= 80
         and char_length(recipe_name) <= 80
         and cardinality(ingredients) <= 300
         and public.max_text_len(ingredients) <= 40) not valid;

-- ============================================================
-- AI 셰프 사용량
-- ============================================================
create table if not exists public.ai_usage (
  day   date not null,
  key   text not null check (char_length(key) between 1 and 80),
  count int  not null default 0 check (count >= 0),
  primary key (day, key)
);

alter table public.ai_usage enable row level security;

create or replace function public.ai_take(p_key text, p_limit int, p_site_limit int)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  d    date := (now() at time zone 'Asia/Seoul')::date;
  site int;
  mine int;
begin
  delete from public.ai_usage where day < d - 7;
  select count into site from public.ai_usage where day = d and key = 'site';
  if coalesce(site, 0) >= p_site_limit then
    return jsonb_build_object('ok', false, 'reason', 'site', 'used', coalesce(site, 0), 'limit', p_site_limit);
  end if;
  select count into mine from public.ai_usage where day = d and key = p_key;
  if coalesce(mine, 0) >= p_limit then
    return jsonb_build_object('ok', false, 'reason', 'self', 'used', coalesce(mine, 0), 'limit', p_limit);
  end if;
  insert into public.ai_usage (day, key, count) values (d, 'site', 1)
    on conflict (day, key) do update set count = public.ai_usage.count + 1;
  insert into public.ai_usage (day, key, count) values (d, p_key, 1)
    on conflict (day, key) do update set count = public.ai_usage.count + 1
    returning count into mine;
  return jsonb_build_object('ok', true, 'used', mine, 'limit', p_limit);
end $$;

create or replace function public.ai_refund(p_key text)
returns void language sql security definer set search_path = '' as $$
  update public.ai_usage set count = greatest(count - 1, 0)
  where day = (now() at time zone 'Asia/Seoul')::date and key in ('site', p_key)
$$;

create or replace function public.ai_used(p_key text)
returns int language sql stable security definer set search_path = '' as $$
  select coalesce((select count from public.ai_usage
                   where day = (now() at time zone 'Asia/Seoul')::date and key = p_key), 0)
$$;

revoke all on function public.ai_take(text, int, int) from public, anon, authenticated;
revoke all on function public.ai_refund(text) from public, anon, authenticated;
revoke all on function public.ai_used(text) from public, anon, authenticated;
grant execute on function public.ai_take(text, int, int) to service_role;
grant execute on function public.ai_refund(text) to service_role;
grant execute on function public.ai_used(text) to service_role;


-- ============================================================
-- 요리 도장판 기록
-- ============================================================
create table if not exists public.cook_logs (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id         text not null check (char_length(id) between 1 and 64),
  recipe_id  text not null check (char_length(recipe_id) between 1 and 100),
  name       text not null check (char_length(name) between 1 and 100),
  servings   int  not null default 1 check (servings between 1 and 10),
  cooked_at  timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists cook_logs_user_cooked_idx
  on public.cook_logs (user_id, cooked_at desc);

alter table public.cook_logs enable row level security;

drop policy if exists "cook_logs: select own" on public.cook_logs;
create policy "cook_logs: select own" on public.cook_logs
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "cook_logs: insert own" on public.cook_logs;
create policy "cook_logs: insert own" on public.cook_logs
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "cook_logs: delete own" on public.cook_logs;
create policy "cook_logs: delete own" on public.cook_logs
  for delete to authenticated
  using ((select auth.uid()) = user_id);


-- ============================================================
-- 관리자
-- ============================================================
create table if not exists public.admins (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;

create table if not exists public.admin_logs (
  id         bigint generated always as identity primary key,
  admin_id   uuid references auth.users (id) on delete set null,
  action     text not null check (char_length(action) <= 40),
  target     text check (char_length(target) <= 200),
  created_at timestamptz not null default now()
);
create index if not exists admin_logs_created_idx on public.admin_logs (created_at desc);
alter table public.admin_logs enable row level security;

alter table public.user_recipes add column if not exists hidden boolean not null default false;

drop policy if exists "user_recipes: read all" on public.user_recipes;
create policy "user_recipes: read all" on public.user_recipes
  for select to anon, authenticated
  using (not hidden or (select auth.uid()) = user_id);

create or replace function public.user_recipes_keep_hidden()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user in ('anon', 'authenticated') then
    new.hidden := case when tg_op = 'INSERT' then false else old.hidden end;
  end if;
  return new;
end $$;

drop trigger if exists user_recipes_keep_hidden on public.user_recipes;
create trigger user_recipes_keep_hidden before insert or update on public.user_recipes
  for each row execute function public.user_recipes_keep_hidden();


-- ============================================================
-- 내 냉장고 재료
-- ============================================================
create table if not exists public.fridge_items (
  user_id    uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  items      text[] not null default '{}' check (cardinality(items) <= 300),
  updated_at timestamptz not null default now()
);

alter table public.fridge_items enable row level security;

drop policy if exists "fridge_items: select own" on public.fridge_items;
create policy "fridge_items: select own" on public.fridge_items
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "fridge_items: insert own" on public.fridge_items;
create policy "fridge_items: insert own" on public.fridge_items
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "fridge_items: update own" on public.fridge_items;
create policy "fridge_items: update own" on public.fridge_items
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);


-- ============================================================
-- 후기 별점
-- ============================================================
alter table public.recipe_reviews add column if not exists rating smallint check (rating between 1 and 5);

create or replace view public.recipe_rating_summary with (security_invoker = on) as
  select recipe_id,
         round(avg(rating)::numeric, 1)::float as rating,
         count(rating)::int as ratings
  from public.recipe_reviews
  where rating is not null
  group by recipe_id;

grant select on public.recipe_rating_summary to anon, authenticated;


-- ============================================================
-- 신고 (모두의 레시피 · 후기)
-- ============================================================
create table if not exists public.reports (
  id          bigint generated always as identity primary key,
  reporter    uuid default auth.uid() references auth.users (id) on delete set null,
  target_type text not null check (target_type in ('recipe', 'review')),
  target_id   text not null check (char_length(target_id) between 1 and 80),
  reason      text not null check (reason in ('spam', 'abuse', 'adult', 'copyright', 'privacy', 'etc')),
  detail      text check (char_length(detail) <= 200),
  status      text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  created_at  timestamptz not null default now(),
  unique (reporter, target_type, target_id)
);
create index if not exists reports_status_idx on public.reports (status, created_at desc);

alter table public.reports enable row level security;

drop policy if exists "reports: insert own" on public.reports;
create policy "reports: insert own" on public.reports
  for insert to authenticated
  with check ((select auth.uid()) = reporter and status = 'open');

-- ============================================================
-- 모두의 레시피 대표 사진
-- 후기 사진과 같은 review-photos 버킷의 `작성자id/r-파일.jpg` 에 저장 (업로드, 삭제 정책과 탈퇴 시 정리를 그대로 씀)
-- ============================================================
alter table public.user_recipes add column if not exists photo_path text;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'user_recipes_photo_path_own') then
    alter table public.user_recipes add constraint user_recipes_photo_path_own
      check (photo_path is null or (char_length(photo_path) <= 200
        and photo_path ~ ('^' || user_id::text || '/[A-Za-z0-9_-]+\.(jpg|webp)$'))) not valid;
  end if;
end $$;

-- ============================================================
-- 재료 검색 기록 (어떤 레시피부터 추가할지 정하는 데이터)
-- kind = 'ai'    : AI 셰프에 넣은 재료 (api/chef.js가 서버에서 기록)
-- kind = 'empty' : 요리 찾기에서 만들 수 있는 요리가 0건이었던 재료 조합 (방문 통계를 허용한 브라우저만 기록)
-- 누가 검색했는지는 남기지 않고 재료 이름만 저장. 관리자 화면만 읽을 수 있고 180일 지나면 지움
-- ============================================================
create table if not exists public.ingredient_searches (
  id          bigint generated always as identity primary key,
  kind        text not null check (kind in ('ai', 'empty')),
  ingredients text[] not null check (cardinality(ingredients) between 1 and 25 and public.max_text_len(ingredients) <= 40),
  created_at  timestamptz not null default now()
);
create index if not exists ingredient_searches_created_idx on public.ingredient_searches (kind, created_at desc);

alter table public.ingredient_searches enable row level security;

-- 브라우저에서는 '0건 조합'만 넣을 수 있고 읽을 수는 없음 (관리자 API가 secret key로 읽음)
drop policy if exists "ingredient_searches: insert empty" on public.ingredient_searches;
create policy "ingredient_searches: insert empty" on public.ingredient_searches
  for insert to anon, authenticated
  with check (kind = 'empty' and created_at > now() - interval '1 minute');
