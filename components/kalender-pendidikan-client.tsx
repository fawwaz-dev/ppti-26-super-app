'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Download,
  Trash2,
  Loader2,
  GraduationCap,
  Calendar as CalendarIcon,
  Clock,
  Users,
  BookOpen,
  ListTodo,
  Sparkles,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  createAcademicEventAction,
  deleteAcademicEventAction,
} from '@/app/actions/kalender'
import type { CalendarEventItem } from '@/lib/calendar-events'
import {
  getPpti26SessionsForDate,
  getShiftTimeLabel,
  PPTI26_BUILTIN_ACADEMIC_EVENTS,
  PPTI26_END_DATE,
  PPTI26_OFFICIAL_SUBJECTS,
  PPTI26_PERIOD_LABEL,
  PPTI26_SCHEDULE,
  PPTI26_SEMESTER_LABEL,
  PPTI26_SHIFT_TIMES,
  PPTI26_START_DATE,
  type Ppti26ScheduleSession,
} from '@/lib/ppti26-schedule'
import type { AcademicEvent, AcademicEventType } from '@/lib/types'
import { CAWU_LIST, cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'

const WEEKDAYS_ID = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min']
const FULL_DAYS: {
  dayOfWeek: 1 | 2 | 3 | 4 | 5
  name: 'Senin' | 'Selasa' | 'Rabu' | 'Kamis' | 'Jumat'
}[] = [
  { dayOfWeek: 1, name: 'Senin' },
  { dayOfWeek: 2, name: 'Selasa' },
  { dayOfWeek: 3, name: 'Rabu' },
  { dayOfWeek: 4, name: 'Kamis' },
  { dayOfWeek: 5, name: 'Jumat' },
]

const MONTHS_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
]

const EVENT_TYPE_LABELS: Record<AcademicEventType, string> = {
  milestone: 'Milestone Akademik',
  ujian: 'Ujian (UTS / UAS / Evaluasi)',
  libur: 'Libur Perkuliahan',
  pengganti: 'Kelas Pengganti (KP)',
  self_learning: 'Self Learning (SL) / Mandiri',
  kegiatan: 'Kegiatan PPTI',
}

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function formatReadableFullDate(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number)
  if (!y || !m || !d) return dateKey
  const dateObj = new Date(Date.UTC(y, m - 1, d))
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'UTC',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(dateObj)
}

interface KalenderPendidikanClientProps {
  todayKey: string
  activeCawu: number
  canManage: boolean
  academicEvents: AcademicEvent[]
  crossModuleEvents: CalendarEventItem[]
}

export function KalenderPendidikanClient({
  todayKey,
  activeCawu,
  canManage,
  academicEvents,
  crossModuleEvents,
}: KalenderPendidikanClientProps) {
  const initialParts = todayKey.split('-').map(Number)
  const [viewYear, setViewYear] = useState<number>(initialParts[0] || 2026)
  const [viewMonth, setViewMonth] = useState<number>(
    (initialParts[1] || 12) - 1
  )
  const [selectedDate, setSelectedDate] = useState<string>(todayKey)

  // Modal Tambah Agenda Pendidikan
  const [addOpen, setAddOpen] = useState(false)
  const [formCawu, setFormCawu] = useState<string>(
    String(Math.max(2, activeCawu))
  )
  const [eventType, setEventType] = useState<AcademicEventType>('ujian')
  const [title, setTitle] = useState('')
  const [startDate, setStartDate] = useState(todayKey)
  const [endDate, setEndDate] = useState(todayKey)
  const [shift, setShift] = useState('')
  const [courseName, setCourseName] = useState('')
  const [lecturerName, setLecturerName] = useState('')
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  const allAcademicEvents = useMemo(
    () => [...PPTI26_BUILTIN_ACADEMIC_EVENTS, ...academicEvents],
    [academicEvents]
  )

  const crossByDate = useMemo(() => {
    const map = new Map<string, CalendarEventItem[]>()
    for (const ev of crossModuleEvents) {
      if (!map.has(ev.dateKey)) map.set(ev.dateKey, [])
      map.get(ev.dateKey)!.push(ev)
    }
    return map
  }, [crossModuleEvents])

  function getAcademicEventsOnDate(dateKey: string): AcademicEvent[] {
    return allAcademicEvents.filter(
      (ev) => dateKey >= ev.start_date && dateKey <= ev.end_date
    )
  }

  function isHolidayDate(dateKey: string): boolean {
    return allAcademicEvents.some(
      (ev) =>
        ev.event_type === 'libur' &&
        dateKey >= ev.start_date &&
        dateKey <= ev.end_date
    )
  }

  const calendarCells = useMemo(() => {
    const firstDayDate = new Date(Date.UTC(viewYear, viewMonth, 1))
    const startOffset = (firstDayDate.getUTCDay() + 6) % 7
    const daysInMonth = new Date(
      Date.UTC(viewYear, viewMonth + 1, 0)
    ).getUTCDate()

    const cells: { day: number | null; dateKey: string | null }[] = []
    for (let i = 0; i < startOffset; i++) {
      cells.push({ day: null, dateKey: null })
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const dateKey = `${viewYear}-${pad2(viewMonth + 1)}-${pad2(day)}`
      cells.push({ day, dateKey })
    }
    return cells
  }, [viewYear, viewMonth])

  // Total SKS PPTI 26
  const sksSummary = useMemo(() => {
    const sksT = PPTI26_SCHEDULE.reduce((acc, s) => acc + s.sksTheory, 0)
    const sksP = PPTI26_SCHEDULE.reduce((acc, s) => acc + s.sksPractice, 0)
    return { sksT, sksP, total: sksT + sksP }
  }, [])

  // Hari aktif hari ini (1 = Senin .. 5 = Jumat) untuk highlight tab Mingguan
  const todayDayOfWeek = useMemo(() => {
    const [y, m, d] = todayKey.split('-').map(Number)
    if (!y || !m || !d) return 0
    return new Date(Date.UTC(y, m - 1, d)).getUTCDay()
  }, [todayKey])

  // Rincian untuk tanggal yang sedang diklik
  const selectedDayHoliday = isHolidayDate(selectedDate)
  const selectedDayRegularClasses: Ppti26ScheduleSession[] = selectedDayHoliday
    ? []
    : getPpti26SessionsForDate(selectedDate)
  const selectedDayAcademicEvents = getAcademicEventsOnDate(selectedDate)
  const selectedDayCrossEvents = crossByDate.get(selectedDate) ?? []

  function handlePrevMonth() {
    if (viewMonth === 0) {
      setViewMonth(11)
      setViewYear((y) => y - 1)
    } else {
      setViewMonth((m) => m - 1)
    }
  }

  function handleNextMonth() {
    if (viewMonth === 11) {
      setViewMonth(0)
      setViewYear((y) => y + 1)
    } else {
      setViewMonth((m) => m + 1)
    }
  }

  function handleJumpToday() {
    const [y, m] = todayKey.split('-').map(Number)
    if (y && m) {
      setViewYear(y)
      setViewMonth(m - 1)
    }
    setSelectedDate(todayKey)
  }

  function openAddModal() {
    setTitle('')
    setEventType('ujian')
    setStartDate(selectedDate || todayKey)
    setEndDate(selectedDate || todayKey)
    setShift('')
    setCourseName('')
    setLecturerName('')
    setNotes('')
    setAddOpen(true)
  }

  async function handleSaveAcademicEvent(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      const res = await createAcademicEventAction({
        cawu: Number(formCawu),
        title,
        eventType,
        startDate,
        endDate: endDate || startDate,
        shift,
        courseName,
        lecturerName,
        notes,
      })
      if (res.error) {
        toast.error(res.error)
      } else if (res.success) {
        toast.success(res.success)
        setAddOpen(false)
      }
    } finally {
      setSaving(false)
    }
  }

  async function handleDeleteEvent(id: string) {
    setDeletingId(id)
    try {
      const res = await deleteAcademicEventAction(id)
      if (res.error) toast.error(res.error)
      else if (res.success) toast.success(res.success)
    } finally {
      setDeletingId(null)
    }
  }

  function handleExportScheduleCsv() {
    const headers = [
      'Periode',
      'Kode MK',
      'Mata Kuliah / Sesi',
      'Tipe',
      'SKS T',
      'SKS P',
      'Hari',
      'Shift',
      'Waktu (WIB)',
      'Kode Dosen / Asisten',
      'Binusian ID',
      'Nama Pengajar',
    ]

    const rows = PPTI26_SCHEDULE.map((s) => [
      `"${s.periodLabel}"`,
      s.courseCode ?? '-',
      `"${s.displayTitle}"`,
      s.sessionCategory,
      String(s.sksTheory || ''),
      String(s.sksPractice || ''),
      s.dayName,
      s.shift ? `Shift ${s.shift}` : '-',
      `"${s.timeRange ?? '-'}"`,
      `"${s.lecturers.map((l) => l.code ?? '-').join(' / ')}"`,
      `"${s.lecturers.map((l) => l.binusianId ?? '-').join(' / ')}"`,
      `"${s.lecturers.map((l) => l.name).join(' & ')}"`,
    ])

    const csv =
      '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'kalender-pendidikan-ppti26.csv'
    link.click()
    URL.revokeObjectURL(url)
    toast.success('Jadwal & Alokasi Dosen PPTI 26 berhasil diekspor ke CSV')
  }

  return (
    <div className="space-y-8">
      {/* 1. HEADER HALAMAN & AKSI */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[1.4375rem] leading-[1.25] font-semibold tracking-[-0.025em]">
              Kalender Pendidikan PPTI 26
            </h2>
            <Badge variant="secondary" className="font-normal">
              {PPTI26_SEMESTER_LABEL}
            </Badge>
          </div>
          <p className="text-muted-foreground mt-1.5 text-sm leading-[1.618]">
            Jadwal perkuliahan resmi, alokasi dosen &amp; asisten lab, serta
            agenda akademik khusus <strong>PPTI BCA Batch 26</strong> (Periode{' '}
            {PPTI26_PERIOD_LABEL}).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={handleExportScheduleCsv}
          >
            <Download className="size-4" />
            Export CSV
          </Button>

          {canManage && (
            <Button type="button" onClick={openAddModal}>
              <Plus className="size-4" />
              Tambah Agenda
            </Button>
          )}
        </div>
      </div>

      {/* 2. RINGKASAN BEBAN STUDI PPTI 26 */}
      <div className="bg-muted/40 grid gap-4 rounded-xl border p-5 sm:grid-cols-4">
        <div className="space-y-1">
          <span className="text-muted-foreground text-xs">Kohort Fokus</span>
          <p className="text-lg font-semibold tracking-[-0.02em]">
            PPTI BCA Batch 26
          </p>
        </div>

        <div className="space-y-1">
          <span className="text-muted-foreground text-xs">
            Rentang Perkuliahan
          </span>
          <p className="text-lg font-semibold tracking-[-0.02em]">
            14 Des 26 – 30 Mei 27
          </p>
        </div>

        <div className="space-y-1">
          <span className="text-muted-foreground text-xs">
            Total Mata Kuliah
          </span>
          <p className="text-lg font-semibold tracking-[-0.02em] tabular-nums">
            {PPTI26_OFFICIAL_SUBJECTS.length} Mata Kuliah
          </p>
        </div>

        <div className="space-y-1">
          <span className="text-muted-foreground text-xs">
            Total Beban SKS
          </span>
          <p className="text-lg font-semibold tracking-[-0.02em] tabular-nums">
            {sksSummary.total} SKS{' '}
            <span className="text-muted-foreground text-xs font-normal">
              ({sksSummary.sksT}T + {sksSummary.sksP}P)
            </span>
          </p>
        </div>
      </div>

      {/* 2B. REFERENSI JAM SHIFT RESMI PPTI */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border px-4 py-3 text-xs">
        <span className="text-foreground inline-flex items-center gap-1.5 font-semibold">
          <Clock className="size-3.5" />
          Waktu Shift Resmi:
        </span>
        {PPTI26_SHIFT_TIMES.map((st) => (
          <span key={st.shift} className="text-muted-foreground">
            <strong className="text-foreground font-medium">{st.shift}</strong>:{' '}
            <span className="font-mono tabular-nums">{st.time} WIB</span>
          </span>
        ))}
      </div>

      {/* 3. TIGA TAMPILAN UTAMA: KALENDER BULANAN, JADWAL MINGGUAN, ALOKASI DOSEN */}
      <Tabs defaultValue="calendar" className="space-y-6">
        <TabsList className="h-auto flex-wrap sm:h-9">
          <TabsTrigger value="calendar">
            <CalendarIcon className="size-4" />
            Kalender Bulanan
          </TabsTrigger>
          <TabsTrigger value="weekly">
            <Clock className="size-4" />
            Jadwal Mingguan (Sen–Jum)
          </TabsTrigger>
          <TabsTrigger value="lecturers">
            <GraduationCap className="size-4" />
            Alokasi Dosen &amp; SKS
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: KALENDER PENDIDIKAN BULANAN + RINCIAN HARI */}
        <TabsContent value="calendar">
          <div className="grid items-start gap-6 lg:grid-cols-12">
            {/* Grid Kalender Bulanan (7/12) */}
            <Card className="lg:col-span-7">
              <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="size-8"
                    onClick={handlePrevMonth}
                  >
                    <ChevronLeft className="size-4" />
                  </Button>
                  <CardTitle className="min-w-36 text-center text-base">
                    {MONTHS_ID[viewMonth]} {viewYear}
                  </CardTitle>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="size-8"
                    onClick={handleNextMonth}
                  >
                    <ChevronRight className="size-4" />
                  </Button>
                </div>

                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={handleJumpToday}
                >
                  Hari Ini
                </Button>
              </CardHeader>

              <CardContent className="space-y-4">
                <div className="grid grid-cols-7 gap-1.5 text-center">
                  {WEEKDAYS_ID.map((wd) => (
                    <div
                      key={wd}
                      className="text-muted-foreground py-1.5 text-xs font-medium"
                    >
                      {wd}
                    </div>
                  ))}

                  {calendarCells.map((cell, idx) => {
                    if (!cell.day || !cell.dateKey) {
                      return (
                        <div
                          key={`empty-${idx}`}
                          className="bg-muted/15 min-h-16 rounded-lg"
                        />
                      )
                    }

                    const holiday = isHolidayDate(cell.dateKey)
                    const dayClasses = holiday
                      ? []
                      : getPpti26SessionsForDate(cell.dateKey)
                    const dayAcad = getAcademicEventsOnDate(cell.dateKey)
                    const dayCross = crossByDate.get(cell.dateKey) ?? []

                    const hasExam = dayAcad.some(
                      (e) => e.event_type === 'ujian'
                    )
                    const hasSelfLearning = dayAcad.some(
                      (e) => e.event_type === 'self_learning'
                    )
                    const hasMilestone = dayAcad.some(
                      (e) =>
                        e.event_type === 'milestone' ||
                        e.event_type === 'pengganti' ||
                        e.event_type === 'kegiatan'
                    )
                    const hasTask = dayCross.some((e) => e.kind === 'task')
                    const hasNote = dayCross.some(
                      (e) => e.kind === 'curriculum'
                    )

                    const isToday = cell.dateKey === todayKey
                    const isSelected = cell.dateKey === selectedDate

                    return (
                      <button
                        key={cell.dateKey}
                        type="button"
                        onClick={() => setSelectedDate(cell.dateKey!)}
                        className={cn(
                          'flex min-h-16 cursor-pointer flex-col items-start justify-between rounded-lg border p-2 text-left transition-colors',
                          isSelected
                            ? 'border-foreground bg-accent/70 shadow-xs'
                            : isToday
                              ? 'border-foreground/40 bg-muted/40'
                              : holiday
                                ? 'border-rose-500/25 bg-rose-500/5 hover:bg-rose-500/10'
                                : 'hover:bg-muted/40'
                        )}
                      >
                        <div className="flex w-full items-center justify-between">
                          <span
                            className={cn(
                              'text-xs tabular-nums',
                              isSelected || isToday
                                ? 'font-semibold'
                                : holiday
                                  ? 'text-rose-600 dark:text-rose-400 font-medium'
                                  : 'font-medium'
                            )}
                          >
                            {cell.day}
                          </span>

                          {/* Titik indikator tambahan */}
                          <span className="flex items-center gap-0.5">
                            {hasExam && (
                              <span
                                className="size-1.5 rounded-full bg-rose-500"
                                title="Ujian"
                              />
                            )}
                            {hasMilestone && (
                              <span
                                className="size-1.5 rounded-full bg-violet-500"
                                title="Kelas Pengganti (KP) / Kegiatan"
                              />
                            )}
                            {hasSelfLearning && (
                              <span
                                className="size-1.5 rounded-full bg-sky-500"
                                title="Self Learning (SL)"
                              />
                            )}
                            {hasTask && (
                              <span
                                className="size-1.5 rounded-full bg-amber-500"
                                title="Deadline Tugas"
                              />
                            )}
                            {hasNote && (
                              <span
                                className="size-1.5 rounded-full bg-emerald-500"
                                title="Catatan Kurikulum"
                              />
                            )}
                          </span>
                        </div>

                        {/* Ringkasan sesi kuliah pada sel tanggal */}
                        <div className="mt-1 w-full space-y-0.5 overflow-hidden">
                          {holiday ? (
                            <span className="block truncate text-[10px] font-medium text-rose-600 dark:text-rose-400">
                              Libur
                            </span>
                          ) : dayClasses.length > 0 ? (
                            <span className="text-muted-foreground block truncate text-[10px]">
                              {dayClasses.length} sesi kuliah
                            </span>
                          ) : null}

                          {dayAcad.length > 0 && !holiday && (
                            <span className="text-foreground block truncate text-[10px] font-medium">
                              {dayAcad[0].title}
                            </span>
                          )}
                        </div>
                      </button>
                    )
                  })}
                </div>

                {/* Legenda Indikator */}
                <div className="text-muted-foreground flex flex-wrap items-center gap-4 border-t pt-3 text-xs">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2 rounded-full bg-rose-500" />
                    Ujian / Libur
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2 rounded-full bg-violet-500" />
                    Kelas Pengganti (KP) / Kegiatan
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2 rounded-full bg-sky-500" />
                    Self Learning (SL)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2 rounded-full bg-amber-500" />
                    Deadline Tugas
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2 rounded-full bg-emerald-500" />
                    Catatan Kurikulum
                  </span>
                </div>
              </CardContent>
            </Card>

            {/* Panel Rincian Jadwal pada Tanggal Terpilih (5/12) */}
            <Card className="lg:sticky lg:top-6 lg:col-span-5">
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <CardDescription>Rincian Kalender Pendidikan</CardDescription>
                  {selectedDate === todayKey && (
                    <Badge variant="secondary">Hari Ini</Badge>
                  )}
                </div>
                <CardTitle className="text-base">
                  {formatReadableFullDate(selectedDate)}
                </CardTitle>
              </CardHeader>

              <CardContent className="space-y-5">
                {/* 1. Agenda Khusus / Milestone / Ujian / Libur */}
                {selectedDayAcademicEvents.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-muted-foreground text-xs font-medium">
                      Agenda Pendidikan Khusus
                    </p>
                    {selectedDayAcademicEvents.map((ev) => {
                      const isBuiltin = ev.id.startsWith('builtin-')
                      return (
                        <div
                          key={ev.id}
                          className="bg-muted/35 flex items-start justify-between gap-2 rounded-lg border p-3"
                        >
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge
                                variant={
                                  ev.event_type === 'ujian' ||
                                  ev.event_type === 'libur'
                                    ? 'destructive'
                                    : 'secondary'
                                }
                              >
                                {EVENT_TYPE_LABELS[ev.event_type]}
                              </Badge>
                              {ev.shift && (
                                <Badge variant="outline">
                                  Shift {ev.shift}
                                  {getShiftTimeLabel(ev.shift)
                                    ? ` (${getShiftTimeLabel(ev.shift)})`
                                    : ''}
                                </Badge>
                              )}
                            </div>
                            <p className="text-sm font-semibold">{ev.title}</p>
                            {(ev.course_name || ev.lecturer_name) && (
                              <p className="text-muted-foreground text-xs">
                                {[ev.course_name, ev.lecturer_name]
                                  .filter(Boolean)
                                  .join(' • ')}
                              </p>
                            )}
                            {ev.notes && (
                              <p className="text-muted-foreground text-xs leading-[1.5]">
                                {ev.notes}
                              </p>
                            )}
                          </div>

                          {canManage && !isBuiltin && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="text-muted-foreground hover:text-destructive size-7 shrink-0"
                              disabled={deletingId === ev.id}
                              onClick={() => handleDeleteEvent(ev.id)}
                              title="Hapus agenda"
                            >
                              {deletingId === ev.id ? (
                                <Loader2 className="size-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="size-3.5" />
                              )}
                            </Button>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}

                {/* 2. Jadwal Perkuliahan Rutin PPTI 26 pada Hari Tersebut */}
                <div className="space-y-2.5">
                  <p className="text-muted-foreground text-xs font-medium">
                    Jadwal Perkuliahan PPTI 26
                  </p>

                  {selectedDayHoliday ? (
                    <div className="rounded-lg border border-dashed p-4 text-center text-xs text-rose-600 dark:text-rose-400">
                      Libur Perkuliahan — Tidak ada sesi kelas rutin hari ini.
                    </div>
                  ) : selectedDate < PPTI26_START_DATE ||
                    selectedDate > PPTI26_END_DATE ? (
                    <div className="text-muted-foreground rounded-lg border border-dashed p-4 text-center text-xs">
                      Periode perkuliahan Semester 2 (Cawu 2) PPTI 26 berlangsung{' '}
                      <strong>14 Desember 2026 – 30 Mei 2027</strong>.
                    </div>
                  ) : selectedDayRegularClasses.length === 0 ? (
                    <div className="text-muted-foreground rounded-lg border border-dashed p-4 text-center text-xs">
                      Akhir pekan — Tidak ada jadwal kuliah terjadwal (waktu
                      mandiri / Beelingua).
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {selectedDayRegularClasses.map((cls) => (
                        <div
                          key={cls.id}
                          className="space-y-1.5 rounded-lg border p-3.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <Badge variant="secondary">
                                Shift {cls.shift}
                              </Badge>
                              {cls.timeRange && (
                                <span className="text-muted-foreground font-mono text-xs tabular-nums">
                                  {cls.timeRange} WIB
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5">
                              <Badge variant="outline" className="font-normal">
                                {cls.sessionCategory}
                              </Badge>
                              {cls.courseCode && (
                                <span className="text-muted-foreground font-mono text-[11px]">
                                  {cls.courseCode}
                                </span>
                              )}
                            </div>
                          </div>

                          <p className="text-sm font-semibold">
                            {cls.displayTitle}
                          </p>

                          <div className="text-muted-foreground space-y-0.5 text-xs">
                            {cls.lecturers.map((lec) => (
                              <p key={`${cls.id}-${lec.name}`}>
                                {lec.name}
                                {lec.code ? ` (${lec.code})` : ''}
                              </p>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* 3. Integrasi Deadline Tugas & Catatan Kurikulum pada Tanggal Ini */}
                {selectedDayCrossEvents.length > 0 && (
                  <div className="space-y-2 border-t pt-3.5">
                    <p className="text-muted-foreground text-xs font-medium">
                      Tugas &amp; Catatan Terkait Tanggal Ini
                    </p>
                    <div className="space-y-1.5">
                      {selectedDayCrossEvents.map((ev) => (
                        <Link
                          key={ev.id}
                          href={ev.href}
                          className="hover:bg-muted/50 flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs transition-colors"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            {ev.kind === 'task' ? (
                              <ListTodo className="size-3.5 shrink-0 text-amber-500" />
                            ) : (
                              <BookOpen className="size-3.5 shrink-0 text-emerald-500" />
                            )}
                            <span className="truncate font-medium">
                              {ev.title}
                            </span>
                          </div>
                          {ev.isNew && (
                            <Badge variant="secondary" className="text-[10px]">
                              Baru
                            </Badge>
                          )}
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* TAB 2: JADWAL MINGGUAN SENIN - JUMAT PER SHIFT */}
        <TabsContent value="weekly" className="space-y-6">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
            {FULL_DAYS.map((day) => {
              const isTodayCol = todayDayOfWeek === day.dayOfWeek
              const sessions = PPTI26_SCHEDULE.filter(
                (s) => s.dayOfWeek === day.dayOfWeek
              ).sort((a, b) => a.shiftOrder - b.shiftOrder)

              return (
                <Card
                  key={day.name}
                  className={cn(
                    'flex flex-col py-4',
                    isTodayCol && 'border-foreground/50 bg-muted/20 shadow-xs'
                  )}
                >
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between gap-2">
                      <CardTitle className="text-base">{day.name}</CardTitle>
                      {isTodayCol && (
                        <Badge variant="secondary" className="text-[11px]">
                          Hari Ini
                        </Badge>
                      )}
                    </div>
                    <CardDescription className="text-xs">
                      {sessions.length} sesi perkuliahan
                    </CardDescription>
                  </CardHeader>

                  <CardContent className="flex-1 space-y-3 pt-1">
                    {sessions.map((cls) => (
                      <div
                        key={cls.id}
                        className="bg-card space-y-2 rounded-lg border p-3"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-1.5">
                            <Badge variant="secondary" className="text-[11px]">
                              Shift {cls.shift}
                            </Badge>
                            <span className="text-muted-foreground text-[11px]">
                              {cls.sessionCategory}
                            </span>
                          </div>
                          {cls.timeRange && (
                            <p className="text-muted-foreground font-mono text-[11px] tabular-nums">
                              {cls.timeRange} WIB
                            </p>
                          )}
                        </div>

                        <div className="space-y-0.5">
                          <p className="text-sm leading-snug font-semibold">
                            {cls.displayTitle}
                          </p>
                          {cls.courseCode && (
                            <p className="text-muted-foreground font-mono text-[11px]">
                              {cls.courseCode}
                            </p>
                          )}
                        </div>

                        <div className="text-muted-foreground space-y-0.5 border-t pt-2 text-xs">
                          {cls.lecturers.map((l) => (
                            <p key={`${cls.id}-${l.name}`} className="leading-snug">
                              {l.name}
                              {l.code ? (
                                <span className="font-mono text-[11px]">
                                  {' '}
                                  ({l.code})
                                </span>
                              ) : null}
                            </p>
                          ))}
                        </div>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              )
            })}
          </div>

          {/* Kartu Mata Kuliah Mandiri (Beelingua) */}
          <Card className="py-4">
            <CardContent className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <div className="bg-muted flex size-9 items-center justify-center rounded-lg border">
                  <Sparkles className="size-4" />
                </div>
                <div>
                  <p className="text-sm font-semibold">
                    Beelingua — Pembelajaran Mandiri (Self-Paced)
                  </p>
                  <p className="text-muted-foreground text-xs">
                    0 SKS &bull; Fleksibel dikerjakan mandiri sesuai target
                    modul periode {PPTI26_PERIOD_LABEL}.
                  </p>
                </div>
              </div>
              <Badge variant="outline">Asynchronous</Badge>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 3: TABEL ALOKASI DOSEN, ASISTEN LAB, & SKS KHUSUS PPTI 26 */}
        <TabsContent value="lecturers">
          <div className="overflow-hidden rounded-xl border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-5">Kode MK</TableHead>
                  <TableHead>Mata Kuliah / Sesi</TableHead>
                  <TableHead className="text-center">SKS (T / P)</TableHead>
                  <TableHead>Hari &amp; Shift</TableHead>
                  <TableHead className="pr-5">
                    Dosen Pengampu / Asisten Lab (Kode &amp; Binusian ID)
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {PPTI26_SCHEDULE.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="pl-5 font-mono text-xs">
                      {row.courseCode || '-'}
                    </TableCell>
                    <TableCell>
                      <div className="space-y-0.5">
                        <p className="font-medium">{row.displayTitle}</p>
                        <span className="text-muted-foreground text-xs">
                          {row.sessionCategory}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="text-center text-xs tabular-nums">
                      {row.sksTheory > 0 || row.sksPractice > 0
                        ? `${row.sksTheory}T / ${row.sksPractice}P`
                        : '0 SKS'}
                    </TableCell>
                    <TableCell>
                      {row.dayOfWeek ? (
                        <div className="space-y-0.5 text-xs">
                          <p className="font-medium">{row.dayName}</p>
                          <p className="text-muted-foreground">
                            Shift {row.shift}{' '}
                            {row.timeRange ? `(${row.timeRange})` : ''}
                          </p>
                        </div>
                      ) : (
                        <Badge variant="outline" className="font-normal">
                          Mandiri
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="pr-5">
                      {row.lecturers.length === 0 ? (
                        <span className="text-muted-foreground text-xs">
                          Platform Beelingua Mandiri
                        </span>
                      ) : (
                        <div className="space-y-1">
                          {row.lecturers.map((lec) => (
                            <div
                              key={`${row.id}-${lec.name}`}
                              className="flex flex-wrap items-center gap-1.5 text-xs"
                            >
                              <Users className="text-muted-foreground size-3 shrink-0" />
                              <span className="font-medium">{lec.name}</span>
                              {(lec.code || lec.binusianId) && (
                                <span className="text-muted-foreground font-mono text-[11px]">
                                  (
                                  {[lec.code, lec.binusianId]
                                    .filter(Boolean)
                                    .join(' • ')}
                                  )
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </TabsContent>
      </Tabs>

      {/* DIALOG TAMBAH AGENDA KALENDER PENDIDIKAN PPTI 26 */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Tambah Agenda Kalender Pendidikan PPTI 26</DialogTitle>
            <DialogDescription>
              Tambahkan jadwal UTS/UAS, hari libur perkuliahan, atau kelas
              pengganti khusus PPTI 26.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveAcademicEvent} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Jenis Agenda</Label>
                <Select
                  value={eventType}
                  onValueChange={(v) => setEventType(v as AcademicEventType)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ujian">
                      Ujian (UTS / UAS / Evaluasi)
                    </SelectItem>
                    <SelectItem value="libur">Libur Perkuliahan</SelectItem>
                    <SelectItem value="pengganti">
                      Kelas Pengganti (KP) / Minggu KP
                    </SelectItem>
                    <SelectItem value="self_learning">
                      Self Learning (SL) / Belajar Mandiri
                    </SelectItem>
                    <SelectItem value="kegiatan">Kegiatan PPTI</SelectItem>
                    <SelectItem value="milestone">
                      Milestone Akademik
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Cawu</Label>
                <Select value={formCawu} onValueChange={setFormCawu}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CAWU_LIST.map((c) => (
                      <SelectItem key={c} value={String(c)}>
                        Cawu {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="ae-title">Judul Agenda</Label>
              <Input
                id="ae-title"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Contoh: UTS Data Structures / Libur Akhir Tahun"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="ae-start">Tanggal Mulai</Label>
                <Input
                  id="ae-start"
                  type="date"
                  required
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value)
                    if (endDate < e.target.value) setEndDate(e.target.value)
                  }}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="ae-end">Tanggal Selesai</Label>
                <Input
                  id="ae-end"
                  type="date"
                  required
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="ae-shift" className="text-muted-foreground">
                  Shift (Opsional)
                </Label>
                <Input
                  id="ae-shift"
                  value={shift}
                  onChange={(e) => setShift(e.target.value)}
                  placeholder="Contoh: 1-2"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="ae-course" className="text-muted-foreground">
                  Mata Kuliah Terkait (Opsional)
                </Label>
                <Input
                  id="ae-course"
                  value={courseName}
                  onChange={(e) => setCourseName(e.target.value)}
                  placeholder="Contoh: Data Structures"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="ae-lec" className="text-muted-foreground">
                  Pengajar / Ruangan (Opsional)
                </Label>
                <Input
                  id="ae-lec"
                  value={lecturerName}
                  onChange={(e) => setLecturerName(e.target.value)}
                  placeholder="Contoh: R. Lab / MS Teams"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="ae-notes" className="text-muted-foreground">
                Keterangan Tambahan (Opsional)
              </Label>
              <Textarea
                id="ae-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Catatan ruang ujian, link Teams, atau materi cakupan..."
              />
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setAddOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="animate-spin" />}
                Simpan Agenda
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
