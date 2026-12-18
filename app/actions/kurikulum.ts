'use server'

import { revalidatePath } from 'next/cache'
import { requireProfile } from '@/lib/auth'
import { extractYoutubeEmbedUrl } from '@/lib/docs-embed'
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
  videoUrl?: string
}

function validateHttpUrl(urlStr: string, label: string): string | null {
  try {
    const parsed = new URL(urlStr)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return `${label} harus diawali https:// atau http://`
    }
    return null
  } catch {
    return `Format ${label.toLowerCase()} tidak valid. Pastikan menyalin URL lengkap.`
  }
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
    video_url: string | null
  }
} {
  const cawu = normalizeCawu(input.cawu, 1)
  const subjectName = (input.subjectName ?? '').trim()
  const title = (input.title ?? '').trim()
  const summary = (input.summary ?? '').trim()
  let docUrl = (input.docUrl ?? '').trim()
  let videoUrl = (input.videoUrl ?? '').trim()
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

  // Izinkan mengisi salah satu atau keduanya (Google Docs dan/atau YouTube)
  if (!docUrl && !videoUrl) {
    return {
      error:
        'Isi minimal satu tautan: Tautan Google Docs/Materi atau Tautan Video YouTube.',
    }
  }

  // Jika pengguna hanya mengisi kolom YouTube tanpa Google Docs, jadikan doc_url utama
  // sehingga tetap kompatibel penuh bahkan jika kolom video_url belum dimigrasikan
  if (!docUrl && videoUrl) {
    docUrl = videoUrl
    videoUrl = ''
  }

  const docUrlErr = validateHttpUrl(docUrl, 'Tautan materi')
  if (docUrlErr) return { error: docUrlErr }

  if (videoUrl) {
    const vidUrlErr = validateHttpUrl(videoUrl, 'Tautan YouTube')
    if (vidUrlErr) return { error: vidUrlErr }
    if (!extractYoutubeEmbedUrl(videoUrl)) {
      return {
        error:
          'Tautan video pendamping harus berupa URL YouTube yang valid (youtube.com atau youtu.be).',
      }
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
      video_url: videoUrl || null,
    },
  }
}

function formatDbError(message: string): string {
  if (message.includes('video_url')) {
    return 'Kolom video_url belum diaktifkan. Jalankan script supabase/migrations/20261218_youtube_curriculum.sql di Supabase SQL Editor (atau tempel link YouTube langsung di kolom Tautan Materi).'
  }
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
  const { video_url, ...baseCleaned } = validated.cleaned

  const insertPayload = video_url
    ? { ...baseCleaned, video_url, created_by: profile.id }
    : { ...baseCleaned, created_by: profile.id }

  const { error } = await supabase.from('curriculum_notes').insert(insertPayload)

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
  const { video_url, ...baseCleaned } = validated.cleaned

  // Pertama coba update beserta video_url; jika kolom video_url belum dimigrasikan dan video_url kosong, fallback tanpa video_url
  let { error } = await supabase
    .from('curriculum_notes')
    .update({
      ...baseCleaned,
      video_url,
      updated_at: new Date().toISOString(),
    })
    .eq('id', noteId)

  if (error && error.message.includes('video_url') && !video_url) {
    const retry = await supabase
      .from('curriculum_notes')
      .update({
        ...baseCleaned,
        updated_at: new Date().toISOString(),
      })
      .eq('id', noteId)
    error = retry.error
  }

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
