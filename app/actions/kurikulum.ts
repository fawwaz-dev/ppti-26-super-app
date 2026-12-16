'use server'

import { revalidatePath } from 'next/cache'
import { requireProfile } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { canManageCurriculum, normalizeCawu } from '@/lib/utils'

export interface CurriculumNoteInput {
  cawu: number
  subjectName: string
  sessionNumber: number | null
  sessionDate: string | null
  title: string
  summary: string
  docUrl: string
}

function validateNoteInput(input: CurriculumNoteInput): {
  error?: string
  cleaned?: {
    cawu: number
    subject_name: string
    session_number: number | null
    session_date: string | null
    title: string
    summary: string | null
    doc_url: string
  }
} {
  const cawu = normalizeCawu(input.cawu, 1)
  const subjectName = (input.subjectName ?? '').trim()
  const title = (input.title ?? '').trim()
  const summary = (input.summary ?? '').trim()
  const docUrl = (input.docUrl ?? '').trim()
  const sessionDate = (input.sessionDate ?? '').trim() || null
  const sessionNumber =
    input.sessionNumber !== null &&
    Number.isFinite(input.sessionNumber) &&
    input.sessionNumber > 0
      ? Math.floor(input.sessionNumber)
      : null

  if (!subjectName) {
    return { error: 'Nama mata kuliah wajib diisi.' }
  }

  if (!title) {
    return { error: 'Judul topik pertemuan wajib diisi.' }
  }

  if (!docUrl) {
    return { error: 'Tautan Google Docs / dokumen materi wajib diisi.' }
  }

  try {
    const parsed = new URL(docUrl)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { error: 'Tautan dokumen harus diawali https:// atau http://' }
    }
  } catch {
    return {
      error:
        'Format tautan dokumen tidak valid. Pastikan menyalin URL lengkap (misal https://docs.google.com/...).',
    }
  }

  return {
    cleaned: {
      cawu,
      subject_name: subjectName,
      session_number: sessionNumber,
      session_date: sessionDate,
      title,
      summary: summary || null,
      doc_url: docUrl,
    },
  }
}

function formatDbError(message: string): string {
  if (message.includes('cawu')) {
    return 'Kolom cawu belum diaktifkan. Jalankan script supabase/migrations/20261206_cawu_academic_term.sql di Supabase SQL Editor terlebih dahulu.'
  }
  if (
    message.includes('curriculum_notes') &&
    (message.includes('does not exist') || message.includes('schema cache'))
  ) {
    return 'Tabel curriculum_notes belum dibuat. Jalankan script supabase/migrations/20261205_five_roles_rbac.sql di Supabase SQL Editor terlebih dahulu.'
  }
  return message
}

export async function createCurriculumNoteAction(
  input: CurriculumNoteInput
): Promise<{ error?: string; success?: string }> {
  const profile = await requireProfile()
  if (!canManageCurriculum(profile.role)) {
    return {
      error:
        'Akses ditolak: Hanya Tim Kurikulum atau Admin yang dapat menambahkan Catatan Kurikulum.',
    }
  }

  const validated = validateNoteInput(input)
  if (validated.error || !validated.cleaned) {
    return { error: validated.error }
  }

  const supabase = await createClient()
  const { error } = await supabase.from('curriculum_notes').insert({
    ...validated.cleaned,
    created_by: profile.id,
  })

  if (error) {
    return { error: `Gagal menyimpan catatan: ${formatDbError(error.message)}` }
  }

  revalidatePath('/', 'layout')
  return { success: 'Catatan pertemuan berhasil ditambahkan!' }
}

export async function updateCurriculumNoteAction(
  noteId: string,
  input: CurriculumNoteInput
): Promise<{ error?: string; success?: string }> {
  const profile = await requireProfile()
  if (!canManageCurriculum(profile.role)) {
    return {
      error:
        'Akses ditolak: Hanya Tim Kurikulum atau Admin yang dapat mengubah Catatan Kurikulum.',
    }
  }

  const validated = validateNoteInput(input)
  if (validated.error || !validated.cleaned) {
    return { error: validated.error }
  }

  const supabase = await createClient()
  const { error } = await supabase
    .from('curriculum_notes')
    .update({
      ...validated.cleaned,
      updated_at: new Date().toISOString(),
    })
    .eq('id', noteId)

  if (error) {
    return {
      error: `Gagal memperbarui catatan: ${formatDbError(error.message)}`,
    }
  }

  revalidatePath('/', 'layout')
  return { success: 'Catatan pertemuan berhasil diperbarui.' }
}

export async function deleteCurriculumNoteAction(
  noteId: string
): Promise<{ error?: string; success?: string }> {
  const profile = await requireProfile()
  if (!canManageCurriculum(profile.role)) {
    return {
      error:
        'Akses ditolak: Hanya Tim Kurikulum atau Admin yang dapat menghapus Catatan Kurikulum.',
    }
  }

  const supabase = await createClient()
  const { error } = await supabase
    .from('curriculum_notes')
    .delete()
    .eq('id', noteId)

  if (error) {
    return { error: `Gagal menghapus catatan: ${formatDbError(error.message)}` }
  }

  revalidatePath('/', 'layout')
  return { success: 'Catatan pertemuan berhasil dihapus.' }
}
