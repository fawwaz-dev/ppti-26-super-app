'use client'

import { useMemo, useState } from 'react'
import {
  BookOpen,
  Plus,
  Search,
  ExternalLink,
  Eye,
  Pencil,
  Trash2,
  Loader2,
  Calendar,
  AlertCircle,
  FileText,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  createCurriculumNoteAction,
  updateCurriculumNoteAction,
  deleteCurriculumNoteAction,
} from '@/app/actions/kurikulum'
import {
  toWibDateKey,
  type CalendarEventItem,
} from '@/lib/calendar-events'
import {
  extractYoutubeEmbedUrl,
  parseDocumentEmbed,
} from '@/lib/docs-embed'
import { PPTI26_OFFICIAL_SUBJECTS } from '@/lib/ppti26-schedule'
import type { CurriculumNote } from '@/lib/types'
import {
  CAWU_LIST,
  formatDateId,
  getInitials,
  normalizeCawu,
} from '@/lib/utils'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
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

interface KurikulumClientProps {
  notes: CurriculumNote[]
  activeCawu: number
  calendarEvents: CalendarEventItem[]
  todayKey: string
  initialNowMs: number
  currentUserId: string
  isSuperAdmin: boolean
  canManage: boolean
  dbTableMissing?: boolean
}

export function KurikulumClient({
  notes,
  activeCawu,
  calendarEvents,
  todayKey,
  initialNowMs,
  currentUserId,
  isSuperAdmin,
  canManage,
  dbTableMissing = false,
}: KurikulumClientProps) {
  const [selectedCawu, setSelectedCawu] = useState<string>(String(activeCawu))
  const [selectedSubject, setSelectedSubject] = useState<string>('__all__')
  const [query, setQuery] = useState('')
  const [selectedDate, setSelectedDate] = useState<string | null>(null)

  // Modal Form (Tambah / Edit)
  const [formOpen, setFormOpen] = useState(false)
  const [editingNote, setEditingNote] = useState<CurriculumNote | null>(null)
  const [formCawu, setFormCawu] = useState<string>(String(activeCawu))
  const [subjectName, setSubjectName] = useState('')
  const [sessionNumber, setSessionNumber] = useState('1')
  const [sessionDate, setSessionDate] = useState('')
  const [title, setTitle] = useState('')
  const [docUrl, setDocUrl] = useState('')
  const [videoUrl, setVideoUrl] = useState('')
  const [summary, setSummary] = useState('')
  const [saving, setSaving] = useState(false)

  // Modal Pratinjau Embed Google Docs
  const [previewNote, setPreviewNote] = useState<CurriculumNote | null>(null)

  // Modal Konfirmasi Hapus
  const [deleteTarget, setDeleteTarget] = useState<CurriculumNote | null>(null)
  const [deleting, setDeleting] = useState(false)

  // Catatan pada Cawu yang sedang dipilih (atau semua Cawu)
  const cawuFilteredNotes = useMemo(() => {
    if (selectedCawu === 'all') return notes
    const targetCawu = normalizeCawu(selectedCawu, activeCawu)
    return notes.filter((n) => normalizeCawu(n.cawu, 1) === targetCawu)
  }, [notes, selectedCawu, activeCawu])

  // Daftar mata kuliah unik pada Cawu terpilih untuk tab filter & quick-pick form
  const subjectStats = useMemo(() => {
    const counts = new Map<string, number>()
    for (const n of cawuFilteredNotes) {
      const clean = n.subject_name.trim()
      if (!clean) continue
      counts.set(clean, (counts.get(clean) ?? 0) + 1)
    }
    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => a.name.localeCompare(b.name, 'id'))
  }, [cawuFilteredNotes])

  const activeSubject =
    selectedSubject === '__all__' ||
    subjectStats.some((s) => s.name === selectedSubject)
      ? selectedSubject
      : '__all__'

  const filteredNotes = useMemo(() => {
    const q = query.trim().toLowerCase()
    const source = selectedDate ? notes : cawuFilteredNotes
    return source.filter((n) => {
      if (selectedDate) {
        const noteDateKey = toWibDateKey(n.session_date || n.created_at)
        if (noteDateKey !== selectedDate) return false
      } else if (
        activeSubject !== '__all__' &&
        n.subject_name !== activeSubject
      ) {
        return false
      }
      if (!q) return true
      return (
        n.subject_name.toLowerCase().includes(q) ||
        n.title.toLowerCase().includes(q) ||
        (n.summary ?? '').toLowerCase().includes(q) ||
        (n.session_number ? `pertemuan ${n.session_number}`.includes(q) : false)
      )
    })
  }, [notes, cawuFilteredNotes, activeSubject, query, selectedDate])

  function openCreateDialog() {
    setEditingNote(null)
    const defaultCawu =
      selectedCawu === 'all' ? String(activeCawu) : selectedCawu
    setFormCawu(defaultCawu)
    const defaultSubj = activeSubject !== '__all__' ? activeSubject : ''
    setSubjectName(defaultSubj)

    // Otomatis sarankan nomor pertemuan berikutnya bila mata kuliah dipilih
    if (defaultSubj) {
      const maxSession = notes
        .filter(
          (n) =>
            n.subject_name === defaultSubj &&
            String(normalizeCawu(n.cawu, 1)) === defaultCawu
        )
        .reduce((max, n) => Math.max(max, n.session_number ?? 0), 0)
      setSessionNumber(String(maxSession + 1))
    } else {
      setSessionNumber('1')
    }

    setSessionDate(new Date().toISOString().slice(0, 10))
    setTitle('')
    setDocUrl('')
    setVideoUrl('')
    setSummary('')
    setFormOpen(true)
  }

  function openEditDialog(note: CurriculumNote) {
    setEditingNote(note)
    setFormCawu(String(normalizeCawu(note.cawu, activeCawu)))
    setSubjectName(note.subject_name)
    setSessionNumber(note.session_number ? String(note.session_number) : '')
    setSessionDate(note.session_date ?? '')
    setTitle(note.title)
    setDocUrl(note.doc_url)
    setVideoUrl(note.video_url ?? '')
    setSummary(note.summary ?? '')
    setFormOpen(true)
  }

  function handlePickExistingSubject(subj: string) {
    setSubjectName(subj)
    if (!editingNote) {
      const maxSession = notes
        .filter(
          (n) =>
            n.subject_name === subj &&
            String(normalizeCawu(n.cawu, 1)) === formCawu
        )
        .reduce((max, n) => Math.max(max, n.session_number ?? 0), 0)
      setSessionNumber(String(maxSession + 1))
    }
  }

  async function handleSaveForm(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      const payload = {
        cawu: Number(formCawu),
        subjectName,
        sessionNumber: sessionNumber ? Number(sessionNumber) : null,
        sessionDate: sessionDate || null,
        title,
        summary,
        docUrl,
        videoUrl,
      }

      const res = editingNote
        ? await updateCurriculumNoteAction(editingNote.id, payload)
        : await createCurriculumNoteAction(payload)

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
      const res = await deleteCurriculumNoteAction(deleteTarget.id)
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

  const activePreviewEmbed = previewNote
    ? parseDocumentEmbed(previewNote.doc_url)
    : null

  return (
    <div className="space-y-8">
      {/* 1. HEADER & SATU-SATUNYA PRIMARY CTA */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-[1.4375rem] leading-[1.25] font-semibold tracking-[-0.025em]">
            Catatan Kurikulum
          </h2>
          <p className="text-muted-foreground mt-1.5 text-sm leading-[1.618]">
            Katalog catatan pertemuan kuliah, ringkasan materi, dan dokumen
            kolaboratif Google Docs kelas PPTI 26.
          </p>
        </div>

        {canManage && (
          <Button onClick={openCreateDialog} className="shrink-0">
            <Plus />
            Tambah Catatan
          </Button>
        )}
      </div>

      {/* BANNER BILA TABEL SUPABASE BELUM DIJALANKAN */}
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

      {/* 2. TATA LETAK SPLIT-VIEW: KATALOG CATATAN (KIRI) & KALENDER PERTEMUAN (KANAN) */}
      <div className="grid items-start gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-8">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="w-full sm:w-44">
              <Select
                value={selectedCawu}
                onValueChange={(val) => {
                  setSelectedDate(null)
                  setSelectedSubject('__all__')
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

            <div className="relative w-full sm:w-64">
              <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
              <Input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari mata kuliah atau topik..."
                className="h-9 pl-9"
              />
            </div>
          </div>

          {subjectStats.length > 0 && (
            <Tabs
              value={activeSubject}
              onValueChange={(val) => {
                setSelectedDate(null)
                setSelectedSubject(val)
              }}
            >
              <TabsList className="h-auto flex-wrap sm:h-9">
                <TabsTrigger value="__all__">
                  Semua Matkul ({cawuFilteredNotes.length})
                </TabsTrigger>
                {subjectStats.map((s) => (
                  <TabsTrigger key={s.name} value={s.name}>
                    {s.name} ({s.count})
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          )}

          {selectedDate && (
            <div className="bg-muted/40 flex items-center justify-between gap-2 rounded-lg border px-3.5 py-2 text-xs">
              <span>
                Menampilkan catatan pertemuan pada tanggal{' '}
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

          {/* 3. DAFTAR KARTU PERTEMUAN */}
          {filteredNotes.length === 0 ? (
        <Card className="py-16 text-center">
          <CardContent className="flex flex-col items-center">
            <div className="bg-muted text-muted-foreground mb-3 flex size-10 items-center justify-center rounded-lg border">
              <BookOpen className="size-5" />
            </div>
            <h3 className="text-base font-semibold">
              {notes.length === 0
                ? 'Belum Ada Catatan Kurikulum'
                : 'Tidak Ada Catatan yang Cocok'}
            </h3>
            <p className="text-muted-foreground mt-1.5 max-w-md text-sm leading-[1.6]">
              {notes.length === 0
                ? canManage
                  ? 'Klik tombol Tambah Catatan di kanan atas untuk menautkan Google Docs pertemuan beserta ringkasan poin penting.'
                  : 'Tim Kurikulum kelas PPTI 26 belum menambahkan catatan pertemuan kuliah.'
                : 'Coba ubah kata kunci pencarian atau pilih mata kuliah lain.'}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4">
          {filteredNotes.map((note) => {
            const parsedDoc = parseDocumentEmbed(note.doc_url)
            const companionYoutubeEmbed = note.video_url
              ? extractYoutubeEmbedUrl(note.video_url)
              : null
            const inlineYoutubeEmbed =
              parsedDoc.youtubeEmbedUrl || companionYoutubeEmbed
            const authorName =
              note.author?.full_name || note.author?.email || 'Anggota PPTI 26'
            const createdMs = new Date(note.created_at).getTime()
            const isRecentNote =
              !Number.isNaN(createdMs) &&
              initialNowMs - createdMs >= -86_400_000 &&
              initialNowMs - createdMs <= 3 * 86_400_000

            return (
              <Card key={note.id} className="py-5">
                <CardContent className="space-y-4">
                  {/* Baris Atas: Meta Mata Kuliah, Pertemuan & Tanggal */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline" className="font-normal">
                        Cawu {normalizeCawu(note.cawu, 1)}
                      </Badge>
                      <Badge variant="secondary">{note.subject_name}</Badge>
                      {note.session_number && (
                        <Badge variant="outline" className="font-normal">
                          Pertemuan {note.session_number}
                        </Badge>
                      )}
                      {isRecentNote && (
                        <Badge
                          variant="outline"
                          className="border-emerald-500/40 text-emerald-700 dark:text-emerald-300 font-medium"
                        >
                          Catatan Baru
                        </Badge>
                      )}
                      {note.session_date && (
                        <span className="text-muted-foreground inline-flex items-center gap-1 text-xs">
                          <Calendar className="size-3.5" />
                          {formatDateId(note.session_date)}
                        </span>
                      )}
                    </div>

                    {canManage && (
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="text-muted-foreground hover:text-foreground size-8"
                          onClick={() => openEditDialog(note)}
                          title="Edit catatan pertemuan"
                        >
                          <Pencil className="size-3.5" />
                          <span className="sr-only">Edit</span>
                        </Button>

                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="text-muted-foreground hover:text-destructive size-8"
                          onClick={() => setDeleteTarget(note)}
                          title="Hapus catatan pertemuan"
                        >
                          <Trash2 className="size-3.5" />
                          <span className="sr-only">Hapus</span>
                        </Button>
                      </div>
                    )}
                  </div>

                  {/* Judul & Ringkasan */}
                  <div className="space-y-1.5">
                    <h3 className="text-base leading-snug font-semibold tracking-[-0.015em]">
                      {note.title}
                    </h3>
                    {note.summary && (
                      <p className="text-muted-foreground text-sm leading-[1.618] whitespace-pre-line">
                        {note.summary}
                      </p>
                    )}
                  </div>

                  {/* Pemutar Video YouTube Langsung di Halaman Website */}
                  {inlineYoutubeEmbed && (
                    <div className="aspect-video w-full overflow-hidden rounded-lg border bg-black shadow-xs">
                      <iframe
                        src={inlineYoutubeEmbed}
                        title={`Video YouTube — ${note.title}`}
                        className="h-full w-full border-0"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                        referrerPolicy="strict-origin-when-cross-origin"
                        allowFullScreen
                      />
                    </div>
                  )}

                  {/* Baris Bawah: Kontributor + Aksi Baca Pratinjau & Buka Docs/YouTube */}
                  <div className="flex flex-col gap-3 border-t pt-3.5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="text-muted-foreground flex items-center gap-2 text-xs">
                      <Avatar className="size-5 border">
                        <AvatarFallback className="text-[10px]">
                          {getInitials(authorName)}
                        </AvatarFallback>
                      </Avatar>
                      <span>
                        Dicatat oleh{' '}
                        <strong className="text-foreground font-medium">
                          {authorName}
                        </strong>
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {parsedDoc.embedUrl && !parsedDoc.isYoutube && (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => setPreviewNote(note)}
                        >
                          <Eye className="size-3.5" />
                          Baca Pratinjau
                        </Button>
                      )}

                      <Button variant="outline" size="sm" asChild>
                        <a
                          href={parsedDoc.cleanExternalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <ExternalLink className="size-3.5" />
                          Buka {parsedDoc.providerLabel}
                        </a>
                      </Button>

                      {note.video_url && companionYoutubeEmbed && (
                        <Button variant="outline" size="sm" asChild>
                          <a
                            href={note.video_url}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <ExternalLink className="size-3.5" />
                            Buka YouTube
                          </a>
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* Reaction & Komentar Diskusi */}
                  <EngagementBar
                    targetType="curriculum"
                    targetId={note.id}
                    currentUserId={currentUserId}
                    isSuperAdmin={isSuperAdmin}
                    reactions={note.reactions}
                    comments={note.comments}
                    className="pt-1"
                  />
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}
        </div>

        {/* Kolom Kanan: Kalender Pertemuan & Indikator Catatan Baru */}
        <div className="lg:sticky lg:top-6 lg:col-span-4">
          <ModuleCalendarCard
            events={calendarEvents}
            todayKey={todayKey}
            primaryKind="curriculum"
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
            title="Kalender Kurikulum"
            description="Indikator pertemuan & catatan baru hari itu"
          />
        </div>
      </div>

      {/* DIALOG 1: TAMBAH / EDIT CATATAN KURIKULUM */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingNote
                ? 'Perbarui Catatan Pertemuan'
                : 'Tambah Catatan Kurikulum'}
            </DialogTitle>
            <DialogDescription>
              Tempel tautan Google Docs catatan tim kurikulum beserta informasi
              mata kuliah dan ringkasan singkatnya.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveForm} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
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

              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="c-subj">Mata Kuliah</Label>
                <Input
                  id="c-subj"
                  required
                  value={subjectName}
                  onChange={(e) => setSubjectName(e.target.value)}
                  placeholder="Contoh: Algoritma & Pemrograman"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-muted-foreground text-xs">
                Matkul PPTI 26:
              </span>
              {Array.from(
                new Set([
                  ...PPTI26_OFFICIAL_SUBJECTS,
                  ...subjectStats.map((s) => s.name),
                ])
              ).map((subjName) => (
                <button
                  key={subjName}
                  type="button"
                  onClick={() => handlePickExistingSubject(subjName)}
                  className={`rounded-md border px-2 py-0.5 text-xs transition-colors cursor-pointer ${
                    subjectName === subjName
                      ? 'bg-secondary text-secondary-foreground font-medium'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {subjName}
                </button>
              ))}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="c-sess">Pertemuan Ke-</Label>
                <Input
                  id="c-sess"
                  type="number"
                  min={1}
                  max={50}
                  value={sessionNumber}
                  onChange={(e) => setSessionNumber(e.target.value)}
                  placeholder="1"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="c-date">Tanggal Pertemuan</Label>
                <Input
                  id="c-date"
                  type="date"
                  value={sessionDate}
                  onChange={(e) => setSessionDate(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="c-title">Topik Bahasan Pertemuan</Label>
              <Input
                id="c-title"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Contoh: Pointer, Struct, dan Dynamic Memory Allocation"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="c-url">
                Tautan Google Docs / YouTube / Materi
              </Label>
              <Input
                id="c-url"
                type="url"
                value={docUrl}
                onChange={(e) => setDocUrl(e.target.value)}
                placeholder="https://docs.google.com/... atau https://youtu.be/..."
              />
              <p className="text-muted-foreground text-xs">
                Bisa diisi link <strong>Google Docs / Drive</strong> maupun link{' '}
                <strong>YouTube</strong> (video langsung dapat ditonton di
                halaman).
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="c-video" className="text-muted-foreground">
                Tautan Video YouTube Pendamping (Opsional — bila materi di atas
                berupa Google Docs)
              </Label>
              <Input
                id="c-video"
                type="url"
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=..."
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="c-summary" className="text-muted-foreground">
                Ringkasan Poin Penting / Info Tugas (Opsional)
              </Label>
              <Textarea
                id="c-summary"
                rows={3}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Tulis 2-3 poin inti materi, pengumuman kuis minggu depan, atau tenggat tugas..."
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
                {editingNote ? 'Simpan Perubahan' : 'Simpan Catatan'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* DIALOG 2: PEMBACA PRATINJAU GOOGLE DOCS LANGSUNG DI DALAM WEB */}
      <Dialog
        open={Boolean(previewNote)}
        onOpenChange={(open) => !open && setPreviewNote(null)}
      >
        <DialogContent className="flex max-h-[92svh] flex-col sm:max-w-4xl">
          <DialogHeader>
            <div className="flex flex-wrap items-center gap-2 pr-6">
              {previewNote && (
                <Badge variant="secondary">{previewNote.subject_name}</Badge>
              )}
              {previewNote?.session_number && (
                <Badge variant="outline" className="font-normal">
                  Pertemuan {previewNote.session_number}
                </Badge>
              )}
            </div>
            <DialogTitle className="pt-1">{previewNote?.title}</DialogTitle>
            {previewNote?.summary && (
              <DialogDescription className="line-clamp-2">
                {previewNote.summary}
              </DialogDescription>
            )}
          </DialogHeader>

          <div className="bg-muted/30 min-h-[60svh] flex-1 overflow-hidden rounded-lg border">
            {activePreviewEmbed?.embedUrl ? (
              <iframe
                src={activePreviewEmbed.embedUrl}
                title={previewNote?.title || 'Pratinjau Dokumen Kurikulum'}
                className="h-[62svh] w-full border-0 bg-white"
                allow="autoplay"
              />
            ) : (
              <div className="flex h-[40svh] flex-col items-center justify-center p-6 text-center">
                <FileText className="text-muted-foreground mb-2 size-8" />
                <p className="text-sm font-medium">
                  Pratinjau langsung tidak tersedia untuk tautan ini
                </p>
                <p className="text-muted-foreground mt-1 text-xs">
                  Klik tombol Buka Dokumen Asli di bawah untuk membacanya di tab
                  baru.
                </p>
              </div>
            )}
          </div>

          <DialogFooter className="flex-row items-center justify-between sm:justify-between">
            <span className="text-muted-foreground hidden text-xs sm:inline">
              Jika dokumen tidak tampil, pastikan akses Google Docs sudah{' '}
              <em>Anyone with the link</em>.
            </span>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setPreviewNote(null)}
              >
                Tutup
              </Button>
              {activePreviewEmbed && (
                <Button asChild>
                  <a
                    href={activePreviewEmbed.cleanExternalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <ExternalLink className="size-4" />
                    Buka di {activePreviewEmbed.providerLabel}
                  </a>
                </Button>
              )}
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DIALOG 3: KONFIRMASI HAPUS CATATAN */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Hapus Catatan Pertemuan?</DialogTitle>
            <DialogDescription>
              Catatan{' '}
              <strong className="text-foreground font-medium">
                {deleteTarget?.subject_name} — {deleteTarget?.title}
              </strong>{' '}
              akan dihapus dari katalog PPTI 26 (file Google Docs asli tidak
              akan terhapus).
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
              Hapus Catatan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
