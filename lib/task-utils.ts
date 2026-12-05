import type { TaskCategory, TaskPriority } from './types'

export const TASK_CATEGORY_LABELS: Record<TaskCategory, string> = {
  tugas: 'Tugas',
  kuis: 'Kuis',
  ujian: 'Ujian',
  agenda: 'Agenda',
  lainnya: 'Lainnya',
}

export const TASK_PRIORITY_LABELS: Record<TaskPriority, string> = {
  normal: 'Normal',
  high: 'Penting',
  urgent: 'Mendesak',
}

export interface DeadlineInfo {
  formattedDate: string
  countdownText: string
  urgency: 'overdue' | 'soon' | 'upcoming' | 'normal'
}

export function getDeadlineInfo(
  dueAtIso: string | null | undefined,
  referenceMs: number
): DeadlineInfo | null {
  if (!dueAtIso) return null
  const dueDate = new Date(dueAtIso)
  const dueMs = dueDate.getTime()
  if (Number.isNaN(dueMs)) return null

  const formattedDate = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(dueDate)

  const diffMs = dueMs - referenceMs
  const absMins = Math.floor(Math.abs(diffMs) / 60_000)
  const absHours = Math.floor(absMins / 60)
  const absDays = Math.floor(absHours / 24)

  if (diffMs < 0) {
    let ago = 'baru saja lewat'
    if (absDays >= 1) ago = `terlewat ${absDays} hari`
    else if (absHours >= 1) ago = `terlewat ${absHours} jam`
    else if (absMins >= 1) ago = `terlewat ${absMins} mnt`

    return {
      formattedDate,
      countdownText: ago,
      urgency: 'overdue',
    }
  }

  if (absHours < 24) {
    const remMins = absMins % 60
    const left =
      absHours >= 1
        ? `sisa ${absHours} jam ${remMins} mnt`
        : `sisa ${Math.max(1, absMins)} mnt`

    return {
      formattedDate,
      countdownText: left,
      urgency: 'soon',
    }
  }

  if (absDays <= 3) {
    const remHours = absHours % 24
    return {
      formattedDate,
      countdownText:
        remHours > 0
          ? `${absDays} hari ${remHours} jam lagi`
          : `${absDays} hari lagi`,
      urgency: 'upcoming',
    }
  }

  return {
    formattedDate,
    countdownText: `${absDays} hari lagi`,
    urgency: 'normal',
  }
}

/**
 * Mengonversi ISO timestamp menjadi nilai input <input type="datetime-local" /> (YYYY-MM-DDTHH:mm waktu lokal)
 */
export function getServerNowMs(): number {
  return new Date().getTime()
}

export function isoToLocalDatetimeInput(iso: string | null | undefined): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}
