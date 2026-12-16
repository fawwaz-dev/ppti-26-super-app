-- ============================================================================
-- HARDENING KEAMANAN STORAGE BUCKET ('kas-proofs')
-- Mencegah pihak luar (anon / belum login) melakukan directory listing isi bucket,
-- sementara link gambar bukti yang sudah tersimpan tetap tampil lancar di aplikasi.
-- ============================================================================

drop policy if exists "Public can view kas proofs images" on storage.objects;

drop policy if exists "Authenticated users can view kas proofs" on storage.objects;
create policy "Authenticated users can view kas proofs" on storage.objects
  for select to authenticated
  using (bucket_id = 'kas-proofs');
