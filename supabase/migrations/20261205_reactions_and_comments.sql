-- ============================================================================
-- MIGRASI FITUR REACTION & KOMENTAR (CATATAN KURIKULUM & TUGAS REMINDER)
-- Jalankan script ini di Supabase SQL Editor (aman dijalankan ulang)
-- ============================================================================

-- 1. Helper fungsi cek akses target diskusi (Catatan Kurikulum & Tugas)
create or replace function public.can_access_engagement_target(
  p_target_type text,
  p_target_id uuid
)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select case
    when p_target_type = 'curriculum' then exists (
      select 1 from public.curriculum_notes c
      where c.id = p_target_id
    )
    when p_target_type = 'task' then exists (
      select 1 from public.class_tasks t
      where t.id = p_target_id
        and (t.scope = 'class' or t.created_by = auth.uid())
    )
    else false
  end;
$$;

-- 2. Tabel Reactions (Emoji ala GitHub Discussions)
create table if not exists public.item_reactions (
  id uuid default gen_random_uuid() primary key,
  target_type text check (target_type in ('curriculum', 'task')) not null,
  target_id uuid not null,
  user_id uuid references public.profiles(id) on delete cascade not null,
  emoji text not null,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  unique (target_type, target_id, user_id, emoji)
);

create index if not exists idx_item_reactions_target
  on public.item_reactions (target_type, target_id);

-- 3. Tabel Komentar / Diskusi
create table if not exists public.item_comments (
  id uuid default gen_random_uuid() primary key,
  target_type text check (target_type in ('curriculum', 'task')) not null,
  target_id uuid not null,
  user_id uuid references public.profiles(id) on delete cascade not null,
  content text not null check (char_length(trim(content)) > 0),
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

create index if not exists idx_item_comments_target
  on public.item_comments (target_type, target_id, created_at asc);

alter table public.item_reactions enable row level security;
alter table public.item_comments enable row level security;

-- Kebijakan RLS untuk item_reactions
drop policy if exists "Members can view reactions" on public.item_reactions;
drop policy if exists "Members can add own reactions" on public.item_reactions;
drop policy if exists "Members can remove own reactions" on public.item_reactions;

create policy "Members can view reactions" on public.item_reactions
  for select to authenticated
  using (public.can_access_engagement_target(target_type, target_id));

create policy "Members can add own reactions" on public.item_reactions
  for insert to authenticated
  with check (
    auth.uid() = user_id
    and public.can_access_engagement_target(target_type, target_id)
  );

create policy "Members can remove own reactions" on public.item_reactions
  for delete to authenticated
  using (auth.uid() = user_id);

-- Kebijakan RLS untuk item_comments
drop policy if exists "Members can view comments" on public.item_comments;
drop policy if exists "Members can insert comments" on public.item_comments;
drop policy if exists "Authors or admins can delete comments" on public.item_comments;

create policy "Members can view comments" on public.item_comments
  for select to authenticated
  using (public.can_access_engagement_target(target_type, target_id));

create policy "Members can insert comments" on public.item_comments
  for insert to authenticated
  with check (
    auth.uid() = user_id
    and public.can_access_engagement_target(target_type, target_id)
  );

create policy "Authors or admins can delete comments" on public.item_comments
  for delete to authenticated
  using (auth.uid() = user_id or public.is_super_admin());
