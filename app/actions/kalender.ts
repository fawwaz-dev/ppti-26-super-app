'use server'

import { revalidatePath } from 'next/cache'
import { requireProfile } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { canManageAcademicCalendar, normalizeCawu } from '@/lib/utils'
import type { AcademicEventType } from '@/lib/types'

export interface AcademicEventInput {
  cawu: number
  title: string
  eventType: AcademicEventType
  startDate: string
  endDate: string
  shift: string
  courseName: string
  lecturerName: string
  notes: string
}

const VALID_EVENT_TYPES: AcademicEventType[] = [
  'milestone',
  'ujian',
  'libur',
  'pengganti',
  'self_learning',
  'kegiatan',
]

function formatCalendarDbError(message: string): string {
  if (
    message.includes('academic_events') &&
    (message.includes('does not exist') || message.includes('schema cache'))
  ) {
    return 'Tabel academic_events belum diaktifkan. Jalankan script supabase/migrations/20261216_academic_calendar_ppti26.sql di Supabase SQL Editor.'
  }
  return message
}

export async function createAcademicEventAction(
  input: AcademicEventInput
): Promise<{ error?: string; success?: string }> {
  const profile = await requireProfile()
  if (!canManageAcademicCalendar(profile.role)) {
    return {
      error:
        'Hanya Sekretaris, Tim Kurikulum, atau Admin yang dapat mengelola Agenda Kalender Pendidikan.',
    }
  }

  const title = (input.title ?? '').trim()
  const startDate = (input.startDate ?? '').trim()
  const endDate = (input.endDate ?? '').trim() || startDate

  if (!title || !startDate) {
    return { error: 'Judul agenda dan tanggal mulai wajib diisi.' }
  }

  if (endDate < startDate) {
    return { error: 'Tanggal selesai tidak boleh sebelum tanggal mulai.' }
  }

  const eventType: AcademicEventType = VALID_EVENT_TYPES.includes(
    input.eventType
  )
    ? input.eventType
    : 'milestone'

  const supabase = await createClient()
  const { error } = await supabase.from('academic_events').insert({
    cawu: normalizeCawu(input.cawu, 2),
    title,
    event_type: eventType,
    start_date: startDate,
    end_date: endDate,
    shift: (input.shift ?? '').trim() || null,
    course_name: (input.courseName ?? '').trim() || null,
    lecturer_name: (input.lecturerName ?? '').trim() || null,
    notes: (input.notes ?? '').trim() || null,
    created_by: profile.id,
  })

  if (error) {
    return {
      error: `Gagal menyimpan agenda pendidikan: ${formatCalendarDbError(error.message)}`,
    }
  }

  revalidatePath('/', 'layout')
  return { success: 'Agenda Kalender Pendidikan PPTI 26 berhasil ditambahkan!' }
}

export async function deleteAcademicEventAction(
  eventId: string
): Promise<{ error?: string; success?: string }> {
  const profile = await requireProfile()
  if (!canManageAcademicCalendar(profile.role)) {
    return {
      error:
        'Hanya Sekretaris, Tim Kurikulum, atau Admin yang dapat menghapus agenda.',
    }
  }

  const supabase = await createClient()
  const { error } = await supabase
    .from('academic_events')
    .delete()
    .eq('id', eventId)

  if (error) {
    return {
      error: `Gagal menghapus agenda: ${formatCalendarDbError(error.message)}`,
    }
  }

  revalidatePath('/', 'layout')
  return { success: 'Agenda pendidikan berhasil dihapus.' }
}
