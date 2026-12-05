'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import {
  ChevronLeft,
  ChevronRight,
  Calendar as CalendarIcon,
  X,
  Sparkles,
} from 'lucide-react'
import type {
  CalendarEventItem,
  CalendarEventKind,
} from '@/lib/calendar-events'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'

const WEEKDAYS_ID = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min']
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

const KIND_META: Record<
  CalendarEventKind,
  { label: string; dotClass: string; badgeText: string }
> = {
  task: {
    label: 'Tugas',
    dotClass: 'bg-amber-500',
    badgeText: 'Deadline',
  },
  curriculum: {
    label: 'Kurikulum',
    dotClass: 'bg-emerald-500',
    badgeText: 'Catatan',
  },
  kas: {
    label: 'Kas',
    dotClass: 'bg-sky-500',
    badgeText: 'Kas',
  },
}

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function formatReadableDateId(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number)
  if (!y || !m || !d) return dateKey
  return `${d} ${MONTHS_ID[m - 1]} ${y}`
}

interface ModuleCalendarCardProps {
  events: CalendarEventItem[]
  todayKey: string // YYYY-MM-DD
  primaryKind: CalendarEventKind
  selectedDate: string | null
  onSelectDate: (dateKey: string | null) => void
  title?: string
  description?: string
}

export function ModuleCalendarCard({
  events,
  todayKey,
  primaryKind,
  selectedDate,
  onSelectDate,
  title = 'Kalender Kelas',
  description = 'Indikator deadline, catatan baru, & jatuh tempo kas',
}: ModuleCalendarCardProps) {
  const initialParts = (selectedDate || todayKey).split('-').map(Number)
  const [viewYear, setViewYear] = useState<number>(initialParts[0] || 2026)
  const [viewMonth, setViewMonth] = useState<number>(
    (initialParts[1] || 1) - 1
  ) // 0..11

  const [enabledKinds, setEnabledKinds] = useState<
    Record<CalendarEventKind, boolean>
  >({
    task: true,
    curriculum: true,
    kas: true,
  })

  function toggleKind(kind: CalendarEventKind) {
    setEnabledKinds((prev) => ({
      ...prev,
      [kind]: !prev[kind],
    }))
  }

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
    onSelectDate(todayKey)
  }

  const visibleEvents = useMemo(
    () => events.filter((ev) => enabledKinds[ev.kind]),
    [events, enabledKinds]
  )

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEventItem[]>()
    for (const ev of visibleEvents) {
      if (!map.has(ev.dateKey)) map.set(ev.dateKey, [])
      map.get(ev.dateKey)!.push(ev)
    }
    return map
  }, [visibleEvents])

  // Bangun grid kalender Senin-Minggu untuk bulan aktif
  const calendarCells = useMemo(() => {
    const firstDayDate = new Date(Date.UTC(viewYear, viewMonth, 1))
    // getUTCDay(): 0 = Minggu ... 6 = Sabtu -> konversi ke Senin = 0 ... Minggu = 6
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

  const activeInspectDate = selectedDate || todayKey
  const activeDayEvents = useMemo(() => {
    const list = eventsByDate.get(activeInspectDate) ?? []
    // Urutkan agar jenis utama halaman ini tampil paling atas
    return [...list].sort((a, b) => {
      if (a.kind === primaryKind && b.kind !== primaryKind) return -1
      if (a.kind !== primaryKind && b.kind === primaryKind) return 1
      return 0
    })
  }, [eventsByDate, activeInspectDate, primaryKind])

  // Hitung catatan baru bulan ini untuk highlight halus
  const newNotesThisMonth = useMemo(() => {
    const prefix = `${viewYear}-${pad2(viewMonth + 1)}-`
    return events.filter(
      (e) =>
        e.kind === 'curriculum' && e.isNew && e.dateKey.startsWith(prefix)
    ).length
  }, [events, viewYear, viewMonth])

  return (
    <Card className="py-5">
      <CardHeader className="space-y-3 pb-0">
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-0.5">
            <CardTitle className="flex items-center gap-2 text-base">
              <CalendarIcon className="size-4" />
              <span>{title}</span>
            </CardTitle>
            <CardDescription className="text-xs">{description}</CardDescription>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleJumpToday}
            className="h-7 px-2 text-xs"
          >
            Hari Ini
          </Button>
        </div>

        {/* Filter Kategori Indikator (Tugas, Kurikulum, Kas) */}
        <div className="flex flex-wrap items-center gap-1.5">
          {(['task', 'curriculum', 'kas'] as CalendarEventKind[]).map(
            (kind) => {
              const meta = KIND_META[kind]
              const active = enabledKinds[kind]
              return (
                <button
                  key={kind}
                  type="button"
                  onClick={() => toggleKind(kind)}
                  className={cn(
                    'inline-flex h-6 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 text-[11px] transition-colors',
                    active
                      ? 'bg-secondary text-secondary-foreground border-border font-medium'
                      : 'text-muted-foreground border-dashed opacity-55 hover:opacity-90'
                  )}
                >
                  <span
                    className={cn('size-2 rounded-full', meta.dotClass)}
                  />
                  <span>{meta.label}</span>
                </button>
              )
            }
          )}
        </div>

        {newNotesThisMonth > 0 && enabledKinds.curriculum && (
          <div className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs">
            <Sparkles className="size-3.5 shrink-0" />
            <span>
              <strong>{newNotesThisMonth} catatan kurikulum baru</strong> pada
              bulan ini
            </span>
          </div>
        )}
      </CardHeader>

      <CardContent className="space-y-4 pt-2">
        {/* Navigasi Bulan & Tahun */}
        <div className="flex items-center justify-between">
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="size-7"
            onClick={handlePrevMonth}
            aria-label="Bulan sebelumnya"
          >
            <ChevronLeft className="size-3.5" />
          </Button>

          <span className="text-sm font-semibold tracking-[-0.015em]">
            {MONTHS_ID[viewMonth]} {viewYear}
          </span>

          <Button
            type="button"
            variant="outline"
            size="icon"
            className="size-7"
            onClick={handleNextMonth}
            aria-label="Bulan berikutnya"
          >
            <ChevronRight className="size-3.5" />
          </Button>
        </div>

        {/* Grid Hari (Senin - Minggu) */}
        <div className="grid grid-cols-7 gap-1 text-center">
          {WEEKDAYS_ID.map((wd) => (
            <div
              key={wd}
              className="text-muted-foreground py-1 text-[11px] font-medium"
            >
              {wd}
            </div>
          ))}

          {calendarCells.map((cell, idx) => {
            if (!cell.day || !cell.dateKey) {
              return <div key={`empty-${idx}`} className="h-9" />
            }

            const dayEvents = eventsByDate.get(cell.dateKey) ?? []
            const hasTask = dayEvents.some((e) => e.kind === 'task')
            const hasOverdueTask = dayEvents.some(
              (e) => e.kind === 'task' && e.isOverdue
            )
            const hasCurriculum = dayEvents.some((e) => e.kind === 'curriculum')
            const hasNewCurriculum = dayEvents.some(
              (e) => e.kind === 'curriculum' && e.isNew
            )
            const hasKas = dayEvents.some((e) => e.kind === 'kas')

            const isToday = cell.dateKey === todayKey
            const isSelected = cell.dateKey === selectedDate

            return (
              <button
                key={cell.dateKey}
                type="button"
                onClick={() =>
                  onSelectDate(isSelected ? null : cell.dateKey)
                }
                className={cn(
                  'relative flex h-9 flex-col items-center justify-center rounded-md text-xs tabular-nums transition-colors cursor-pointer',
                  isSelected
                    ? 'bg-primary text-primary-foreground font-semibold shadow-xs'
                    : isToday
                      ? 'bg-accent text-accent-foreground border font-semibold'
                      : dayEvents.length > 0
                        ? 'hover:bg-muted font-medium'
                        : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground'
                )}
              >
                <span>{cell.day}</span>

                {/* Titik Indikator Kategori pada Tanggal */}
                {dayEvents.length > 0 && (
                  <span className="mt-0.5 flex items-center gap-0.5">
                    {hasTask && (
                      <span
                        className={cn(
                          'size-1.5 rounded-full',
                          hasOverdueTask ? 'bg-rose-500' : 'bg-amber-500',
                          isSelected && 'ring-primary-foreground/50 ring-1'
                        )}
                      />
                    )}
                    {hasCurriculum && (
                      <span
                        className={cn(
                          'size-1.5 rounded-full bg-emerald-500',
                          hasNewCurriculum && 'ring-2 ring-emerald-500/35',
                          isSelected && 'ring-primary-foreground/50 ring-1'
                        )}
                      />
                    )}
                    {hasKas && (
                      <span
                        className={cn(
                          'size-1.5 rounded-full bg-sky-500',
                          isSelected && 'ring-primary-foreground/50 ring-1'
                        )}
                      />
                    )}
                  </span>
                )}
              </button>
            )
          })}
        </div>

        {/* Panel Rincian Agenda pada Tanggal Terpilih / Hari Ini */}
        <div className="space-y-2.5 border-t pt-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold">
              {activeInspectDate === todayKey
                ? `Hari Ini (${formatReadableDateId(activeInspectDate)})`
                : formatReadableDateId(activeInspectDate)}
            </span>

            {selectedDate && (
              <button
                type="button"
                onClick={() => onSelectDate(null)}
                className="text-muted-foreground hover:text-foreground inline-flex cursor-pointer items-center gap-1 text-[11px]"
              >
                <X className="size-3" />
                Reset filter
              </button>
            )}
          </div>

          {activeDayEvents.length === 0 ? (
            <p className="text-muted-foreground text-xs">
              Tidak ada jadwal deadline atau catatan pada tanggal ini.
            </p>
          ) : (
            <div className="space-y-1.5">
              {activeDayEvents.map((ev) => {
                const meta = KIND_META[ev.kind]
                return (
                  <Link
                    key={ev.id}
                    href={ev.href}
                    className="hover:bg-muted/50 flex items-start justify-between gap-2 rounded-md border px-2.5 py-2 transition-colors"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={cn(
                            'size-2 shrink-0 rounded-full',
                            ev.isOverdue ? 'bg-rose-500' : meta.dotClass
                          )}
                        />
                        <span className="text-[11px] font-medium">
                          {meta.badgeText}
                        </span>
                        {ev.isNew && (
                          <Badge
                            variant="secondary"
                            className="h-4 px-1 text-[10px]"
                          >
                            Baru
                          </Badge>
                        )}
                      </div>
                      <p
                        className={cn(
                          'truncate text-xs font-medium',
                          ev.isCompleted && 'text-muted-foreground line-through'
                        )}
                      >
                        {ev.title}
                      </p>
                      {ev.subtitle && (
                        <p className="text-muted-foreground truncate text-[11px]">
                          {ev.subtitle}
                        </p>
                      )}
                    </div>
                  </Link>
                )
              })}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
