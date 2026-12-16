import { Suspense } from 'react'
import Link from 'next/link'
import {
  ArrowRight,
  AlertCircle,
  ShieldAlert,
  ListTodo,
  BookOpen,
  Wallet,
  Clock,
  ExternalLink,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Users,
  CalendarRange,
} from 'lucide-react'
import { requireProfile } from '@/lib/auth'
import { toWibDateKey } from '@/lib/calendar-events'
import {
  getPpti26SessionsForDate,
  isBuiltinPpti26Holiday,
} from '@/lib/ppti26-schedule'
import { createClient } from '@/lib/supabase/server'
import {
  cn,
  formatDateId,
  formatRupiah,
  isBillableRole,
  isStaffRole,
  normalizeCawu,
} from '@/lib/utils'
import {
  getDeadlineInfo,
  getServerNowMs,
  TASK_CATEGORY_LABELS,
} from '@/lib/task-utils'
import type {
  ClassTask,
  CurriculumNote,
  Transaction,
} from '@/lib/types'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'

async function HomeOverviewContent() {
  const profile = await requireProfile()
  const supabase = await createClient()

  const [
    { data: settingsData },
    { data: transactionsData },
    { data: activePeriods },
    { data: mySubmissions },
    { data: myNeedReceipt },
    { data: rawTasks },
    { data: myTaskCompletions },
    { data: rawNotes },
    { count: totalMembersCount },
    adminCounts,
  ] = await Promise.all([
    supabase.from('class_settings').select('active_cawu').eq('id', 1).maybeSingle(),
    supabase
      .from('transactions')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200),
    supabase
      .from('billing_periods')
      .select('id, name, amount, due_date')
      .eq('is_active', true)
      .order('created_at', { ascending: false }),
    supabase
      .from('income_submissions')
      .select('billing_period_id, status')
      .eq('user_id', profile.id)
      .in('status', ['approved', 'pending']),
    supabase
      .from('expense_requests')
      .select('id, title, amount')
      .eq('requested_by', profile.id)
      .eq('status', 'approved'),
    supabase
      .from('class_tasks')
      .select('*')
      .order('due_at', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: false }),
    supabase
      .from('task_completions')
      .select('task_id')
      .eq('user_id', profile.id),
    supabase
      .from('curriculum_notes')
      .select('*')
      .order('session_date', { ascending: false, nullsFirst: false })
      .order('session_number', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false }),
    supabase
      .from('profiles')
      .select('*', { count: 'exact', head: true })
      .neq('role', 'admin'),
    isStaffRole(profile.role)
      ? Promise.all([
          supabase
            .from('income_submissions')
            .select('*', { count: 'exact', head: true })
            .eq('status', 'pending'),
          supabase
            .from('expense_requests')
            .select('*', { count: 'exact', head: true })
            .in('status', ['pending', 'receipt_uploaded']),
        ])
      : Promise.resolve([{ count: 0 }, { count: 0 }]),
  ])

  const transactions = (transactionsData as Transaction[] | null) ?? []
  const currentBalance = transactions.reduce(
    (acc, t) =>
      t.type === 'income' ? acc + Number(t.amount) : acc - Number(t.amount),
    0
  )
  const latestTransactions = transactions.slice(0, 4)

  const isBillable = isBillableRole(profile.role)
  const paidOrPendingPeriodIds = new Set(
    (mySubmissions ?? [])
      .map((s) => s.billing_period_id)
      .filter((id): id is string => Boolean(id))
  )
  const unpaidActivePeriods = isBillable
    ? (activePeriods ?? []).filter((p) => !paidOrPendingPeriodIds.has(p.id))
    : []
  const unpaidTotal = unpaidActivePeriods.reduce(
    (sum, p) => sum + Number(p.amount),
    0
  )
  const hasUnpaid = isBillable && unpaidActivePeriods.length > 0

  const needReceiptList = myNeedReceipt ?? []
  const pendingAdminTotal =
    (adminCounts[0].count ?? 0) + (adminCounts[1].count ?? 0)

  const nowMs = getServerNowMs()
  const todayWibKey =
    toWibDateKey(new Date(nowMs).toISOString()) ?? '2026-12-16'
  const todayHoliday = isBuiltinPpti26Holiday(todayWibKey)
  const todayClasses = getPpti26SessionsForDate(todayWibKey)
  const activeCawu = normalizeCawu(
    (settingsData as { active_cawu?: number | null } | null)?.active_cawu,
    1
  )

  // Tugas & Reminder metrics (Cawu aktif + To-Do pribadi)
  const completedTaskIds = new Set(
    ((myTaskCompletions ?? []) as { task_id: string }[]).map((c) => c.task_id)
  )
  const allTasks = (rawTasks as ClassTask[] | null) ?? []
  const pendingTasks = allTasks.filter(
    (t) =>
      !completedTaskIds.has(t.id) &&
      (t.scope === 'personal' || normalizeCawu(t.cawu, 1) === activeCawu)
  )
  const upcomingTasks = pendingTasks.slice(0, 4)

  // Catatan Kurikulum metrics (Cawu aktif)
  const allNotes = (rawNotes as CurriculumNote[] | null) ?? []
  const notes = allNotes.filter((n) => normalizeCawu(n.cawu, 1) === activeCawu)
  const uniqueSubjectsCount = new Set(
    notes.map((n) => n.subject_name.trim()).filter(Boolean)
  ).size
  const latestNotes = notes.slice(0, 4)

  const firstName = (profile.full_name || profile.email.split('@')[0])
    .trim()
    .split(/\s+/)[0]

  return (
    <div className="space-y-8">
      {/* 1. HEADER BERANDA SUPER APP PPTI 26 */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-[1.4375rem] leading-[1.25] font-semibold tracking-[-0.025em]">
              Halo, {firstName}
            </h2>
            <Badge variant="secondary" className="font-normal">
              Cawu {activeCawu}
            </Badge>
          </div>
          <p className="text-muted-foreground mt-1.5 text-sm leading-[1.618]">
            Pusat aktivitas akademik, pengingat tugas, catatan pertemuan, dan
            keuangan kelas PPTI 26.
          </p>
        </div>

        {/* Satu Primary CTA kontekstual sesuai prioritas utama pengguna */}
        {!hasUnpaid && (
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" asChild>
              <Link href="/kurikulum">
                <BookOpen />
                Catatan Kurikulum
              </Link>
            </Button>
            <Button asChild>
              <Link href="/tugas">
                <ListTodo />
                Tugas &amp; Reminder
              </Link>
            </Button>
          </div>
        )}
      </div>

      {/* 2. PEMBERITAHUAN TINDAKAN MENDESAK (Hanya muncul bila ada tanggungan penting) */}
      {(hasUnpaid || needReceiptList.length > 0 || pendingAdminTotal > 0) && (
        <div className="grid gap-3">
          {hasUnpaid && (
            <div className="bg-card flex flex-col gap-4 rounded-xl border p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3.5">
                <div className="bg-muted mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg border">
                  <AlertCircle className="size-4 text-amber-500" />
                </div>
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold">
                      Tagihan Kas Belum Dibayar:{' '}
                      <span className="tabular-nums">
                        {formatRupiah(unpaidTotal)}
                      </span>
                    </p>
                    <Badge variant="secondary" className="font-normal">
                      {unpaidActivePeriods.length} periode aktif
                    </Badge>
                  </div>
                  <p className="text-muted-foreground text-xs leading-[1.5]">
                    Periode terdekat: {unpaidActivePeriods[0].name}
                    {unpaidActivePeriods[0].due_date
                      ? ` (Jatuh tempo ${formatDateId(unpaidActivePeriods[0].due_date)})`
                      : ''}
                  </p>
                </div>
              </div>

              <Button asChild className="shrink-0">
                <Link href={`/bayar?period=${unpaidActivePeriods[0].id}`}>
                  Bayar Kas Sekarang
                  <ArrowRight />
                </Link>
              </Button>
            </div>
          )}

          {needReceiptList.length > 0 && (
            <div className="bg-muted/40 flex flex-col gap-3 rounded-xl border px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-0.5">
                <p className="text-sm font-medium">
                  {needReceiptList.length} pencairan dana Anda wajib unggah nota
                  belanja
                </p>
                <p className="text-muted-foreground text-xs">
                  &ldquo;{needReceiptList[0].title}&rdquo; &bull; Unggah struk
                  agar tercatat resmi di buku kas.
                </p>
              </div>
              <Button variant="outline" size="sm" asChild className="shrink-0">
                <Link href="/pengajuan">Unggah Nota</Link>
              </Button>
            </div>
          )}

          {pendingAdminTotal > 0 && (
            <div className="bg-muted/40 flex flex-col gap-3 rounded-xl border px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <ShieldAlert className="text-muted-foreground size-4 shrink-0" />
                <p className="text-sm">
                  <span className="font-medium">
                    {pendingAdminTotal} antrean verifikasi kas
                  </span>{' '}
                  <span className="text-muted-foreground">
                    menunggu persetujuan pengurus.
                  </span>
                </p>
              </div>
              <Button variant="outline" size="sm" asChild className="shrink-0">
                <Link href="/admin">Buka Panel Pengurus</Link>
              </Button>
            </div>
          )}
        </div>
      )}

      {/* 3. RINGKASAN 4 PILAR EKOSISTEM PPTI 26 */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Pilar 1: Tugas & Reminder */}
        <Card className="justify-between py-5">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardDescription>Tugas Belum Selesai</CardDescription>
              <ListTodo className="text-muted-foreground size-4 shrink-0" />
            </div>
            <CardTitle className="text-2xl leading-tight font-semibold tracking-[-0.025em] tabular-nums">
              {pendingTasks.length === 0
                ? '0 Tugas'
                : `${pendingTasks.length} Tugas`}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Link
              href="/tugas"
              className="text-muted-foreground hover:text-foreground text-xs underline decoration-muted-foreground/60 underline-offset-4 transition-colors hover:decoration-foreground"
            >
              Buka daftar tugas &rarr;
            </Link>
          </CardContent>
        </Card>

        {/* Pilar 2: Catatan Kurikulum */}
        <Card className="justify-between py-5">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardDescription>Catatan Kurikulum</CardDescription>
              <BookOpen className="text-muted-foreground size-4 shrink-0" />
            </div>
            <CardTitle className="text-2xl leading-tight font-semibold tracking-[-0.025em] tabular-nums">
              {notes.length} Pertemuan
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Link
              href="/kurikulum"
              className="text-muted-foreground hover:text-foreground text-xs underline decoration-muted-foreground/60 underline-offset-4 transition-colors hover:decoration-foreground"
            >
              {uniqueSubjectsCount > 0
                ? `${uniqueSubjectsCount} mata kuliah tercatat →`
                : 'Tambah catatan pertama →'}
            </Link>
          </CardContent>
        </Card>

        {/* Pilar 3: Saldo Kas Kelas */}
        <Card className="justify-between py-5">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardDescription>Saldo Kas Kelas</CardDescription>
              <Wallet className="text-muted-foreground size-4 shrink-0" />
            </div>
            <CardTitle className="text-2xl leading-tight font-semibold tracking-[-0.025em] tabular-nums">
              {formatRupiah(currentBalance)}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Link
              href="/kas"
              className="text-muted-foreground hover:text-foreground text-xs underline decoration-muted-foreground/60 underline-offset-4 transition-colors hover:decoration-foreground"
            >
              Buka buku kas &amp; grafik &rarr;
            </Link>
          </CardContent>
        </Card>

        {/* Pilar 4: Status Iuran (untuk Member/Bendahara) atau Anggota Kelas (untuk Admin) */}
        <Card className="justify-between py-5">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardDescription>
                {isBillable ? 'Status Iuran Saya' : 'Anggota Wajib Kas'}
              </CardDescription>
              {isBillable ? (
                <CheckCircle2 className="text-muted-foreground size-4 shrink-0" />
              ) : (
                <Users className="text-muted-foreground size-4 shrink-0" />
              )}
            </div>
            <CardTitle className="text-2xl leading-tight font-semibold tracking-[-0.025em] tabular-nums">
              {!isBillable
                ? `${totalMembersCount ?? 0} Anggota`
                : hasUnpaid
                  ? `${unpaidActivePeriods.length} Belum`
                  : 'Lunas'}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Link
              href={isBillable ? '/iuran' : '/admin?tab=members'}
              className="text-muted-foreground hover:text-foreground text-xs underline decoration-muted-foreground/60 underline-offset-4 transition-colors hover:decoration-foreground"
            >
              {isBillable ? 'Lihat ceklis iuran →' : 'Kelola master anggota →'}
            </Link>
          </CardContent>
        </Card>
      </div>

      {/* 3B. JADWAL PERKULIAHAN HARI INI — KHUSUS PPTI BCA BATCH 26 */}
      <Card className="py-5">
        <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-0.5">
            <CardTitle className="flex items-center gap-2 text-base">
              <CalendarRange className="size-4" />
              <span>Jadwal Kuliah Hari Ini (PPTI 26)</span>
            </CardTitle>
            <CardDescription>
              Sesi perkuliahan resmi PPTI BCA Batch 26 hari ini
            </CardDescription>
          </div>
          <Link
            href="/kalender"
            className="text-muted-foreground hover:text-foreground text-xs underline decoration-muted-foreground/60 underline-offset-4 transition-colors hover:decoration-foreground"
          >
            Buka kalender pendidikan &rarr;
          </Link>
        </CardHeader>

        <CardContent>
          {todayHoliday ? (
            <p className="text-sm font-medium text-rose-600 dark:text-rose-400">
              Libur Akademik Hari Ini: {todayHoliday.title}
            </p>
          ) : todayClasses.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              Tidak ada sesi kuliah terjadwal hari ini (akhir pekan / waktu
              pembelajaran mandiri Beelingua).
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {todayClasses.map((cls) => (
                <Link
                  key={cls.id}
                  href="/kalender"
                  className="hover:bg-muted/40 space-y-1.5 rounded-lg border p-3.5 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="secondary" className="text-[11px]">
                      Shift {cls.shift}
                    </Badge>
                    <span className="text-muted-foreground font-mono text-[11px] tabular-nums">
                      {cls.timeRange} WIB
                    </span>
                  </div>
                  <p className="text-sm font-semibold">{cls.displayTitle}</p>
                  <p className="text-muted-foreground truncate text-xs">
                    {cls.lecturers.map((l) => l.name).join(' & ')}
                  </p>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 4. DUA KOLOM AKTIVITAS AKADEMIK: TUGAS TERDEKAT & CATATAN KURIKULUM TERBARU */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Kolom Kiri (7/12): Tenggat & Tugas Terdekat */}
        <Card className="flex flex-col justify-between lg:col-span-7">
          <CardHeader className="flex flex-row items-start justify-between gap-3">
            <div className="space-y-1">
              <CardTitle>Tenggat &amp; Pengingat Terdekat</CardTitle>
              <CardDescription>
                Daftar tugas kuliah, kuis kelas, dan to-do pribadi yang belum
                selesai
              </CardDescription>
            </div>
            <Link
              href="/tugas"
              className="text-muted-foreground hover:text-foreground shrink-0 text-xs underline decoration-muted-foreground/60 underline-offset-4 transition-colors hover:decoration-foreground"
            >
              Semua &rarr;
            </Link>
          </CardHeader>

          <CardContent className="flex-1">
            {upcomingTasks.length === 0 ? (
              <div className="bg-muted/20 flex h-full min-h-44 flex-col items-center justify-center rounded-lg border border-dashed p-6 text-center">
                <CheckCircle2 className="text-muted-foreground mb-2 size-6" />
                <p className="text-sm font-medium">
                  Semua tugas sudah terselesaikan
                </p>
                <p className="text-muted-foreground mt-0.5 text-xs">
                  Tambahkan pengingat baru di menu Tugas &amp; Reminder bila ada
                  agenda kelas.
                </p>
              </div>
            ) : (
              <div className="divide-y rounded-lg border">
                {upcomingTasks.map((t) => {
                  const dl = getDeadlineInfo(t.due_at, nowMs)
                  return (
                    <Link
                      key={t.id}
                      href="/tugas"
                      className="hover:bg-muted/40 flex flex-col gap-1.5 px-4 py-3 transition-colors sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge
                            variant="secondary"
                            className="px-1.5 py-0 text-[11px]"
                          >
                            {TASK_CATEGORY_LABELS[t.category]}
                          </Badge>
                          {t.subject_name && (
                            <span className="text-muted-foreground text-xs">
                              {t.subject_name}
                            </span>
                          )}
                        </div>
                        <p className="truncate text-sm font-medium">{t.title}</p>
                      </div>

                      {dl ? (
                        <span
                          className={cn(
                            'inline-flex shrink-0 items-center gap-1.5 text-xs font-medium',
                            dl.urgency === 'overdue'
                              ? 'text-rose-600 dark:text-rose-400'
                              : dl.urgency === 'soon'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-muted-foreground font-normal'
                          )}
                        >
                          <Clock className="size-3.5" />
                          {dl.formattedDate} ({dl.countdownText})
                        </span>
                      ) : (
                        <span className="text-muted-foreground shrink-0 text-xs">
                          Tanpa tenggat
                        </span>
                      )}
                    </Link>
                  )
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Kolom Kanan (5/12): Catatan Kurikulum Terbaru */}
        <Card className="flex flex-col justify-between lg:col-span-5">
          <CardHeader className="flex flex-row items-start justify-between gap-3">
            <div className="space-y-1">
              <CardTitle>Catatan Kurikulum Terbaru</CardTitle>
              <CardDescription>
                Arsip pertemuan &amp; dokumen materi terbaru
              </CardDescription>
            </div>
            <Link
              href="/kurikulum"
              className="text-muted-foreground hover:text-foreground shrink-0 text-xs underline decoration-muted-foreground/60 underline-offset-4 transition-colors hover:decoration-foreground"
            >
              Semua &rarr;
            </Link>
          </CardHeader>

          <CardContent className="flex-1">
            {latestNotes.length === 0 ? (
              <div className="bg-muted/20 flex h-full min-h-44 flex-col items-center justify-center rounded-lg border border-dashed p-6 text-center">
                <BookOpen className="text-muted-foreground mb-2 size-6" />
                <p className="text-sm font-medium">Belum ada catatan kuliah</p>
                <p className="text-muted-foreground mt-0.5 text-xs">
                  Tempel tautan Google Docs pertemuan pertama di menu Catatan
                  Kurikulum.
                </p>
              </div>
            ) : (
              <div className="divide-y rounded-lg border">
                {latestNotes.map((note) => (
                  <div
                    key={note.id}
                    className="flex items-start justify-between gap-3 px-4 py-3"
                  >
                    <Link
                      href="/kurikulum"
                      className="min-w-0 flex-1 space-y-0.5 group"
                    >
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <span className="text-muted-foreground font-medium">
                          {note.subject_name}
                        </span>
                        {note.session_number && (
                          <span className="text-muted-foreground">
                            &bull; Pertemuan {note.session_number}
                          </span>
                        )}
                      </div>
                      <p className="group-hover:underline truncate text-sm font-medium">
                        {note.title}
                      </p>
                    </Link>

                    <a
                      href={note.doc_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-muted-foreground hover:text-foreground mt-0.5 shrink-0 p-1 transition-colors"
                      title="Buka dokumen asli"
                    >
                      <ExternalLink className="size-3.5" />
                      <span className="sr-only">Buka Docs</span>
                    </a>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* 5. MUTASI KAS TERAKHIR (Ringkas, tidak mendominasi halaman Beranda) */}
      <Card>
        <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-0.5">
            <CardTitle>Mutasi Kas Terakhir</CardTitle>
            <CardDescription>
              Transaksi pemasukan dan pengeluaran terbaru kelas PPTI 26
            </CardDescription>
          </div>
          <Link
            href="/kas"
            className="text-muted-foreground hover:text-foreground text-xs underline decoration-muted-foreground/60 underline-offset-4 transition-colors hover:decoration-foreground"
          >
            Lihat grafik &amp; buku kas lengkap &rarr;
          </Link>
        </CardHeader>

        <CardContent>
          {latestTransactions.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              Belum ada mutasi kas yang tercatat.
            </p>
          ) : (
            <div className="divide-y rounded-lg border">
              {latestTransactions.map((tx) => {
                const isIncome = tx.type === 'income'
                return (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between gap-3 px-4 py-3"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="bg-muted flex size-8 shrink-0 items-center justify-center rounded-md border">
                        {isIncome ? (
                          <ArrowDownLeft className="size-4 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <ArrowUpRight className="size-4 text-rose-600 dark:text-rose-400" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">
                          {tx.description}
                        </p>
                        <p className="text-muted-foreground text-xs">
                          {formatDateId(tx.created_at, true)}
                        </p>
                      </div>
                    </div>

                    <span
                      className={cn(
                        'shrink-0 text-sm font-semibold tabular-nums',
                        isIncome
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-foreground'
                      )}
                    >
                      {isIncome ? '+' : '-'}
                      {formatRupiah(tx.amount)}
                    </span>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function HomeOverviewSkeleton() {
  return (
    <div className="space-y-8">
      <Skeleton className="h-14 w-64" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Skeleton className="h-32" />
        <Skeleton className="h-32" />
        <Skeleton className="h-32" />
        <Skeleton className="h-32" />
      </div>
      <div className="grid gap-5 lg:grid-cols-12">
        <Skeleton className="h-72 lg:col-span-7" />
        <Skeleton className="h-72 lg:col-span-5" />
      </div>
    </div>
  )
}

export default function HomePage() {
  return (
    <Suspense fallback={<HomeOverviewSkeleton />}>
      <HomeOverviewContent />
    </Suspense>
  )
}
