import { Suspense } from 'react'
import Link from 'next/link'
import {
  ArrowRight,
  Upload,
  FileSpreadsheet,
  AlertCircle,
  ShieldAlert,
  TrendingUp,
  TrendingDown,
} from 'lucide-react'
import { requireProfile } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import {
  formatDateId,
  formatRupiah,
  isBillableRole,
  isStaffRole,
} from '@/lib/utils'
import { getServerNowMs } from '@/lib/task-utils'
import type { ClassSettings, Transaction } from '@/lib/types'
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
import { LedgerTable } from '@/components/ledger-table'
import { KasDashboardCharts } from '@/components/kas-charts'

async function BukuKasContent() {
  const profile = await requireProfile()
  const supabase = await createClient()

  const [
    { data: settingsData },
    { data: transactionsData },
    { data: activePeriods },
    { data: mySubmissions },
    { data: activeDisbursements },
    { data: myNeedReceipt },
  ] = await Promise.all([
    supabase.from('class_settings').select('*').eq('id', 1).maybeSingle(),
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
      .select('id, title, amount, status')
      .in('status', ['approved', 'receipt_uploaded']),
    supabase
      .from('expense_requests')
      .select('id, title, amount')
      .eq('requested_by', profile.id)
      .eq('status', 'approved'),
  ])

  const settings = (settingsData as ClassSettings | null) ?? null
  const transactions = (transactionsData as Transaction[] | null) ?? []

  const totalIncome = transactions
    .filter((t) => t.type === 'income')
    .reduce((sum, t) => sum + Number(t.amount), 0)

  const totalExpense = transactions
    .filter((t) => t.type === 'expense')
    .reduce((sum, t) => sum + Number(t.amount), 0)

  const currentBalance = totalIncome - totalExpense

  const pendingDisbursementTotal = (activeDisbursements ?? []).reduce(
    (sum, r) => sum + Number(r.amount),
    0
  )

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
  const referenceDateIso = new Date(getServerNowMs()).toISOString()

  return (
    <div className="space-y-8">
      {/* 1. HEADER BUKU KAS & SATU-SATUNYA PRIMARY CTA */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-[1.4375rem] leading-[1.25] font-semibold tracking-[-0.025em]">
            Buku Kas &amp; Anggaran
          </h2>
          <p className="text-muted-foreground mt-1.5 text-sm leading-[1.618]">
            {settings?.class_subtitle ||
              'Ringkasan saldo, visualisasi arus kas, dan riwayat mutasi keuangan kelas PPTI 26.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button variant="outline" asChild>
            <Link href="/pengajuan">
              <FileSpreadsheet />
              Ajukan Dana
            </Link>
          </Button>
          {isBillable ? (
            !hasUnpaid && (
              <Button asChild>
                <Link href="/bayar">
                  <Upload />
                  Bayar Kas
                </Link>
              </Button>
            )
          ) : (
            isStaffRole(profile.role) && (
              <Button asChild>
                <Link href="/admin">
                  <ShieldAlert />
                  Panel Pengurus
                </Link>
              </Button>
            )
          )}
        </div>
      </div>

      {/* 2. TINDAKAN KEUANGAN MENDESAK */}
      {(hasUnpaid || needReceiptList.length > 0) && (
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
                      Tagihan Kas Anda Belum Dibayar:{' '}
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
                  Anda memiliki {needReceiptList.length} pencairan dana yang
                  wajib unggah nota belanja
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
        </div>
      )}

      {/* 3. RINGKASAN SALDO & ARUS KAS */}
      <div className="grid gap-5 lg:grid-cols-12">
        <Card className="from-primary/5 to-card dark:bg-card justify-between bg-gradient-to-t lg:col-span-5">
          <CardHeader>
            <CardDescription>Saldo Kas Kelas</CardDescription>
            <CardTitle className="pt-1 text-3xl leading-none font-semibold tracking-[-0.03em] tabular-nums">
              {formatRupiah(currentBalance)}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-muted-foreground text-xs leading-[1.55]">
              {pendingDisbursementTotal > 0
                ? `${formatRupiah(pendingDisbursementTotal)} sedang dicairkan dan menunggu nota belanja.`
                : 'Selisih bersih kas masuk terverifikasi dan kas keluar.'}
            </p>
          </CardContent>
        </Card>

        <div className="grid gap-5 sm:grid-cols-3 lg:col-span-7">
          <Card className="justify-between py-5">
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardDescription>Total Kas Masuk</CardDescription>
                <TrendingUp className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              </div>
              <CardTitle className="text-xl leading-tight font-semibold tracking-[-0.02em] tabular-nums">
                {formatRupiah(totalIncome)}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-muted-foreground text-xs">
                Iuran rutin &amp; pemasukan lain
              </p>
            </CardContent>
          </Card>

          <Card className="justify-between py-5">
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardDescription>Total Kas Keluar</CardDescription>
                <TrendingDown className="size-4 shrink-0 text-rose-600 dark:text-rose-400" />
              </div>
              <CardTitle className="text-xl leading-tight font-semibold tracking-[-0.02em] tabular-nums">
                {formatRupiah(totalExpense)}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-muted-foreground text-xs">
                Pengeluaran tercatat
              </p>
            </CardContent>
          </Card>

          <Card className="justify-between py-5">
            <CardHeader>
              <CardDescription>
                {isBillable ? 'Status Iuran Saya' : 'Kewajiban Iuran'}
              </CardDescription>
              <CardTitle className="text-xl leading-tight font-semibold tracking-[-0.02em] tabular-nums">
                {!isBillable
                  ? 'Bebas Iuran'
                  : hasUnpaid
                    ? `${unpaidActivePeriods.length} Belum`
                    : 'Lunas'}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Link
                href="/iuran"
                className="text-muted-foreground hover:text-foreground text-xs underline decoration-muted-foreground/60 underline-offset-4 transition-colors hover:decoration-foreground"
              >
                Lihat ceklis kelas &rarr;
              </Link>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* 4. GRAFIK ARUS KAS & ALOKASI DANA */}
      <KasDashboardCharts
        transactions={transactions}
        currentBalance={currentBalance}
        pendingDisbursementTotal={pendingDisbursementTotal}
        referenceDateIso={referenceDateIso}
      />

      {/* 5. BUKU BESAR MUTASI KAS */}
      <div className="space-y-4">
        <div>
          <h3 className="text-base leading-snug font-semibold tracking-[-0.015em]">
            Buku Besar Mutasi Kas
          </h3>
          <p className="text-muted-foreground mt-1 text-sm">
            Riwayat lengkap setiap transaksi masuk dan keluar beserta lampiran
            bukti asli.
          </p>
        </div>
        <LedgerTable transactions={transactions} />
      </div>
    </div>
  )
}

function BukuKasSkeleton() {
  return (
    <div className="space-y-8">
      <Skeleton className="h-14 w-64" />
      <div className="grid gap-5 lg:grid-cols-12">
        <Skeleton className="h-40 lg:col-span-5" />
        <div className="grid gap-5 sm:grid-cols-3 lg:col-span-7">
          <Skeleton className="h-40" />
          <Skeleton className="h-40" />
          <Skeleton className="h-40" />
        </div>
      </div>
      <Skeleton className="h-80 w-full" />
    </div>
  )
}

export default function BukuKasPage() {
  return (
    <Suspense fallback={<BukuKasSkeleton />}>
      <BukuKasContent />
    </Suspense>
  )
}
