-- ============================================================================
-- MIGRASI 5 ROLE PPTI 26 SUPER APP:
-- ('admin', 'bendahara', 'sekretaris', 'kurikulum', 'member')
-- Jalankan script ini di Supabase SQL Editor (aman dijalankan ulang)
-- ============================================================================

-- 1. Perbarui constraint role pada tabel profiles menjadi 5 role
do $$
begin
  alter table public.profiles drop constraint if exists profiles_role_check;
  alter table public.profiles
    add constraint profiles_role_check
    check (role in ('admin', 'bendahara', 'sekretaris', 'kurikulum', 'member'));
exception
  when others then null;
end $$;

-- 2. Fungsi helper pengecekan hak akses per divisi pengurus kelas
create or replace function public.is_super_admin()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role in ('admin', 'bendahara')
  );
$$;

create or replace function public.can_manage_curriculum()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role in ('admin', 'kurikulum')
  );
$$;

create or replace function public.can_manage_class_tasks()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role in ('admin', 'sekretaris')
  );
$$;

-- 3. Pastikan tabel curriculum_notes tersedia & perketat RLS khusus role 'kurikulum' / 'admin'
create table if not exists public.curriculum_notes (
  id uuid default gen_random_uuid() primary key,
  subject_name text not null,
  session_number int check (session_number is null or session_number > 0),
  session_date date,
  title text not null,
  summary text,
  doc_url text not null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

alter table public.curriculum_notes enable row level security;

drop policy if exists "Authenticated members can view curriculum notes" on public.curriculum_notes;
drop policy if exists "Authenticated members can insert curriculum notes" on public.curriculum_notes;
drop policy if exists "Authenticated members can update curriculum notes" on public.curriculum_notes;
drop policy if exists "Authenticated members can delete curriculum notes" on public.curriculum_notes;
drop policy if exists "Curriculum team can insert curriculum notes" on public.curriculum_notes;
drop policy if exists "Curriculum team can update curriculum notes" on public.curriculum_notes;
drop policy if exists "Curriculum team can delete curriculum notes" on public.curriculum_notes;

create policy "Authenticated members can view curriculum notes" on public.curriculum_notes
  for select to authenticated
  using (true);

create policy "Curriculum team can insert curriculum notes" on public.curriculum_notes
  for insert to authenticated
  with check (auth.uid() = created_by and public.can_manage_curriculum());

create policy "Curriculum team can update curriculum notes" on public.curriculum_notes
  for update to authenticated
  using (public.can_manage_curriculum())
  with check (public.can_manage_curriculum());

create policy "Curriculum team can delete curriculum notes" on public.curriculum_notes
  for delete to authenticated
  using (public.can_manage_curriculum());

-- 4. Pastikan tabel class_tasks & task_completions tersedia & perketat RLS:
--    - Tugas 'class': hanya Sekretaris ('sekretaris') & Admin ('admin') yang boleh buat/ubah/hapus
--    - Tugas 'personal': semua pengguna boleh buat/ubah/hapus milik dirinya sendiri
create table if not exists public.class_tasks (
  id uuid default gen_random_uuid() primary key,
  scope text check (scope in ('class', 'personal')) default 'class' not null,
  category text check (category in ('tugas', 'kuis', 'ujian', 'agenda', 'lainnya')) default 'tugas' not null,
  priority text check (priority in ('normal', 'high', 'urgent')) default 'normal' not null,
  subject_name text,
  title text not null,
  description text,
  link_url text,
  due_at timestamp with time zone,
  created_by uuid references public.profiles(id) on delete cascade not null,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

create table if not exists public.task_completions (
  task_id uuid references public.class_tasks(id) on delete cascade not null,
  user_id uuid references public.profiles(id) on delete cascade not null,
  completed_at timestamp with time zone default timezone('utc'::text, now()) not null,
  primary key (task_id, user_id)
);

alter table public.class_tasks enable row level security;
alter table public.task_completions enable row level security;

drop policy if exists "Members can view class and own personal tasks" on public.class_tasks;
drop policy if exists "Members can insert tasks" on public.class_tasks;
drop policy if exists "Members can update class and own personal tasks" on public.class_tasks;
drop policy if exists "Members can delete class and own personal tasks" on public.class_tasks;

create policy "Members can view class and own personal tasks" on public.class_tasks
  for select to authenticated
  using (scope = 'class' or created_by = auth.uid());

create policy "Members can insert tasks" on public.class_tasks
  for insert to authenticated
  with check (
    created_by = auth.uid()
    and (
      scope = 'personal'
      or (scope = 'class' and public.can_manage_class_tasks())
    )
  );

create policy "Members can update class and own personal tasks" on public.class_tasks
  for update to authenticated
  using (
    (scope = 'personal' and created_by = auth.uid())
    or (scope = 'class' and public.can_manage_class_tasks())
  )
  with check (
    (scope = 'personal' and created_by = auth.uid())
    or (scope = 'class' and public.can_manage_class_tasks())
  );

create policy "Members can delete class and own personal tasks" on public.class_tasks
  for delete to authenticated
  using (
    (scope = 'personal' and created_by = auth.uid())
    or (scope = 'class' and public.can_manage_class_tasks())
  );

drop policy if exists "Members can view completions" on public.task_completions;
drop policy if exists "Members can mark own task complete" on public.task_completions;
drop policy if exists "Members can unmark own task complete" on public.task_completions;

create policy "Members can view completions" on public.task_completions
  for select to authenticated
  using (
    user_id = auth.uid()
    or exists (
      select 1 from public.class_tasks t
      where t.id = task_id and t.scope = 'class'
    )
  );

create policy "Members can mark own task complete" on public.task_completions
  for insert to authenticated
  with check (user_id = auth.uid());

create policy "Members can unmark own task complete" on public.task_completions
  for delete to authenticated
  using (user_id = auth.uid());


-- 5. Reactions & Comments pada Catatan Kurikulum dan Tugas & Reminder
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
      select 1 from public.curriculum_notes c where c.id = p_target_id
    )
    when p_target_type = 'task' then exists (
      select 1 from public.class_tasks t
      where t.id = p_target_id and (t.scope = 'class' or t.created_by = auth.uid())
    )
    else false
  end;
$$;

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

drop policy if exists "Members can view reactions" on public.item_reactions;
drop policy if exists "Members can add own reactions" on public.item_reactions;
drop policy if exists "Members can remove own reactions" on public.item_reactions;

create policy "Members can view reactions" on public.item_reactions
  for select to authenticated
  using (public.can_access_engagement_target(target_type, target_id));

create policy "Members can add own reactions" on public.item_reactions
  for insert to authenticated
  with check (auth.uid() = user_id and public.can_access_engagement_target(target_type, target_id));

create policy "Members can remove own reactions" on public.item_reactions
  for delete to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Members can view comments" on public.item_comments;
drop policy if exists "Members can insert comments" on public.item_comments;
drop policy if exists "Authors or admins can delete comments" on public.item_comments;

create policy "Members can view comments" on public.item_comments
  for select to authenticated
  using (public.can_access_engagement_target(target_type, target_id));

create policy "Members can insert comments" on public.item_comments
  for insert to authenticated
  with check (auth.uid() = user_id and public.can_access_engagement_target(target_type, target_id));

create policy "Authors or admins can delete comments" on public.item_comments
  for delete to authenticated
  using (auth.uid() = user_id or public.is_super_admin());
