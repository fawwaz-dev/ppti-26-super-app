-- ============================================================================
-- MIGRASI PEMBAGIAN CAWU (CATURWULAN 1 - 8) PPTI 26 SUPER APP
-- Jalankan script ini di Supabase SQL Editor (aman dijalankan ulang)
-- ============================================================================

-- 1. Pengaturan 'Cawu Aktif Saat Ini' pada class_settings
alter table public.class_settings
  add column if not exists active_cawu int not null default 1;

do $$
begin
  alter table public.class_settings drop constraint if exists class_settings_active_cawu_check;
  alter table public.class_settings
    add constraint class_settings_active_cawu_check
    check (active_cawu between 1 and 8);
exception
  when others then null;
end $$;

-- 2. Kolom cawu (1 - 8) pada curriculum_notes
alter table public.curriculum_notes
  add column if not exists cawu int not null default 1;

do $$
begin
  alter table public.curriculum_notes drop constraint if exists curriculum_notes_cawu_check;
  alter table public.curriculum_notes
    add constraint curriculum_notes_cawu_check
    check (cawu between 1 and 8);
exception
  when others then null;
end $$;

create index if not exists idx_curriculum_notes_cawu_subject
  on public.curriculum_notes (cawu, subject_name, session_number desc);

-- 3. Kolom cawu (1 - 8, opsional untuk To-Do pribadi) pada class_tasks
alter table public.class_tasks
  add column if not exists cawu int default 1;

do $$
begin
  alter table public.class_tasks drop constraint if exists class_tasks_cawu_check;
  alter table public.class_tasks
    add constraint class_tasks_cawu_check
    check (cawu is null or (cawu between 1 and 8));
exception
  when others then null;
end $$;

create index if not exists idx_class_tasks_cawu_due
  on public.class_tasks (cawu, due_at asc nulls last);
