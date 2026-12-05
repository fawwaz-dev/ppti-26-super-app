import type { SupabaseClient } from '@supabase/supabase-js'

export type CalendarEventKind = 'task' | 'curriculum' | 'kas'

export interface CalendarEventItem {
  id: string
  dateKey: string // YYYY-MM-DD (Asia/Jakarta / local calendar date)
  kind: CalendarEventKind
  title: string
  subtitle?: string
  href: string
  isNew?: boolean
  isCompleted?: boolean
  isOverdue?: boolean
}

/**
 * Mengonversi ISO timestamp atau string YYYY-MM-DD menjadi kunci tanggal YYYY-MM-DD (WIB / Asia/Jakarta)
 */
export function toWibDateKey(dateInput: string | null | undefined): string | null {
  if (!dateInput) return null
  const trimmed = dateInput.trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed
  }
  const parsed = new Date(trimmed)
  if (Number.isNaN(parsed.getTime())) return null

  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(parsed)

  const y = parts.find((p) => p.type === 'year')?.value
  const m = parts.find((p) => p.type === 'month')?.value
  const d = parts.find((p) => p.type === 'day')?.value
  if (!y || !m || !d) return null
  return `${y}-${m}-${d}`
}

/**
 * Mengambil seluruh titik jadwal (Deadline Tugas, Catatan Kurikulum, & Jatuh Tempo Kas)
 * secara paralel untuk ditampilkan pada kalender masing-masing halaman.
 */
export async function loadCalendarEvents(
  supabase: SupabaseClient,
  currentUserId: string,
  nowMs: number
): Promise<CalendarEventItem[]> {
  const [
    { data: tasksData },
    { data: myCompletions },
    { data: notesData },
    { data: periodsData },
  ] = await Promise.all([
    supabase
      .from('class_tasks')
      .select('id, title, subject_name, category, scope, due_at')
      .not('due_at', 'is', null),
    supabase
      .from('task_completions')
      .select('task_id')
      .eq('user_id', currentUserId),
    supabase
      .from('curriculum_notes')
      .select('id, title, subject_name, session_number, session_date, created_at'),
    supabase
      .from('billing_periods')
      .select('id, name, amount, due_date, is_active')
      .not('due_date', 'is', null),
  ])

  const completedTaskIds = new Set(
    ((myCompletions ?? []) as { task_id: string }[]).map((c) => c.task_id)
  )

  const events: CalendarEventItem[] = []
  const threeDaysMs = 3 * 86_400_000

  // 1. Deadline Tugas / Kuis / Ujian / Agenda
  for (const t of (tasksData ?? []) as {
    id: string
    title: string
    subject_name: string | null
    category: string
    scope: string
    due_at: string | null
  }[]) {
    const dateKey = toWibDateKey(t.due_at)
    if (!dateKey) continue
    const isCompleted = completedTaskIds.has(t.id)
    const dueMs = t.due_at ? new Date(t.due_at).getTime() : nowMs
    const isOverdue = !isCompleted && dueMs < nowMs

    events.push({
      id: `task-${t.id}`,
      dateKey,
      kind: 'task',
      title: t.title,
      subtitle: t.subject_name
        ? `${t.subject_name} • ${t.scope === 'personal' ? 'Pribadi' : 'Kelas'}`
        : t.scope === 'personal'
          ? 'To-Do Pribadi'
          : 'Tugas Kelas',
      href: '/tugas',
      isCompleted,
      isOverdue,
    })
  }

  // 2. Catatan Kurikulum (menggunakan session_date atau tanggal dibuat)
  for (const n of (notesData ?? []) as {
    id: string
    title: string
    subject_name: string
    session_number: number | null
    session_date: string | null
    created_at: string
  }[]) {
    const dateKey = toWibDateKey(n.session_date || n.created_at)
    if (!dateKey) continue
    const createdMs = new Date(n.created_at).getTime()
    const isNew =
      !Number.isNaN(createdMs) &&
      nowMs - createdMs >= -86_400_000 &&
      nowMs - createdMs <= threeDaysMs

    events.push({
      id: `note-${n.id}`,
      dateKey,
      kind: 'curriculum',
      title: n.title,
      subtitle: n.session_number
        ? `${n.subject_name} • Pertemuan ${n.session_number}`
        : n.subject_name,
      href: '/kurikulum',
      isNew,
    })
  }

  // 3. Jatuh Tempo Periode Kas Rutin
  for (const p of (periodsData ?? []) as {
    id: string
    name: string
    amount: number
    due_date: string | null
    is_active: boolean
  }[]) {
    const dateKey = toWibDateKey(p.due_date)
    if (!dateKey) continue

    events.push({
      id: `kas-${p.id}`,
      dateKey,
      kind: 'kas',
      title: p.name,
      subtitle: p.is_active ? 'Jatuh Tempo Kas Aktif' : 'Periode Kas Ditutup',
      href: '/iuran',
      isCompleted: !p.is_active,
    })
  }

  return events
}
