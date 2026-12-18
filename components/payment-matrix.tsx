'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import {
  CheckCircle2,
  Loader,
  CircleDashed,
  Search,
  ArrowRight,
  Calendar,
} from 'lucide-react'
import type { BillingPeriod, IncomeSubmission, Profile } from '@/lib/types'
import { formatProfileHandle } from '@/lib/username-auth'
import {
  toWibDateKey,
  type CalendarEventItem,
} from '@/lib/calendar-events'
import {
  formatDateId,
  formatRupiah,
  getInitials,
  PERIOD_TYPE_LABELS,
  ROLE_LABELS,
} from '@/lib/utils'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Progress } from '@/components/ui/progress'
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
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { IncomeStatusBadge } from './status-badge'
import { PeriodComparisonChart } from './period-bar-chart'
import { ModuleCalendarCard } from './module-calendar'

interface PaymentMatrixProps {
  periods: BillingPeriod[]
  members: Profile[]
  submissions: Pick<
    IncomeSubmission,
    'id' | 'user_id' | 'billing_period_id' | 'status' | 'amount' | 'created_at'
  >[]
  calendarEvents?: CalendarEventItem[]
  todayKey?: string
  currentUserId: string
  isAdmin: boolean
  isBillable?: boolean
}

export function PaymentMatrix({
  periods,
  members,
  submissions,
  calendarEvents = [],
  todayKey = '2026-12-06',
  currentUserId,
  isAdmin,
  isBillable = true,
}: PaymentMatrixProps) {
  const [selectedPeriodId, setSelectedPeriodId] = useState<string>(
    periods[0]?.id ?? ''
  )
  const [calendarSelectedDate, setCalendarSelectedDate] = useState<
    string | null
  >(null)
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'approved' | 'pending' | 'unpaid'
  >('all')
  const [search, setSearch] = useState('')

  const selectedPeriod =
    periods.find((p) => p.id === selectedPeriodId) ?? periods[0]

  const statusByUser = useMemo(() => {
    const map = new Map<
      string,
      { status: 'approved' | 'pending' | 'unpaid'; paidAt?: string }
    >()
    if (!selectedPeriod) return map

    for (const sub of submissions) {
      if (sub.billing_period_id !== selectedPeriod.id) continue
      const existing = map.get(sub.user_id)
      if (sub.status === 'approved') {
        map.set(sub.user_id, { status: 'approved', paidAt: sub.created_at })
      } else if (sub.status === 'pending' && existing?.status !== 'approved') {
        map.set(sub.user_id, { status: 'pending', paidAt: sub.created_at })
      }
    }
    return map
  }, [selectedPeriod, submissions])

  const stats = useMemo(() => {
    let approved = 0
    let pending = 0
    for (const m of members) {
      const st = statusByUser.get(m.id)?.status ?? 'unpaid'
      if (st === 'approved') approved++
      else if (st === 'pending') pending++
    }
    const unpaid = Math.max(0, members.length - approved - pending)
    const percentage =
      members.length > 0 ? Math.round((approved / members.length) * 100) : 0
    return { approved, pending, unpaid, percentage }
  }, [members, statusByUser])

  const myStatus = statusByUser.get(currentUserId)?.status ?? 'unpaid'

  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = members.filter((m) => {
      const st = statusByUser.get(m.id)?.status ?? 'unpaid'
      if (statusFilter !== 'all' && st !== statusFilter) return false
      if (!q) return true
      return (
        (m.full_name ?? '').toLowerCase().includes(q) ||
        (m.nim ?? '').toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q)
      )
    })

    // Tampilkan baris pengguna yang sedang login di urutan pertama agar langsung terlihat
    return [...list].sort((a, b) => {
      if (a.id === currentUserId) return -1
      if (b.id === currentUserId) return 1
      return 0
    })
  }, [members, statusByUser, statusFilter, search, currentUserId])

  if (periods.length === 0) {
    return (
      <Card className="py-14 text-center">
        <CardContent className="flex flex-col items-center">
          <div className="bg-muted text-muted-foreground mb-3 flex size-10 items-center justify-center rounded-lg border">
            <Calendar className="size-5" />
          </div>
          <h3 className="text-base font-semibold">
            Belum Ada Periode Tagihan Kas
          </h3>
          <p className="text-muted-foreground mt-1.5 max-w-md text-sm leading-[1.6]">
            {isAdmin
              ? 'Buat periode tagihan kas mingguan, bulanan, atau event di Panel Bendahara agar tabel ceklis anggota muncul otomatis.'
              : 'Bendahara belum membuka periode tagihan kas rutin.'}
          </p>
          {isAdmin && (
            <Button className="mt-5" asChild>
              <Link href="/admin?tab=periods">Buat Periode Kas Pertama</Link>
            </Button>
          )}
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-8">
      {/* 1. KONTEKS UTAMA: PILIH PERIODE & STATUS PRIBADI PENGGUNA (DENGAN SATU-SATUNYA PRIMARY CTA) */}
      {selectedPeriod && (
        <Card>
          <CardContent className="space-y-6">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
              <div className="w-full space-y-2 lg:max-w-sm">
                <Label>Periode Tagihan yang Ditampilkan</Label>
                <Select
                  value={selectedPeriod.id}
                  onValueChange={setSelectedPeriodId}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Pilih periode kas" />
                  </SelectTrigger>
                  <SelectContent>
                    {periods.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name} {!p.is_active ? '(Ditutup)' : ''}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <div className="text-muted-foreground flex flex-wrap items-center gap-2 text-xs">
                  <span>
                    Iuran{' '}
                    <strong className="text-foreground font-medium tabular-nums">
                      {formatRupiah(selectedPeriod.amount)}
                    </strong>{' '}
                    / anggota
                  </span>
                  <span>&bull;</span>
                  <span>
                    {PERIOD_TYPE_LABELS[selectedPeriod.period_type] || 'Rutin'}
                  </span>
                  {selectedPeriod.due_date && (
                    <>
                      <span>&bull;</span>
                      <span>
                        Jatuh tempo {formatDateId(selectedPeriod.due_date)}
                      </span>
                    </>
                  )}
                </div>
              </div>

              {/* Status Pribadi & Satu-satunya Primary CTA pada Halaman Ini */}
              {isBillable ? (
                <div className="bg-muted/40 flex flex-wrap items-center justify-between gap-4 rounded-xl border px-4 py-3 lg:min-w-80">
                  <div className="space-y-0.5">
                    <p className="text-muted-foreground text-xs">
                      Status Anda di Periode Ini
                    </p>
                    <div className="pt-0.5">
                      <IncomeStatusBadge status={myStatus} />
                    </div>
                  </div>

                  {myStatus === 'unpaid' && selectedPeriod.is_active && (
                    <Button asChild size="sm">
                      <Link href={`/bayar?period=${selectedPeriod.id}`}>
                        Bayar Sekarang
                        <ArrowRight />
                      </Link>
                    </Button>
                  )}
                </div>
              ) : (
                <div className="bg-muted/40 flex flex-wrap items-center justify-between gap-4 rounded-xl border px-4 py-3 lg:min-w-72">
                  <div className="space-y-1">
                    <p className="text-muted-foreground text-xs">
                      Kewajiban Iuran Akun Anda
                    </p>
                    <Badge variant="secondary" className="font-normal">
                      Bebas Tagihan (Admin Sistem)
                    </Badge>
                  </div>
                </div>
              )}
            </div>

            {/* 2. PROGRES KOLEKTIBILITAS KELAS (Informasi Kolektif) */}
            <div className="space-y-2.5 border-t pt-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <span className="text-sm font-medium">
                    Progres Pelunasan Kelas:{' '}
                  </span>
                  <span className="text-sm font-semibold tabular-nums">
                    {formatRupiah(
                      stats.approved * Number(selectedPeriod.amount)
                    )}
                  </span>{' '}
                  <span className="text-muted-foreground text-xs tabular-nums">
                    dari target{' '}
                    {formatRupiah(
                      members.length * Number(selectedPeriod.amount)
                    )}
                  </span>
                </div>
                <span className="text-sm font-semibold tabular-nums">
                  {stats.percentage}% ({stats.approved}/{members.length} anggota)
                </span>
              </div>

              <Progress value={stats.percentage} className="h-2" />

              <div className="text-muted-foreground flex flex-wrap gap-4 pt-0.5 text-xs">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="fill-green-500 size-3.5 text-white dark:text-zinc-950" />
                  {stats.approved} Lunas
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Loader className="size-3.5 text-amber-500" />
                  {stats.pending} Menunggu Verifikasi
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CircleDashed className="size-3.5" />
                  {stats.unpaid} Belum Bayar
                </span>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* 2B. DIAGRAM PELUNASAN & KALENDER JATUH TEMPO KAS */}
      {periods.length > 0 && (
        <div className="grid items-start gap-5 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <PeriodComparisonChart
              periods={periods}
              totalMembers={members.length}
              submissions={submissions}
            />
          </div>

          <div className="lg:col-span-5">
            <ModuleCalendarCard
              events={calendarEvents}
              todayKey={todayKey}
              primaryKind="kas"
              selectedDate={calendarSelectedDate}
              onSelectDate={(dateKey) => {
                setCalendarSelectedDate(dateKey)
                if (dateKey) {
                  const matchingPeriod = periods.find(
                    (p) => toWibDateKey(p.due_date) === dateKey
                  )
                  if (matchingPeriod) {
                    setSelectedPeriodId(matchingPeriod.id)
                  }
                }
              }}
              title="Kalender Jatuh Tempo"
              description="Jadwal jatuh tempo kas, tugas, & kurikulum"
            />
          </div>
        </div>
      )}

      {/* 3. TABEL RINCIAN SELURUH ANGGOTA KELAS */}
      <div className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Tabs
            value={statusFilter}
            onValueChange={(v) =>
              setStatusFilter(v as 'all' | 'approved' | 'pending' | 'unpaid')
            }
          >
            <TabsList>
              <TabsTrigger value="all">Semua ({members.length})</TabsTrigger>
              <TabsTrigger value="unpaid">Belum ({stats.unpaid})</TabsTrigger>
              <TabsTrigger value="pending">Pending ({stats.pending})</TabsTrigger>
              <TabsTrigger value="approved">Lunas ({stats.approved})</TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="relative w-full sm:w-64">
            <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
            <Input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama atau NIM..."
              className="h-9 pl-9"
            />
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-5">Nama Anggota</TableHead>
                <TableHead>Username</TableHead>
                <TableHead>Waktu Kirim</TableHead>
                <TableHead className="pr-5 text-right">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredMembers.map((member) => {
                const info = statusByUser.get(member.id)
                const status = info?.status ?? 'unpaid'
                const isMe = member.id === currentUserId

                return (
                  <TableRow
                    key={member.id}
                    data-state={isMe ? 'selected' : undefined}
                  >
                    <TableCell className="pl-5">
                      <div className="flex items-center gap-3">
                        <Avatar className="size-8 border">
                          <AvatarFallback>
                            {getInitials(member.full_name || member.email)}
                          </AvatarFallback>
                        </Avatar>
                        <span className="font-medium">
                          {member.full_name || member.email}
                        </span>
                        {member.role !== 'member' && (
                          <Badge
                            variant="outline"
                            className="px-2 py-0.5 text-xs font-normal"
                          >
                            {ROLE_LABELS[member.role]}
                          </Badge>
                        )}
                        {isMe && (
                          <Badge
                            variant="secondary"
                            className="px-2 py-0.5 text-xs font-normal"
                          >
                            Anda
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-muted-foreground font-mono text-xs">
                      {formatProfileHandle(member)}
                    </TableCell>
                    <TableCell className="text-muted-foreground text-xs">
                      {info?.paidAt ? formatDateId(info.paidAt) : '-'}
                    </TableCell>
                    <TableCell className="pr-5 text-right">
                      <IncomeStatusBadge status={status} />
                    </TableCell>
                  </TableRow>
                )
              })}

              {filteredMembers.length === 0 && (
                <TableRow>
                  <TableCell
                    colSpan={4}
                    className="text-muted-foreground py-12 text-center text-sm"
                  >
                    Tidak ada anggota yang sesuai dengan filter.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  )
}
