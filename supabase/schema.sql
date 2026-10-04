-- 냉장고 퍼먹기 — 즐겨찾기 테이블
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
