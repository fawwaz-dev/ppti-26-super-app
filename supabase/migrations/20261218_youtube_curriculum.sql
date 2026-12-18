-- ============================================================================
-- MIGRASI VIDEO YOUTUBE PENDAMPING PADA CATATAN KURIKULUM (PPTI 26)
-- Jalankan script ini di Supabase SQL Editor (aman dijalankan ulang)
-- ============================================================================

alter table public.curriculum_notes
  add column if not exists video_url text;
