-- 냉장고 퍼먹기: 즐겨찾기 + 사용자 레시피(모두의 레시피) 테이블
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
