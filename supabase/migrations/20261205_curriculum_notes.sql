-- ============================================================================
-- MIGRASI MODUL CATATAN KURIKULUM (PPTI 26 SUPER APP)
-- Jalankan script ini di Supabase SQL Editor
-- ============================================================================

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

create index if not exists idx_curriculum_notes_subject
  on public.curriculum_notes (subject_name, session_number desc);

alter table public.curriculum_notes enable row level security;

drop policy if exists "Authenticated members can view curriculum notes" on public.curriculum_notes;
drop policy if exists "Authenticated members can insert curriculum notes" on public.curriculum_notes;
drop policy if exists "Authenticated members can update curriculum notes" on public.curriculum_notes;
drop policy if exists "Authenticated members can delete curriculum notes" on public.curriculum_notes;

-- Seluruh anggota kelas PPTI 26 yang login dapat membaca, menambah, memperbarui, & mengelola catatan kurikulum
create policy "Authenticated members can view curriculum notes" on public.curriculum_notes
  for select to authenticated
  using (true);

create policy "Authenticated members can insert curriculum notes" on public.curriculum_notes
  for insert to authenticated
  with check (auth.uid() = created_by);

create policy "Authenticated members can update curriculum notes" on public.curriculum_notes
  for update to authenticated
  using (true)
  with check (true);

create policy "Authenticated members can delete curriculum notes" on public.curriculum_notes
  for delete to authenticated
  using (true);
