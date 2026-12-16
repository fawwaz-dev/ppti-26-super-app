-- ============================================================================
-- MIGRASI KALENDER PENDIDIKAN PPTI 26 (AGENDA AKADEMIK, UJIAN, LIBUR, PENGGANTI)
-- Jalankan script ini di Supabase SQL Editor (aman dijalankan ulang)
-- ============================================================================

create or replace function public.can_manage_academic_calendar()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role in ('admin', 'sekretaris', 'kurikulum')
  );
$$;

create table if not exists public.academic_events (
  id uuid default gen_random_uuid() primary key,
  cawu int not null default 2 check (cawu between 1 and 8),
  title text not null,
  event_type text check (event_type in ('milestone', 'ujian', 'libur', 'pengganti', 'self_learning', 'kegiatan')) default 'milestone' not null,
  start_date date not null,
  end_date date not null,
  shift text,
  course_name text,
  lecturer_name text,
  notes text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

create index if not exists idx_academic_events_dates
  on public.academic_events (start_date asc, end_date asc);

alter table public.academic_events enable row level security;

drop policy if exists "Authenticated members can view academic events" on public.academic_events;
drop policy if exists "Academic officers can manage academic events" on public.academic_events;

create policy "Authenticated members can view academic events" on public.academic_events
  for select to authenticated
  using (true);

create policy "Academic officers can manage academic events" on public.academic_events
  for all to authenticated
  using (public.can_manage_academic_calendar())
  with check (public.can_manage_academic_calendar());
