-- ============================================================================
-- MIGRASI MODUL TUGAS & REMINDER (PPTI 26 SUPER APP)
-- Jalankan script ini di Supabase SQL Editor
-- ============================================================================

-- 1. Tabel Tugas Kelas Bersama & To-Do Pribadi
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

create index if not exists idx_class_tasks_due_at
  on public.class_tasks (due_at asc nulls last, created_at desc);

-- 2. Tabel Ceklis Penyelesaian Tugas per Individu Mahasiswa
create table if not exists public.task_completions (
  task_id uuid references public.class_tasks(id) on delete cascade not null,
  user_id uuid references public.profiles(id) on delete cascade not null,
  completed_at timestamp with time zone default timezone('utc'::text, now()) not null,
  primary key (task_id, user_id)
);

alter table public.class_tasks enable row level security;
alter table public.task_completions enable row level security;

-- Kebijakan RLS untuk class_tasks:
-- Tugas 'class' terlihat & dapat dikelola bersama anggota PPTI 26; Tugas 'personal' 100% privat milik pembuatnya
drop policy if exists "Members can view class and own personal tasks" on public.class_tasks;
drop policy if exists "Members can insert tasks" on public.class_tasks;
drop policy if exists "Members can update class and own personal tasks" on public.class_tasks;
drop policy if exists "Members can delete class and own personal tasks" on public.class_tasks;

create policy "Members can view class and own personal tasks" on public.class_tasks
  for select to authenticated
  using (scope = 'class' or created_by = auth.uid());

create policy "Members can insert tasks" on public.class_tasks
  for insert to authenticated
  with check (created_by = auth.uid());

create policy "Members can update class and own personal tasks" on public.class_tasks
  for update to authenticated
  using (scope = 'class' or created_by = auth.uid())
  with check (scope = 'class' or created_by = auth.uid());

create policy "Members can delete class and own personal tasks" on public.class_tasks
  for delete to authenticated
  using (scope = 'class' or created_by = auth.uid());

-- Kebijakan RLS untuk task_completions:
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
