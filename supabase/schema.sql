-- 냉장고 퍼먹기: 즐겨찾기 + 사용자 레시피(모두의 레시피) + 추천 · 후기 테이블
-- Supabase 대시보드 → SQL Editor → New query 에 전체를 붙여넣고 Run 하세요.
-- 여러 번 실행해도 안전합니다.

create table if not exists public.favorites (
  id          bigint generated always as identity primary key,
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  recipe_id   text not null,                       -- web/js/data.js 의 RECIPES[].id
  recipe_name text not null,                       -- 사람이 읽기 쉽게 같이 저장
  servings    int  not null default 1 check (servings between 1 and 10),
  ingredients text[] not null default '{}',        -- 즐겨찾기할 때 고른 재료 id 목록
  created_at  timestamptz not null default now(),
  unique (user_id, recipe_id)                      -- 같은 요리는 한 번만
);

create index if not exists favorites_user_created_idx
  on public.favorites (user_id, created_at desc);

-- 행 단위 보안(RLS): 로그인한 본인의 즐겨찾기만 보고 · 추가하고 · 고치고 · 지울 수 있음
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
-- 사용자 레시피 (모두의 레시피)
-- 기본 레시피(web/js/data.js)와 따로 보관합니다.
-- 누구나(비로그인 포함) 볼 수 있고, 쓰기 · 고치기 · 지우기는 만든 사람만 가능합니다.
-- 즐겨찾기에는 recipe_id = 'u:<이 테이블의 id>' 로 저장됩니다.
-- ============================================================

create extension if not exists pgcrypto;

create table if not exists public.user_recipes (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  author_name   text not null check (char_length(author_name) between 1 and 20),   -- 화면에 보이는 닉네임 (이메일은 공개하지 않음)
  name          text not null check (char_length(name) between 1 and 40),
  cuisine       text not null check (cuisine in ('korean', 'western', 'chinese', 'japanese')),
  minutes       int  not null check (minutes between 1 and 240),
  level         int  not null check (level between 1 and 3),                      -- 1 쉬움 · 2 보통 · 3 어려움
  tools         text[] not null check (cardinality(tools) between 1 and 4
                                       and tools <@ array['pan', 'pot', 'micro', 'none']),
  base_servings int  not null default 1 check (base_servings between 1 and 10),   -- 재료 양을 몇 인분 기준으로 적었는지
  kcal          int  check (kcal between 0 and 5000),                             -- 1인분 칼로리 (선택)
  items         jsonb not null check (jsonb_typeof(items) = 'array'
                                      and jsonb_array_length(items) between 1 and 30),
                -- [{ "name": "돼지고기", "ing": "pork"|null, "qty": 1.5, "unit": "줌", "opt": false }]
  steps         text[] not null check (cardinality(steps) between 1 and 20),
  tip           text check (char_length(tip) <= 300),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index if not exists user_recipes_created_idx on public.user_recipes (created_at desc);
create index if not exists user_recipes_user_idx on public.user_recipes (user_id, created_at desc);

-- 고칠 때마다 updated_at 갱신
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
-- 추천(좋아요) · 따라 만들기 후기
-- 기본 레시피('kimchi-fried-rice')와 사용자 레시피('u:<uuid>') 모두에 쓸 수 있도록 recipe_id는 글자로 저장합니다.
-- 누구나 볼 수 있고, 추천 · 후기 쓰기와 지우기는 로그인한 본인만 가능합니다.
-- ============================================================

create table if not exists public.recipe_likes (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  recipe_id  text not null check (char_length(recipe_id) between 1 and 80),
  created_at timestamptz not null default now(),
  primary key (user_id, recipe_id)                 -- 한 사람이 한 요리에 한 번만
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

-- 요리별 추천 수 (전체 · 최근 7일)
create or replace view public.recipe_like_counts with (security_invoker = on) as
  select recipe_id,
         count(*)::int as likes,
         (count(*) filter (where created_at > now() - interval '7 days'))::int as week_likes
  from public.recipe_likes
  group by recipe_id;

-- 이달의 자취 셰프: 이번 달에 자기 레시피가 받은 추천 수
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
  photo_path  text check (photo_path is null or char_length(photo_path) <= 200),   -- review-photos 버킷 안의 경로
  created_at  timestamptz not null default now()
);

create index if not exists recipe_reviews_recipe_idx on public.recipe_reviews (recipe_id, created_at desc);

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

-- 후기 사진: 공개 버킷 (2MB 이하 JPEG/WebP). 올리기 · 지우기는 자기 폴더(<user_id>/…)에만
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
-- 회원 프로필 (이름 · 닉네임 · 아이디)
-- 회원가입 폼이 보낸 값(raw_user_meta_data)으로 트리거가 자동으로 만듭니다.
-- 이름 · 아이디는 본인만 볼 수 있고, 아이디로 이메일을 찾는 함수는 서버(secret key)만 부를 수 있습니다.
-- 형식 규칙은 web/js/auth.js의 RULES와 같게 유지하세요.
-- ============================================================

-- 아이디 · 닉네임으로 쓸 수 없는 말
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
  agreed_at  timestamptz not null default now(),   -- 필수 약관(만 14세 이상, 개인정보 수집 · 이용)에 동의한 시각
  created_at timestamptz not null default now()
);

create unique index if not exists profiles_username_key on public.profiles (username);
create unique index if not exists profiles_nickname_key on public.profiles (lower(nickname));

alter table public.profiles enable row level security;

drop policy if exists "profiles: select own" on public.profiles;
create policy "profiles: select own" on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id);

-- 예전에 가입해 프로필이 없는 회원이 직접 채울 때
drop policy if exists "profiles: insert own" on public.profiles;
create policy "profiles: insert own" on public.profiles
  for insert to authenticated
  with check ((select auth.uid()) = id);

drop policy if exists "profiles: update own" on public.profiles;
create policy "profiles: update own" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- 아이디는 가입 후 바꿀 수 없음 (이름 · 닉네임만 수정 가능)
revoke update on public.profiles from anon, authenticated;
grant update (nickname, full_name) on public.profiles to authenticated;

-- 가입할 때 프로필 만들기. 아이디가 함께 온 가입(이 사이트의 회원가입 폼)만 처리
-- 형식이 틀리거나 아이디 · 닉네임이 겹치면 가입 자체가 실패합니다. (화면에서 미리 확인함)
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

-- 회원가입 화면의 중복 확인: { "username": 쓸 수 있으면 true, "nickname": … }
-- 값이 null이면 그 항목은 true. 내 닉네임은 나에게 "쓸 수 있음"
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

-- 아이디로 로그인: 아이디 → 이메일. 서버(api/login.js, secret key)만 부를 수 있음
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
-- 재료 시세 (재료비 계산용)
-- 매일 서버(api/prices.js, Vercel Cron)가 KAMIS 소매가격을 받아 100g(100ml)당 가격으로 저장합니다.
-- 누구나 읽을 수 있고, 쓰기는 서버(secret key)만 할 수 있습니다. (쓰기 정책 없음)
-- 여기에 없는 재료는 web/js/prices.js의 BASE_PRICE(기준 가격)를 씁니다.
-- ============================================================
create table if not exists public.ingredient_prices (
  ing_id      text primary key check (char_length(ing_id) between 1 and 40),   -- web/js/data.js 의 재료 id
  won_per_100 numeric not null check (won_per_100 >= 0 and won_per_100 < 1000000),
  source      text not null default 'kamis',
  item        text,                                                            -- KAMIS 품목 · 품종 · 단위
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
-- 1) 사칭 방지: 레시피 · 후기의 작성자 이름은 브라우저가 보낸 값 대신 회원 프로필 닉네임으로 저장
-- 2) 크기 제한: API로 직접 큰 값을 넣어 DB를 채우지 못하게
-- 기존 행은 다시 검사하지 않음(NOT VALID). 새로 쓰거나 고치는 행부터 적용됩니다.
-- ============================================================

-- 1) 작성자 이름 = 프로필 닉네임 (프로필이 없으면 저장 거절 → 화면에서 회원 정보 완성 창이 뜸)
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

-- 닉네임을 바꾸면 그동안 쓴 레시피 · 후기의 작성자 이름도 함께 바뀜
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

-- 2) 크기 제한
-- 배열 안에서 가장 긴 글자 수 (check 제약에서 쓰려고 immutable)
create or replace function public.max_text_len(a text[])
returns int language sql immutable set search_path = '' as $$
  select coalesce(max(char_length(x)), 0) from unnest(a) as x
$$;

alter table public.user_recipes drop constraint if exists user_recipes_items_size;
alter table public.user_recipes add constraint user_recipes_items_size
  check (octet_length(items::text) <= 20000) not valid;                 -- 재료 30개를 넉넉히 담는 크기

alter table public.user_recipes drop constraint if exists user_recipes_step_len;
alter table public.user_recipes add constraint user_recipes_step_len
  check (public.max_text_len(steps) <= 300) not valid;                  -- 단계 하나 300자 (화면은 200자)

alter table public.favorites drop constraint if exists favorites_sizes;
alter table public.favorites add constraint favorites_sizes
  check (char_length(recipe_id) <= 80
         and char_length(recipe_name) <= 80
         and cardinality(ingredients) <= 300
         and public.max_text_len(ingredients) <= 40) not valid;

-- ============================================================
-- AI 셰프 사용량 (하루 횟수 제한)
-- key: 'site'(사이트 전체), 'user:<회원 id>', 'ip:<IP 해시>'  ← IP는 원래 주소 대신 해시로만 저장
-- 서버(api/chef.js, secret key)만 읽고 쓸 수 있습니다. (정책 없음 + 함수는 service_role만)
-- 날짜는 한국 시간 기준, 7일 지난 기록은 자동으로 지움
-- ============================================================
create table if not exists public.ai_usage (
  day   date not null,
  key   text not null check (char_length(key) between 1 and 80),
  count int  not null default 0 check (count >= 0),
  primary key (day, key)
);

alter table public.ai_usage enable row level security;

-- 한 번 쓰기: 사이트 전체 · 개인 한도를 확인하고 둘 다 1씩 올림
-- → { ok, used, limit } 또는 { ok: false, reason: 'site' | 'self', used, limit }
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

-- AI 호출이 실패하면 쓴 횟수를 돌려줌
create or replace function public.ai_refund(p_key text)
returns void language sql security definer set search_path = '' as $$
  update public.ai_usage set count = greatest(count - 1, 0)
  where day = (now() at time zone 'Asia/Seoul')::date and key in ('site', p_key)
$$;

-- 오늘 쓴 횟수 (화면에 "남은 횟수"를 보여줄 때)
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
-- 요리 도장판 기록 (계정에 저장해 기기 · 브라우저가 바뀌어도 유지)
-- ============================================================
create table if not exists public.cook_logs (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id         text not null check (char_length(id) between 1 and 64),   -- 브라우저가 만든 기록 id (중복 업로드 방지)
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
-- 관리자 (/admin)
-- 관리자 목록과 관리 기록은 서버(api/admin.js, secret key)만 읽고 씁니다. 브라우저에서는 볼 수 없어요(RLS, 정책 없음).
-- 관리자 지정: 아래 이메일을 내 계정 이메일로 바꿔 한 번 실행
--   insert into public.admins (user_id) select id from auth.users where email = 'me@example.com' on conflict do nothing;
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
  target     text check (char_length(target) <= 200),     -- 사람이 읽을 대상 이름 (닉네임, 레시피 이름 등)
  created_at timestamptz not null default now()
);
create index if not exists admin_logs_created_idx on public.admin_logs (created_at desc);
alter table public.admin_logs enable row level security;

-- 모두의 레시피 숨기기: 숨긴 레시피는 쓴 사람만 볼 수 있음
alter table public.user_recipes add column if not exists hidden boolean not null default false;

drop policy if exists "user_recipes: read all" on public.user_recipes;
create policy "user_recipes: read all" on public.user_recipes
  for select to anon, authenticated
  using (not hidden or (select auth.uid()) = user_id);

-- 숨김 여부는 관리자(서버)만 바꿀 수 있음. 쓴 사람이 고치거나 새로 올려도 그대로 유지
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
