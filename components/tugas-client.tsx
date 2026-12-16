'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  Plus,
  Search,
  Clock,
  ExternalLink,
  Pencil,
  Trash2,
  Loader2,
  Users,
  Lock,
  Bell,
  BellRing,
  CheckCheck,
  AlertCircle,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  createTaskAction,
  updateTaskAction,
  deleteTaskAction,
  toggleTaskCompletionAction,
} from '@/app/actions/tugas'
import {
  toWibDateKey,
  type CalendarEventItem,
} from '@/lib/calendar-events'
import {
  getDeadlineInfo,
  isoToLocalDatetimeInput,
  TASK_CATEGORY_LABELS,
} from '@/lib/task-utils'
import type {
  ClassTask,
  TaskCategory,
  TaskPriority,
  TaskScope,
} from '@/lib/types'
import { CAWU_LIST, cn, normalizeCawu } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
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
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { EngagementBar } from './engagement-bar'
import { ModuleCalendarCard } from './module-calendar'

interface TugasClientProps {
  tasks: ClassTask[]
  activeCawu: number
  knownSubjects: string[]
  calendarEvents: CalendarEventItem[]
  todayKey: string
  currentUserId: string
  isSuperAdmin: boolean
  canManageClass: boolean
  initialNowMs: number
  dbTableMissing?: boolean
}

type FilterTab = 'pending' | 'class' | 'personal' | 'completed'

export function TugasClient({
  tasks,
  activeCawu,
  knownSubjects,
  calendarEvents,
  todayKey,
  currentUserId,
  isSuperAdmin,
  canManageClass,
  initialNowMs,
  dbTableMissing = false,
}: TugasClientProps) {
  const [selectedCawu, setSelectedCawu] = useState<string>(String(activeCawu))
  const [tab, setTab] = useState<FilterTab>('pending')
  const [query, setQuery] = useState('')
  const [selectedDate, setSelectedDate] = useState<string | null>(null)
  const [nowMs, setNowMs] = useState<number>(initialNowMs)

  // Optimistic toggle map: taskId -> completed boolean
  const [optimisticMap, setOptimisticMap] = useState<Record<string, boolean>>({})

  // Browser Notification state
  const [notifGranted, setNotifGranted] = useState<boolean>(false)

  // Add / Edit Dialog state
  const [formOpen, setFormOpen] = useState(false)
  const [editingTask, setEditingTask] = useState<ClassTask | null>(null)
  const [formCawu, setFormCawu] = useState<string>(String(activeCawu))
  const [scope, setScope] = useState<TaskScope>('class')
  const [category, setCategory] = useState<TaskCategory>('tugas')
  const [priority, setPriority] = useState<TaskPriority>('normal')
  const [subjectName, setSubjectName] = useState('')
  const [title, setTitle] = useState('')
  const [dueLocal, setDueLocal] = useState('')
  const [linkUrl, setLinkUrl] = useState('')
  const [description, setDescription] = useState('')
  const [saving, setSaving] = useState(false)

  // Delete Dialog state
  const [deleteTarget, setDeleteTarget] = useState<ClassTask | null>(null)
  const [deleting, setDeleting] = useState(false)

  // Perbarui waktu referensi setiap 30 detik agar hitung mundur hidup otomatis
  useEffect(() => {
    const interval = setInterval(() => {
      setNowMs(Date.now())
    }, 30_000)

    const initCheck = setTimeout(() => {
      if (typeof window !== 'undefined' && 'Notification' in window) {
        setNotifGranted(Notification.permission === 'granted')
      }
    }, 0)

    return () => {
      clearInterval(interval)
      clearTimeout(initCheck)
    }
  }, [])

  const resolvedTasks = useMemo(() => {
    return tasks.map((t) => {
      const hasOpt = Object.prototype.hasOwnProperty.call(optimisticMap, t.id)
      const isDone = hasOpt ? optimisticMap[t.id] : Boolean(t.is_completed_by_me)
      const baseCount = t.completed_count ?? 0
      const serverDone = Boolean(t.is_completed_by_me)
      const adjustedCount =
        isDone === serverDone
          ? baseCount
          : isDone
            ? baseCount + 1
            : Math.max(0, baseCount - 1)

      return {
        ...t,
        is_completed_by_me: isDone,
        completed_count: adjustedCount,
      }
    })
  }, [tasks, optimisticMap])

  // Filter berdasarkan Cawu (To-Do Pribadi tetap tampil kecuali memilih Cawu spesifik pada tugas kelas)
  const cawuScopedTasks = useMemo(() => {
    if (selectedCawu === 'all') return resolvedTasks
    const targetCawu = normalizeCawu(selectedCawu, activeCawu)
    return resolvedTasks.filter((t) => {
      if (t.scope === 'personal') {
        return !t.cawu || normalizeCawu(t.cawu, targetCawu) === targetCawu
      }
      return normalizeCawu(t.cawu, 1) === targetCawu
    })
  }, [resolvedTasks, selectedCawu, activeCawu])

  const counts = useMemo(() => {
    let pending = 0
    let completed = 0
    let classCount = 0
    let personalCount = 0
    let urgentSoon = 0

    for (const t of cawuScopedTasks) {
      if (t.is_completed_by_me) {
        completed++
      } else {
        pending++
        if (t.due_at) {
          const diff = new Date(t.due_at).getTime() - nowMs
          if (diff <= 86_400_000) urgentSoon++
        }
      }
      if (t.scope === 'class') classCount++
      else personalCount++
    }

    return { pending, completed, classCount, personalCount, urgentSoon }
  }, [cawuScopedTasks, nowMs])

  const allSuggestions = useMemo(() => {
    const set = new Set<string>(knownSubjects)
    for (const t of tasks) {
      if (t.subject_name?.trim()) set.add(t.subject_name.trim())
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'))
  }, [knownSubjects, tasks])

  const filteredTasks = useMemo(() => {
    const q = query.trim().toLowerCase()
    const source = selectedDate ? resolvedTasks : cawuScopedTasks
    const list = source.filter((t) => {
      if (selectedDate) {
        if (toWibDateKey(t.due_at) !== selectedDate) return false
      } else {
        if (tab === 'pending' && t.is_completed_by_me) return false
        if (tab === 'completed' && !t.is_completed_by_me) return false
        if (tab === 'class' && t.scope !== 'class') return false
        if (tab === 'personal' && t.scope !== 'personal') return false
      }

      if (!q) return true
      return (
        t.title.toLowerCase().includes(q) ||
        (t.subject_name ?? '').toLowerCase().includes(q) ||
        (t.description ?? '').toLowerCase().includes(q)
      )
    })

    // Urutkan yang belum selesai di atas, lalu berdasarkan deadline terdekat
    return [...list].sort((a, b) => {
      if (a.is_completed_by_me !== b.is_completed_by_me) {
        return a.is_completed_by_me ? 1 : -1
      }
      if (a.due_at && b.due_at) {
        return new Date(a.due_at).getTime() - new Date(b.due_at).getTime()
      }
      if (a.due_at && !b.due_at) return -1
      if (!a.due_at && b.due_at) return 1
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    })
  }, [resolvedTasks, cawuScopedTasks, tab, query, selectedDate])

  async function handleEnableNotifications() {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      toast.error('Browser Anda tidak mendukung fitur notifikasi pengingat.')
      return
    }
    const perm = await Notification.requestPermission()
    if (perm === 'granted') {
      setNotifGranted(true)
      toast.success('Pengingat notifikasi browser diaktifkan!')

      const dueSoonTask = resolvedTasks.find(
        (t) =>
          !t.is_completed_by_me &&
          t.due_at &&
          new Date(t.due_at).getTime() - Date.now() <= 86_400_000
      )
      if (dueSoonTask) {
        new Notification('Pengingat PPTI 26', {
          body: ` Segera dikerjakan: ${dueSoonTask.title}`,
        })
      }
    } else {
      toast.error('Izin notifikasi ditolak pada pengaturan browser.')
    }
  }

  async function handleToggleCheck(task: ClassTask, checked: boolean) {
    setOptimisticMap((prev) => ({ ...prev, [task.id]: checked }))
    const res = await toggleTaskCompletionAction(task.id, checked)
    if (res.error) {
      setOptimisticMap((prev) => {
        const copy = { ...prev }
        delete copy[task.id]
        return copy
      })
      toast.error(res.error)
    } else if (checked) {
      toast.success(`"${task.title}" ditandai selesai`)
    }
  }

  function openCreateDialog() {
    setEditingTask(null)
    setFormCawu(selectedCawu === 'all' ? String(activeCawu) : selectedCawu)
    setScope(
      canManageClass ? (tab === 'personal' ? 'personal' : 'class') : 'personal'
    )
    setCategory('tugas')
    setPriority('normal')
    setSubjectName('')
    setTitle('')
    setDueLocal('')
    setLinkUrl('')
    setDescription('')
    setFormOpen(true)
  }

  function openEditDialog(task: ClassTask) {
    setEditingTask(task)
    setFormCawu(String(normalizeCawu(task.cawu, activeCawu)))
    setScope(task.scope)
    setCategory(task.category)
    setPriority(task.priority)
    setSubjectName(task.subject_name ?? '')
    setTitle(task.title)
    setDueLocal(isoToLocalDatetimeInput(task.due_at))
    setLinkUrl(task.link_url ?? '')
    setDescription(task.description ?? '')
    setFormOpen(true)
  }

  async function handleSaveTask(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      const dueAtIso = dueLocal ? new Date(dueLocal).toISOString() : null
      const payload = {
        cawu: scope === 'class' ? Number(formCawu) : null,
        scope,
        category,
        priority,
        subjectName,
        title,
        description,
        linkUrl,
        dueAtIso,
      }

      const res = editingTask
        ? await updateTaskAction(editingTask.id, payload)
        : await createTaskAction(payload)

      if (res.error) {
        toast.error(res.error)
      } else if (res.success) {
        toast.success(res.success)
        setFormOpen(false)
      }
    } finally {
      setSaving(false)
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      const res = await deleteTaskAction(deleteTarget.id)
      if (res.error) {
        toast.error(res.error)
      } else if (res.success) {
        toast.success(res.success)
        setDeleteTarget(null)
      }
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="space-y-8">
      {/* 1. HEADER & AKSI UTAMA */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-[1.4375rem] leading-[1.25] font-semibold tracking-[-0.025em]">
            Tugas &amp; Reminder
          </h2>
          <p className="text-muted-foreground mt-1.5 text-sm leading-[1.618]">
            Daftar tugas kuliah, jadwal kuis kelas PPTI 26, dan pengingat to-do
            pribadi Anda.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={handleEnableNotifications}
            disabled={notifGranted}
          >
            {notifGranted ? (
              <>
                <BellRing className="size-4 text-emerald-600 dark:text-emerald-400" />
                Pengingat Aktif
              </>
            ) : (
              <>
                <Bell className="size-4" />
                Notifikasi Browser
              </>
            )}
          </Button>

          <Button onClick={openCreateDialog}>
            <Plus />
            {canManageClass ? 'Tambah Pengingat' : 'Tambah To-Do Pribadi'}
          </Button>
        </div>
      </div>

      {/* BANNER SETUP TABEL SUPABASE BILA BELUM DIJALANKAN */}
      {dbTableMissing && (
        <div className="bg-muted/40 flex items-start gap-3.5 rounded-xl border p-5">
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-amber-500" />
          <div className="space-y-1 text-sm">
            <p className="font-semibold">
              Aktifkan Tabel &amp; 5 Role di Supabase
            </p>
            <p className="text-muted-foreground text-xs leading-[1.6]">
              Jalankan isi file{' '}
              <code className="font-mono">
                supabase/migrations/20261205_five_roles_rbac.sql
              </code>{' '}
              pada menu <strong>SQL Editor</strong> di dashboard Supabase Anda.
            </p>
          </div>
        </div>
      )}

      {/* 2. RINGKASAN PROGRES SINGKAT */}
      <div className="bg-muted/40 grid gap-4 rounded-xl border p-5 sm:grid-cols-3">
        <div className="space-y-1">
          <span className="text-muted-foreground text-xs">
            Belum Dikerjakan
          </span>
          <p className="text-xl font-semibold tracking-[-0.02em] tabular-nums">
            {counts.pending} item
          </p>
        </div>

        <div className="space-y-1">
          <span className="text-muted-foreground text-xs">
            Tenggat &lt; 24 Jam / Terlewat
          </span>
          <p
            className={cn(
              'text-xl font-semibold tracking-[-0.02em] tabular-nums',
              counts.urgentSoon > 0 && 'text-amber-600 dark:text-amber-400'
            )}
          >
            {counts.urgentSoon} item
          </p>
        </div>

        <div className="space-y-1">
          <span className="text-muted-foreground text-xs">
            Sudah Anda Selesaikan
          </span>
          <p className="text-xl font-semibold tracking-[-0.02em] tabular-nums">
            {counts.completed} selesai
          </p>
        </div>
      </div>

      {/* 3. TATA LETAK SPLIT-VIEW: DAFTAR TUGAS (KIRI) & KALENDER DEADLINE (KANAN) */}
      <div className="grid items-start gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-8">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="w-full sm:w-44">
              <Select
                value={selectedCawu}
                onValueChange={(val) => {
                  setSelectedDate(null)
                  setSelectedCawu(val)
                }}
              >
                <SelectTrigger className="h-9">
                  <SelectValue placeholder="Pilih Cawu" />
                </SelectTrigger>
                <SelectContent>
                  {CAWU_LIST.map((c) => (
                    <SelectItem key={c} value={String(c)}>
                      Cawu {c}
                      {c === activeCawu ? ' (Aktif)' : ''}
                    </SelectItem>
                  ))}
                  <SelectItem value="all">Semua Cawu</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="relative w-full sm:w-60">
              <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
              <Input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari tugas atau matkul..."
                className="h-9 pl-9"
              />
            </div>
          </div>

          <Tabs
            value={tab}
            onValueChange={(v) => {
              setSelectedDate(null)
              setTab(v as FilterTab)
            }}
          >
            <TabsList className="h-auto flex-wrap sm:h-9">
              <TabsTrigger value="pending">
                Belum Selesai ({counts.pending})
              </TabsTrigger>
              <TabsTrigger value="class">
                Kelas ({counts.classCount})
              </TabsTrigger>
              <TabsTrigger value="personal">
                Pribadi ({counts.personalCount})
              </TabsTrigger>
              <TabsTrigger value="completed">
                Selesai ({counts.completed})
              </TabsTrigger>
            </TabsList>
          </Tabs>

          {selectedDate && (
            <div className="bg-muted/40 flex items-center justify-between gap-2 rounded-lg border px-3.5 py-2 text-xs">
              <span>
                Menampilkan deadline tugas pada tanggal{' '}
                <strong className="font-semibold">{selectedDate}</strong>
              </span>
              <button
                type="button"
                onClick={() => setSelectedDate(null)}
                className="text-muted-foreground hover:text-foreground inline-flex cursor-pointer items-center gap-1 font-medium"
              >
                <X className="size-3.5" />
                Tampilkan semua
              </button>
            </div>
          )}

          {/* 4. DAFTAR ITEM TUGAS & REMINDER */}
        {filteredTasks.length === 0 ? (
          <Card className="py-16 text-center">
            <CardContent className="flex flex-col items-center">
              <div className="bg-muted text-muted-foreground mb-3 flex size-10 items-center justify-center rounded-lg border">
                <CheckCheck className="size-5" />
              </div>
              <h3 className="text-base font-semibold">
                {tab === 'pending'
                  ? 'Semua Tugas Sudah Beres!'
                  : 'Belum Ada Pengingat di Kategori Ini'}
              </h3>
              <p className="text-muted-foreground mt-1.5 max-w-md text-sm leading-[1.6]">
                {tab === 'pending'
                  ? 'Tidak ada tanggungan tugas atau reminder yang tertunda saat ini.'
                  : 'Klik tombol Tambah Pengingat di kanan atas untuk mencatat tugas kelas atau to-do pribadi baru.'}
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-3">
            {filteredTasks.map((task) => {
              const isDone = Boolean(task.is_completed_by_me)
              const deadline = getDeadlineInfo(task.due_at, nowMs)
              const canEditOrDelete =
                task.scope === 'class'
                  ? canManageClass
                  : task.created_by === currentUserId

              return (
                <Card
                  key={task.id}
                  className={cn(
                    'py-4 transition-colors',
                    isDone && 'bg-muted/25 opacity-75'
                  )}
                >
                  <CardContent className="flex items-start gap-3.5">
                    <Checkbox
                      checked={isDone}
                      onCheckedChange={(val) =>
                        handleToggleCheck(task, Boolean(val))
                      }
                      className="mt-1 size-4.5"
                      aria-label={`Tandai ${task.title} selesai`}
                    />

                    <div className="min-w-0 flex-1 space-y-2">
                      {/* Baris Meta Badges & Tombol Edit/Hapus */}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {task.scope === 'class' && (
                            <Badge variant="outline" className="font-normal">
                              Cawu {normalizeCawu(task.cawu, 1)}
                            </Badge>
                          )}
                          <Badge variant="secondary">
                            {TASK_CATEGORY_LABELS[task.category]}
                          </Badge>

                          {task.subject_name && (
                            <Badge variant="outline" className="font-normal">
                              {task.subject_name}
                            </Badge>
                          )}

                          {task.scope === 'personal' ? (
                            <span className="text-muted-foreground inline-flex items-center gap-1 text-xs">
                              <Lock className="size-3" />
                              Pribadi
                            </span>
                          ) : (
                            <span className="text-muted-foreground inline-flex items-center gap-1 text-xs">
                              <Users className="size-3" />
                              Kelas
                              {(task.completed_count ?? 0) > 0 &&
                                ` • ${task.completed_count} selesai`}
                            </span>
                          )}

                          {task.priority === 'urgent' && !isDone && (
                            <Badge variant="destructive">Mendesak</Badge>
                          )}
                          {task.priority === 'high' && !isDone && (
                            <Badge variant="outline">Penting</Badge>
                          )}
                        </div>

                        <div className="flex items-center gap-1">
                          {task.link_url && (
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-7 px-2.5 text-xs"
                              asChild
                            >
                              <a
                                href={task.link_url}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                <ExternalLink className="size-3" />
                                Buka Tautan
                              </a>
                            </Button>
                          )}

                          {canEditOrDelete && (
                            <>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="text-muted-foreground hover:text-foreground size-7"
                                onClick={() => openEditDialog(task)}
                                title="Edit pengingat"
                              >
                                <Pencil className="size-3.5" />
                                <span className="sr-only">Edit</span>
                              </Button>

                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="text-muted-foreground hover:text-destructive size-7"
                                onClick={() => setDeleteTarget(task)}
                                title="Hapus pengingat"
                              >
                                <Trash2 className="size-3.5" />
                                <span className="sr-only">Hapus</span>
                              </Button>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Judul & Deskripsi */}
                      <div className="space-y-1">
                        <p
                          className={cn(
                            'text-base leading-snug font-semibold tracking-[-0.015em]',
                            isDone && 'text-muted-foreground line-through'
                          )}
                        >
                          {task.title}
                        </p>

                        {task.description && (
                          <p className="text-muted-foreground text-sm leading-[1.55] whitespace-pre-line">
                            {task.description}
                          </p>
                        )}
                      </div>

                      {/* Baris Deadline Countdown */}
                      {deadline && (
                        <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs">
                          <span
                            className={cn(
                              'inline-flex items-center gap-1.5 font-medium',
                              isDone
                                ? 'text-muted-foreground font-normal'
                                : deadline.urgency === 'overdue'
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : deadline.urgency === 'soon'
                                    ? 'text-amber-600 dark:text-amber-400'
                                    : 'text-muted-foreground'
                            )}
                          >
                            <Clock className="size-3.5" />
                            <span>Batas waktu: {deadline.formattedDate}</span>
                            {!isDone && (
                              <>
                                <span>&bull;</span>
                                <span>{deadline.countdownText}</span>
                              </>
                            )}
                          </span>
                        </div>
                      )}

                      {/* Reaction & Diskusi Komentar untuk Tugas/Reminder Kelas */}
                      {task.scope === 'class' && (
                        <EngagementBar
                          targetType="task"
                          targetId={task.id}
                          currentUserId={currentUserId}
                          isSuperAdmin={isSuperAdmin}
                          reactions={task.reactions}
                          comments={task.comments}
                          className="border-t pt-3"
                        />
                      )}
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        )}
        </div>

        {/* Kolom Kanan: Kalender Deadline & Jadwal Kelas */}
        <div className="lg:sticky lg:top-6 lg:col-span-4">
          <ModuleCalendarCard
            events={calendarEvents}
            todayKey={todayKey}
            primaryKind="task"
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
            title="Kalender Deadline"
            description="Klik tanggal untuk memfilter tenggat tugas"
          />
        </div>
      </div>

      {/* DIALOG 1: TAMBAH / EDIT PENGINGAT */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingTask
                ? 'Edit Pengingat'
                : canManageClass
                  ? 'Tambah Tugas / Reminder Baru'
                  : 'Tambah To-Do Pribadi'}
            </DialogTitle>
            <DialogDescription>
              {canManageClass
                ? 'Pilih cakupan Kelas PPTI 26 (terlihat seluruh kelas, ceklis masing-masing) atau To-Do Pribadi (hanya Anda yang melihat).'
                : 'To-Do pribadi ini hanya terlihat oleh akun Anda sendiri. Pengingat untuk seluruh kelas dikelola oleh Sekretaris.'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveTask} className="space-y-4">
            <div
              className={cn(
                'grid gap-4',
                canManageClass && scope === 'class'
                  ? 'sm:grid-cols-4'
                  : canManageClass
                    ? 'sm:grid-cols-3'
                    : 'sm:grid-cols-2'
              )}
            >
              {canManageClass && (
                <div className="space-y-2">
                  <Label>Cakupan</Label>
                  <Select
                    value={scope}
                    onValueChange={(v) => setScope(v as TaskScope)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="class">Kelas PPTI 26</SelectItem>
                      <SelectItem value="personal">To-Do Pribadi</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}

              {canManageClass && scope === 'class' && (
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
                          {c === activeCawu ? ' (Aktif)' : ''}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div className="space-y-2">
                <Label>Kategori</Label>
                <Select
                  value={category}
                  onValueChange={(v) => setCategory(v as TaskCategory)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="tugas">Tugas</SelectItem>
                    <SelectItem value="kuis">Kuis</SelectItem>
                    <SelectItem value="ujian">Ujian</SelectItem>
                    <SelectItem value="agenda">Agenda Kelas</SelectItem>
                    <SelectItem value="lainnya">Lainnya</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Prioritas</Label>
                <Select
                  value={priority}
                  onValueChange={(v) => setPriority(v as TaskPriority)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="normal">Normal</SelectItem>
                    <SelectItem value="high">Penting</SelectItem>
                    <SelectItem value="urgent">Mendesak</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="t-title">Judul yang Harus Dikerjakan</Label>
              <Input
                id="t-title"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Contoh: Kumpul Laporan Praktikum Modul 3"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="t-subj" className="text-muted-foreground">
                  Mata Kuliah (Opsional)
                </Label>
                <Input
                  id="t-subj"
                  value={subjectName}
                  onChange={(e) => setSubjectName(e.target.value)}
                  placeholder="Contoh: Basis Data"
                />
                {allSuggestions.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {allSuggestions.slice(0, 5).map((subj) => (
                      <button
                        key={subj}
                        type="button"
                        onClick={() => setSubjectName(subj)}
                        className="text-muted-foreground hover:text-foreground rounded border px-1.5 py-0.5 text-[11px] cursor-pointer"
                      >
                        {subj}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="t-due" className="text-muted-foreground">
                  Tenggat Waktu (Opsional)
                </Label>
                <Input
                  id="t-due"
                  type="datetime-local"
                  value={dueLocal}
                  onChange={(e) => setDueLocal(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="t-link" className="text-muted-foreground">
                Tautan Pengumpulan / Soal (Opsional)
              </Label>
              <Input
                id="t-link"
                type="url"
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                placeholder="https://..."
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="t-desc" className="text-muted-foreground">
                Catatan / Format Pengumpulan (Opsional)
              </Label>
              <Textarea
                id="t-desc"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Contoh: Format PDF NIM_Nama.pdf, dikumpulkan sebelum jam 23:59 WIB."
              />
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setFormOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="animate-spin" />}
                {editingTask ? 'Simpan Perubahan' : 'Simpan Pengingat'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* DIALOG 2: KONFIRMASI HAPUS PENGINGAT */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Hapus Pengingat Ini?</DialogTitle>
            <DialogDescription>
              Item{' '}
              <strong className="text-foreground font-medium">
                {deleteTarget?.title}
              </strong>{' '}
              akan dihapus{deleteTarget?.scope === 'class' ? ' dari papan kelas PPTI 26' : ''}.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setDeleteTarget(null)}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deleting}
              onClick={handleConfirmDelete}
            >
              {deleting && <Loader2 className="animate-spin" />}
              Hapus
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
