-- =========================================================
--  MySNS 데이터베이스 스키마
--  Supabase 대시보드 → SQL Editor → New query 에 전부 붙여넣고 Run (처음 한 번만)
-- =========================================================

-- 1) 프로필: 회원(auth.users) 1명당 1행. 가입하면 아래 트리거가 자동으로 만듭니다
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  username    text not null check (char_length(username) between 1 and 20),
  bio         text not null default '' check (char_length(bio) <= 160),
  created_at  timestamptz not null default now()
);

-- 2) 게시물 (user_id는 로그인한 사람으로 자동 입력)
create table public.posts (
  id          bigint generated always as identity primary key,
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  content     text not null check (char_length(content) between 1 and 500),
  created_at  timestamptz not null default now()
);
create index posts_created_at_idx on public.posts (created_at desc);
create index posts_user_id_idx on public.posts (user_id);

-- 3) 좋아요: 한 사람이 한 게시물에 한 번만
create table public.likes (
  post_id     bigint not null references public.posts (id) on delete cascade,
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (post_id, user_id)
);
create index likes_user_id_idx on public.likes (user_id);

-- 4) 회원가입 시 프로필 자동 생성 (가입 폼의 닉네임 → raw_user_meta_data.username)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, username)
  values (
    new.id,
    left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'username'), ''), split_part(new.email, '@', 1)), 20)
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 5) 행 수준 보안(RLS): 브라우저에 공개된 키로 접근해도 규칙대로만 읽고 쓸 수 있게
alter table public.profiles enable row level security;
alter table public.posts    enable row level security;
alter table public.likes    enable row level security;

create policy "로그인 사용자는 프로필 조회" on public.profiles
  for select to authenticated using (true);
create policy "본인 프로필만 수정" on public.profiles
  for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

create policy "로그인 사용자는 게시물 조회" on public.posts
  for select to authenticated using (true);
create policy "본인 이름으로만 작성" on public.posts
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "본인 게시물만 삭제" on public.posts
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy "로그인 사용자는 좋아요 조회" on public.likes
  for select to authenticated using (true);
create policy "본인 좋아요만 추가" on public.likes
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "본인 좋아요만 취소" on public.likes
  for delete to authenticated using ((select auth.uid()) = user_id);

-- 6) API 접근 권한 (실제 허용 범위는 위 RLS 정책이 결정)
grant select, update on public.profiles to authenticated;
grant select, insert, delete on public.posts to authenticated;
grant select, insert, delete on public.likes to authenticated;
