'use client'

import { useState } from 'react'
import {
  Check,
  X,
  Plus,
  Loader2,
  Calendar,
  Settings,
  Receipt,
  Power,
  CheckCircle2,
  Users,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  verifyIncomeSubmissionAction,
  reviewExpenseRequestAction,
  finalizeExpenseReceiptAction,
  createDirectExpenseAction,
  createBillingPeriodAction,
  toggleBillingPeriodAction,
  updateClassSettingsAction,
} from '@/app/actions/admin'
import { uploadProofFile } from '@/lib/storage-upload'
import type {
  BillingPeriod,
  ClassSettings,
  ExpenseRequest,
  IncomeSubmission,
  PaymentMethod,
  PeriodType,
  Profile,
} from '@/lib/types'
import {
  CAWU_LIST,
  formatDateId,
  formatRupiah,
  getEnabledPaymentMethods,
  getInitials,
  INCOME_CATEGORY_LABELS,
  normalizeCawu,
  PAYMENT_METHOD_LABELS,
  PERIOD_TYPE_LABELS,
} from '@/lib/utils'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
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
import { Separator } from '@/components/ui/separator'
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
import { ExpenseStatusBadge, IncomeStatusBadge } from './status-badge'
import { ProofViewerButton } from './proof-viewer-modal'
import { MemberMasterSection } from './member-master-section'

interface AdminPanelProps {
  adminProfile: Profile
  initialTab?: string
  submissions: IncomeSubmission[]
  expenses: ExpenseRequest[]
  periods: BillingPeriod[]
  settings: ClassSettings | null
  members: Profile[]
}

export function AdminPanel({
  adminProfile,
  initialTab,
  submissions,
  expenses,
  periods,
  settings,
  members,
}: AdminPanelProps) {
  const isSuperAdmin = adminProfile.role === 'admin'

  const validTabs = isSuperAdmin
    ? (['income', 'expenses', 'periods', 'members', 'settings'] as const)
    : (['income', 'expenses', 'periods', 'settings'] as const)

  type TabKey = 'income' | 'expenses' | 'periods' | 'members' | 'settings'

  const defaultTab: TabKey = (validTabs as readonly string[]).includes(
    initialTab ?? ''
  )
    ? (initialTab as TabKey)
    : 'income'

  const [tab, setTab] = useState<TabKey>(defaultTab)
  const [busyId, setBusyId] = useState<string | null>(null)

  const [rejectModal, setRejectModal] = useState<{
    type: 'income' | 'expense'
    id: string
    title: string
  } | null>(null)
  const [rejectReason, setRejectReason] = useState('')

  const [directOpen, setDirectOpen] = useState(false)
  const [directTitle, setDirectTitle] = useState('')
  const [directCat, setDirectCat] = useState('Perlengkapan Kelas')
  const [directAmount, setDirectAmount] = useState('')
  const [directDesc, setDirectDesc] = useState('')
  const [directFile, setDirectFile] = useState<File | null>(null)
  const [savingDirect, setSavingDirect] = useState(false)

  const [periodName, setPeriodName] = useState('')
  const [periodType, setPeriodType] = useState<PeriodType>('weekly')
  const [periodAmount, setPeriodAmount] = useState(
    String(settings?.default_kas_amount ?? 10000)
  )
  const [periodDueDate, setPeriodDueDate] = useState('')
  const [periodDesc, setPeriodDesc] = useState('')
  const [creatingPeriod, setCreatingPeriod] = useState(false)

  const [className, setClassName] = useState(
    settings?.class_name ?? 'PPTI 26'
  )
  const [classSubtitle, setClassSubtitle] = useState(
    settings?.class_subtitle ?? 'Transparansi Kas & Anggaran Kelas PPTI 26'
  )
  const [bankName, setBankName] = useState(settings?.bank_name ?? '')
  const [accountNumber, setAccountNumber] = useState(
    settings?.account_number ?? ''
  )
  const [accountHolder, setAccountHolder] = useState(
    settings?.account_holder ?? ''
  )
  const [defaultKasAmount, setDefaultKasAmount] = useState(
    String(settings?.default_kas_amount ?? 10000)
  )
  const [activeCawu, setActiveCawu] = useState(
    String(normalizeCawu(settings?.active_cawu, 1))
  )
  const [enabledMethods, setEnabledMethods] = useState<PaymentMethod[]>(
    getEnabledPaymentMethods(settings)
  )
  const [qrisFile, setQrisFile] = useState<File | null>(null)
  const [savingSettings, setSavingSettings] = useState(false)

  function togglePaymentMethod(method: PaymentMethod, checked: boolean) {
    setEnabledMethods((prev) => {
      if (checked) {
        return prev.includes(method) ? prev : [...prev, method]
      }
      return prev.filter((m) => m !== method)
    })
  }

  const pendingSubmissions = submissions.filter((s) => s.status === 'pending')
  const historySubmissions = submissions.filter((s) => s.status !== 'pending')

  const actionableExpenses = expenses.filter(
    (e) => e.status === 'pending' || e.status === 'receipt_uploaded'
  )
  const otherExpenses = expenses.filter(
    (e) => e.status !== 'pending' && e.status !== 'receipt_uploaded'
  )

  function notify(res: { error?: string; success?: string }) {
    if (res.error) toast.error(res.error)
    else if (res.success) toast.success(res.success)
  }

  async function handleApproveIncome(id: string) {
    setBusyId(id)
    try {
      const res = await verifyIncomeSubmissionAction({
        submissionId: id,
        decision: 'approved',
      })
      notify(res)
    } finally {
      setBusyId(null)
    }
  }

  async function handleApproveExpense(id: string) {
    setBusyId(id)
    try {
      const res = await reviewExpenseRequestAction({
        requestId: id,
        decision: 'approved',
      })
      notify(res)
    } finally {
      setBusyId(null)
    }
  }

  async function handleFinalizeExpense(id: string) {
    setBusyId(id)
    try {
      const res = await finalizeExpenseReceiptAction({ requestId: id })
      notify(res)
    } finally {
      setBusyId(null)
    }
  }

  async function handleConfirmReject(e: React.FormEvent) {
    e.preventDefault()
    if (!rejectModal) return
    setBusyId(rejectModal.id)
    try {
      const res =
        rejectModal.type === 'income'
          ? await verifyIncomeSubmissionAction({
              submissionId: rejectModal.id,
              decision: 'rejected',
              rejectionReason: rejectReason,
            })
          : await reviewExpenseRequestAction({
              requestId: rejectModal.id,
              decision: 'rejected',
              rejectionReason: rejectReason,
            })
      notify(res)
      if (!res.error) {
        setRejectModal(null)
        setRejectReason('')
      }
    } finally {
      setBusyId(null)
    }
  }

  async function handleCreateDirectExpense(e: React.FormEvent) {
    e.preventDefault()
    if (!directFile) {
      toast.error('Pilih foto nota belanja terlebih dahulu.')
      return
    }
    setSavingDirect(true)
    try {
      const uploaded = await uploadProofFile(
        directFile,
        adminProfile.id,
        'receipts'
      )
      if (uploaded.error || !uploaded.publicUrl) {
        toast.error(uploaded.error || 'Gagal mengunggah nota.')
        setSavingDirect(false)
        return
      }
      const res = await createDirectExpenseAction({
        title: directTitle,
        category: directCat,
        amount: Number(directAmount),
        description: directDesc,
        receiptUrl: uploaded.publicUrl,
      })
      notify(res)
      if (res.success) {
        setDirectTitle('')
        setDirectAmount('')
        setDirectDesc('')
        setDirectFile(null)
        setDirectOpen(false)
      }
    } finally {
      setSavingDirect(false)
    }
  }

  async function handleCreatePeriod(e: React.FormEvent) {
    e.preventDefault()
    setCreatingPeriod(true)
    try {
      const res = await createBillingPeriodAction({
        name: periodName,
        periodType,
        amount: Number(periodAmount),
        dueDate: periodDueDate,
        description: periodDesc,
      })
      notify(res)
      if (res.success) {
        setPeriodName('')
        setPeriodDueDate('')
        setPeriodDesc('')
      }
    } finally {
      setCreatingPeriod(false)
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault()
    setSavingSettings(true)
    try {
      if (enabledMethods.length === 0) {
        toast.error('Pilih minimal satu metode pembayaran yang diterima.')
        setSavingSettings(false)
        return
      }

      let qrisUrl = settings?.qris_url ?? null
      if (qrisFile) {
        const up = await uploadProofFile(qrisFile, adminProfile.id, 'qris')
        if (up.error || !up.publicUrl) {
          toast.error(up.error || 'Gagal mengunggah QRIS.')
          setSavingSettings(false)
          return
        }
        qrisUrl = up.publicUrl
      }

      const res = await updateClassSettingsAction({
        className,
        classSubtitle,
        bankName,
        accountNumber,
        accountHolder,
        defaultKasAmount: Number(defaultKasAmount),
        activeCawu: Number(activeCawu),
        qrisUrl,
        enabledPaymentMethods: enabledMethods,
      })
      notify(res)
      if (res.success) setQrisFile(null)
    } finally {
      setSavingSettings(false)
    }
  }

  return (
    <div className="space-y-6">
      <Tabs
        value={tab}
        onValueChange={(v) => setTab(v as TabKey)}
        className="gap-6"
      >
        <TabsList className="h-auto flex-wrap sm:h-9">
          <TabsTrigger value="income">
            Verifikasi Kas Masuk
            {pendingSubmissions.length > 0 && (
              <Badge
                variant="secondary"
                className="ml-0.5 h-5 px-1.5 text-xs tabular-nums"
              >
                {pendingSubmissions.length}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="expenses">
            Pengajuan &amp; Nota
            {actionableExpenses.length > 0 && (
              <Badge
                variant="secondary"
                className="ml-0.5 h-5 px-1.5 text-xs tabular-nums"
              >
                {actionableExpenses.length}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="periods">
            <Calendar className="size-4" />
            Periode Kas
          </TabsTrigger>
          {isSuperAdmin && (
            <TabsTrigger value="members">
              <Users className="size-4" />
              Master Anggota ({members.length})
            </TabsTrigger>
          )}
          <TabsTrigger value="settings">
            <Settings className="size-4" />
            Pengaturan Kelas
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: VERIFIKASI KAS MASUK */}
        <TabsContent value="income" className="space-y-10">
          <div className="space-y-4">
            <div>
              <h3 className="text-base leading-snug font-semibold tracking-[-0.015em]">
                Perlu Verifikasi Sekarang ({pendingSubmissions.length})
              </h3>
              <p className="text-muted-foreground mt-0.5 text-xs">
                Langkah kerja: 1. Periksa bukti transfer &amp; nominal &rarr; 2.
                Klik Setujui atau Tolak.
              </p>
            </div>

            {pendingSubmissions.length === 0 ? (
              <div className="bg-muted/30 flex items-center gap-3 rounded-xl border px-5 py-6">
                <CheckCircle2 className="fill-green-500 size-5 shrink-0 text-white dark:text-zinc-950" />
                <div>
                  <p className="text-sm font-medium">
                    Tidak ada antrean bukti bayar yang menunggu
                  </p>
                  <p className="text-muted-foreground text-xs">
                    Seluruh kiriman bukti pembayaran anggota telah selesai
                    diverifikasi.
                  </p>
                </div>
              </div>
            ) : (
              <div className="grid gap-3.5">
                {pendingSubmissions.map((sub) => {
                  const isBusy = busyId === sub.id
                  return (
                    <Card key={sub.id} className="py-4">
                      <CardContent className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                        <div className="flex items-start gap-3.5">
                          <Avatar className="mt-0.5 size-9 border">
                            <AvatarFallback>
                              {getInitials(
                                sub.profiles?.full_name || sub.profiles?.email
                              )}
                            </AvatarFallback>
                          </Avatar>
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold">
                                {sub.profiles?.full_name ||
                                  sub.profiles?.email ||
                                  'Anggota'}
                              </span>
                              {sub.profiles?.nim && (
                                <span className="text-muted-foreground text-xs">
                                  ({sub.profiles.nim})
                                </span>
                              )}
                            </div>
                            <p className="text-sm">
                              {sub.billing_periods?.name ||
                                INCOME_CATEGORY_LABELS[sub.category] ||
                                'Pemasukan Kas'}{' '}
                              <span className="text-muted-foreground">
                                &bull;{' '}
                                {PAYMENT_METHOD_LABELS[sub.payment_method] ||
                                  sub.payment_method}
                              </span>
                            </p>
                            <p className="text-muted-foreground text-xs">
                              Dikirim {formatDateId(sub.created_at, true)}
                              {sub.notes ? ` • Catatan: "${sub.notes}"` : ''}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-4 border-t pt-3 lg:justify-end lg:border-t-0 lg:pt-0">
                          <div className="flex items-center gap-3">
                            <div className="text-left lg:text-right">
                              <span className="text-muted-foreground block text-xs">
                                Nominal Diklaim
                              </span>
                              <span className="text-lg font-semibold tabular-nums">
                                {formatRupiah(sub.amount)}
                              </span>
                            </div>

                            <ProofViewerButton
                              url={sub.proof_url}
                              label="Cek Bukti"
                              title={`Bukti Transfer — ${sub.profiles?.full_name || ''}`}
                            />
                          </div>

                          <div className="flex items-center gap-1.5">
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-muted-foreground hover:text-destructive"
                              disabled={isBusy}
                              onClick={() => {
                                setRejectReason('')
                                setRejectModal({
                                  type: 'income',
                                  id: sub.id,
                                  title: `Tolak bukti bayar ${sub.profiles?.full_name || ''}`,
                                })
                              }}
                            >
                              <X className="size-4" />
                              Tolak
                            </Button>

                            <Button
                              size="sm"
                              disabled={isBusy}
                              onClick={() => handleApproveIncome(sub.id)}
                            >
                              {isBusy ? (
                                <Loader2 className="size-3.5 animate-spin" />
                              ) : (
                                <Check className="size-3.5" />
                              )}
                              Setujui
                            </Button>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  )
                })}
              </div>
            )}
          </div>

          <div className="space-y-4">
            <Separator />
            <div className="pt-2">
              <h3 className="text-base leading-snug font-semibold tracking-[-0.015em]">
                Riwayat Verifikasi Sebelumnya ({historySubmissions.length})
              </h3>
              <p className="text-muted-foreground mt-0.5 text-xs">
                Daftar pembayaran yang sudah disetujui maupun ditolak
              </p>
            </div>

            <div className="overflow-hidden rounded-xl border">
              {historySubmissions.length === 0 ? (
                <div className="text-muted-foreground px-6 py-12 text-center text-sm">
                  Belum ada riwayat verifikasi.
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="pl-5">Anggota</TableHead>
                      <TableHead>Tagihan</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Nominal</TableHead>
                      <TableHead className="w-24 pr-5 text-right">
                        Bukti
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {historySubmissions.map((sub) => (
                      <TableRow key={sub.id}>
                        <TableCell className="pl-5 font-medium">
                          {sub.profiles?.full_name ||
                            sub.profiles?.email ||
                            'Anggota'}
                        </TableCell>
                        <TableCell>
                          <p className="text-sm">
                            {sub.billing_periods?.name ||
                              INCOME_CATEGORY_LABELS[sub.category] ||
                              'Pemasukan Kas'}
                          </p>
                          <p className="text-muted-foreground text-xs">
                            {formatDateId(sub.created_at, true)}
                          </p>
                        </TableCell>
                        <TableCell>
                          <IncomeStatusBadge status={sub.status} />
                        </TableCell>
                        <TableCell className="text-right font-medium tabular-nums whitespace-nowrap">
                          {formatRupiah(sub.amount)}
                        </TableCell>
                        <TableCell className="pr-5 text-right">
                          <ProofViewerButton
                            url={sub.proof_url}
                            label="Lihat"
                            title={`Bukti Transfer — ${sub.profiles?.full_name || ''}`}
                            compact
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </div>
          </div>
        </TabsContent>

        {/* TAB 2: PENGAJUAN & NOTA */}
        <TabsContent value="expenses" className="space-y-10">
          <div className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-base leading-snug font-semibold tracking-[-0.015em]">
                  Perlu Keputusan ({actionableExpenses.length})
                </h3>
                <p className="text-muted-foreground mt-0.5 text-xs">
                  Pengajuan baru yang menunggu persetujuan atau nota belanja
                  yang siap diverifikasi
                </p>
              </div>
              <Button variant="outline" onClick={() => setDirectOpen(true)}>
                <Plus />
                Catat Belanja Langsung + Nota
              </Button>
            </div>

            {actionableExpenses.length === 0 ? (
              <div className="bg-muted/30 flex items-center gap-3 rounded-xl border px-5 py-6">
                <CheckCircle2 className="fill-green-500 size-5 shrink-0 text-white dark:text-zinc-950" />
                <div>
                  <p className="text-sm font-medium">
                    Tidak ada pengajuan atau nota yang menunggu keputusan
                  </p>
                  <p className="text-muted-foreground text-xs">
                    Pengajuan yang sedang dibelanjakan maupun riwayat selesai
                    dapat dilihat di bawah.
                  </p>
                </div>
              </div>
            ) : (
              <div className="grid gap-4">
                {actionableExpenses.map((exp) => {
                  const isBusy = busyId === exp.id
                  return (
                    <Card key={exp.id} className="py-5">
                      <CardContent className="space-y-4">
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <h4 className="text-base font-semibold">
                                {exp.title}
                              </h4>
                              <ExpenseStatusBadge status={exp.status} />
                            </div>
                            <p className="text-muted-foreground text-xs">
                              Pemohon:{' '}
                              <span className="text-foreground font-medium">
                                {exp.requester?.full_name ||
                                  exp.requester?.email}
                              </span>{' '}
                              &bull; {formatDateId(exp.created_at, true)}
                              {exp.target_account
                                ? ` • Pencairan: ${exp.target_account}`
                                : ''}
                            </p>
                          </div>

                          <div className="sm:text-right">
                            <p className="text-xl font-semibold tabular-nums">
                              {formatRupiah(exp.realized_amount ?? exp.amount)}
                            </p>
                            {exp.realized_amount &&
                              Number(exp.realized_amount) !==
                                Number(exp.amount) && (
                                <p className="text-muted-foreground text-xs tabular-nums">
                                  Estimasi awal: {formatRupiah(exp.amount)}
                                </p>
                              )}
                          </div>
                        </div>

                        <p className="bg-muted/40 rounded-lg border p-3.5 text-sm leading-[1.6]">
                          {exp.description}
                        </p>

                        <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3.5">
                          <div>
                            {exp.receipt_url ? (
                              <ProofViewerButton
                                url={exp.receipt_url}
                                label="1. Periksa Foto Nota"
                                title={`Nota: ${exp.title}`}
                              />
                            ) : (
                              <span className="text-muted-foreground text-xs">
                                Tahap persetujuan awal (nota diunggah setelah
                                disetujui)
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            {exp.status === 'pending' && (
                              <>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="text-muted-foreground hover:text-destructive"
                                  disabled={isBusy}
                                  onClick={() => {
                                    setRejectReason('')
                                    setRejectModal({
                                      type: 'expense',
                                      id: exp.id,
                                      title: `Tolak pengajuan "${exp.title}"`,
                                    })
                                  }}
                                >
                                  <X className="size-4" />
                                  Tolak
                                </Button>
                                <Button
                                  size="sm"
                                  disabled={isBusy}
                                  onClick={() => handleApproveExpense(exp.id)}
                                >
                                  {isBusy ? (
                                    <Loader2 className="size-3.5 animate-spin" />
                                  ) : (
                                    <Check className="size-3.5" />
                                  )}
                                  Setujui Pengajuan
                                </Button>
                              </>
                            )}

                            {exp.status === 'receipt_uploaded' && (
                              <Button
                                size="sm"
                                disabled={isBusy}
                                onClick={() => handleFinalizeExpense(exp.id)}
                              >
                                {isBusy ? (
                                  <Loader2 className="size-3.5 animate-spin" />
                                ) : (
                                  <Receipt className="size-3.5" />
                                )}
                                2. Konfirmasi Nota &amp; Catat ke Kas
                              </Button>
                            )}
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  )
                })}
              </div>
            )}
          </div>

          <div className="space-y-4">
            <Separator />
            <div className="pt-2">
              <h3 className="text-base leading-snug font-semibold tracking-[-0.015em]">
                Sedang Dibelanjakan &amp; Riwayat Selesai ({otherExpenses.length})
              </h3>
            </div>

            <div className="overflow-hidden rounded-xl border">
              {otherExpenses.length === 0 ? (
                <div className="text-muted-foreground px-6 py-12 text-center text-sm">
                  Belum ada riwayat pengajuan lainnya.
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="pl-5">Keperluan</TableHead>
                      <TableHead>Pemohon</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Nominal</TableHead>
                      <TableHead className="w-24 pr-5 text-right">
                        Nota
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {otherExpenses.map((exp) => (
                      <TableRow key={exp.id}>
                        <TableCell className="pl-5">
                          <p className="font-medium">{exp.title}</p>
                          <p className="text-muted-foreground text-xs">
                            {formatDateId(exp.created_at, true)}
                          </p>
                        </TableCell>
                        <TableCell className="text-muted-foreground text-sm">
                          {exp.requester?.full_name || exp.requester?.email}
                        </TableCell>
                        <TableCell>
                          <ExpenseStatusBadge status={exp.status} />
                        </TableCell>
                        <TableCell className="text-right font-medium tabular-nums whitespace-nowrap">
                          {formatRupiah(exp.realized_amount ?? exp.amount)}
                        </TableCell>
                        <TableCell className="pr-5 text-right">
                          {exp.receipt_url ? (
                            <ProofViewerButton
                              url={exp.receipt_url}
                              label="Nota"
                              title={`Nota: ${exp.title}`}
                              compact
                            />
                          ) : (
                            <span className="text-muted-foreground text-xs">
                              -
                            </span>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </div>
          </div>
        </TabsContent>

        {/* TAB 3: PERIODE TAGIHAN KAS */}
        <TabsContent value="periods">
          <div className="grid gap-6 lg:grid-cols-5">
            <Card className="h-fit lg:col-span-2">
              <CardHeader>
                <CardTitle>Buka Periode Baru</CardTitle>
                <CardDescription>
                  Otomatis tampil di Ceklis Kas seluruh anggota
                </CardDescription>
              </CardHeader>

              <CardContent>
                <form onSubmit={handleCreatePeriod} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="p-name">Nama Periode Tagihan</Label>
                    <Input
                      id="p-name"
                      required
                      value={periodName}
                      onChange={(e) => setPeriodName(e.target.value)}
                      placeholder="Kas Minggu 1 - Desember"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3.5">
                    <div className="space-y-2">
                      <Label>Jenis</Label>
                      <Select
                        value={periodType}
                        onValueChange={(v) => setPeriodType(v as PeriodType)}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="weekly">Mingguan</SelectItem>
                          <SelectItem value="monthly">Bulanan</SelectItem>
                          <SelectItem value="event">Event / Agenda</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="p-amount">Nominal (Rp)</Label>
                      <Input
                        id="p-amount"
                        type="number"
                        min={1000}
                        step={500}
                        required
                        value={periodAmount}
                        onChange={(e) => setPeriodAmount(e.target.value)}
                        className="font-medium tabular-nums"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="p-due" className="text-muted-foreground">
                      Jatuh Tempo (Opsional)
                    </Label>
                    <Input
                      id="p-due"
                      type="date"
                      value={periodDueDate}
                      onChange={(e) => setPeriodDueDate(e.target.value)}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="p-desc" className="text-muted-foreground">
                      Keterangan (Opsional)
                    </Label>
                    <Input
                      id="p-desc"
                      value={periodDesc}
                      onChange={(e) => setPeriodDesc(e.target.value)}
                      placeholder="Keterangan singkat..."
                    />
                  </div>

                  <Button
                    type="submit"
                    className="w-full"
                    disabled={creatingPeriod}
                  >
                    {creatingPeriod ? (
                      <Loader2 className="animate-spin" />
                    ) : (
                      <Plus />
                    )}
                    Buat Periode Kas
                  </Button>
                </form>
              </CardContent>
            </Card>

            <div className="lg:col-span-3">
              <div className="overflow-hidden rounded-xl border">
                {periods.length === 0 ? (
                  <div className="text-muted-foreground px-6 py-14 text-center text-sm">
                    Belum ada periode tagihan yang dibuat.
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="pl-5">Periode</TableHead>
                        <TableHead>Tagihan</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="pr-5 text-right">Aksi</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {periods.map((p) => (
                        <TableRow key={p.id}>
                          <TableCell className="pl-5">
                            <p className="font-medium">{p.name}</p>
                            <p className="text-muted-foreground text-xs">
                              {PERIOD_TYPE_LABELS[p.period_type]}
                              {p.due_date
                                ? ` • Tempo ${formatDateId(p.due_date)}`
                                : ''}
                            </p>
                          </TableCell>
                          <TableCell className="font-medium tabular-nums whitespace-nowrap">
                            {formatRupiah(p.amount)}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline">
                              {p.is_active ? 'Aktif' : 'Ditutup'}
                            </Badge>
                          </TableCell>
                          <TableCell className="pr-5 text-right">
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={busyId === p.id}
                              onClick={async () => {
                                setBusyId(p.id)
                                const res = await toggleBillingPeriodAction(
                                  p.id,
                                  !p.is_active
                                )
                                notify(res)
                                setBusyId(null)
                              }}
                            >
                              <Power className="size-3.5" />
                              {p.is_active ? 'Tutup' : 'Aktifkan'}
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </div>
            </div>
          </div>
        </TabsContent>

        {/* TAB 4: MASTER ANGGOTA (HANYA TAMPIL & BISA DIAKSES ROLE 'admin') */}
        {isSuperAdmin && (
          <TabsContent value="members">
            <MemberMasterSection adminId={adminProfile.id} members={members} />
          </TabsContent>
        )}

        {/* TAB 5: PENGATURAN REKENING & QRIS */}
        <TabsContent value="settings">
          <div className="mx-auto max-w-2xl">
            <Card>
              <CardHeader>
                <CardTitle>
                  Identitas Kelas, Cawu Aktif, Rekening &amp; QRIS
                </CardTitle>
                <CardDescription>
                  Mengatur Cawu berjalan default serta informasi pembayaran kas
                  kelas
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSaveSettings} className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="s-name">Nama Kelas / Organisasi</Label>
                      <Input
                        id="s-name"
                        required
                        value={className}
                        onChange={(e) => setClassName(e.target.value)}
                      />
                    </div>

                    <div className="space-y-2">
                      <Label>Cawu Aktif Saat Ini</Label>
                      <Select value={activeCawu} onValueChange={setActiveCawu}>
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
                    <Label htmlFor="s-sub">Subjudul / Deskripsi Kelas</Label>
                    <Input
                      id="s-sub"
                      value={classSubtitle}
                      onChange={(e) => setClassSubtitle(e.target.value)}
                    />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="s-bank">Nama Bank / E-Wallet</Label>
                      <Input
                        id="s-bank"
                        value={bankName}
                        onChange={(e) => setBankName(e.target.value)}
                        placeholder="BCA / SeaBank / Dana"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="s-acc">Nomor Rekening / No. HP</Label>
                      <Input
                        id="s-acc"
                        value={accountNumber}
                        onChange={(e) => setAccountNumber(e.target.value)}
                        placeholder="1234567890"
                        className="font-mono"
                      />
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="s-holder">Atas Nama</Label>
                      <Input
                        id="s-holder"
                        value={accountHolder}
                        onChange={(e) => setAccountHolder(e.target.value)}
                        placeholder="Nama Bendahara"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="s-def">Nominal Kas Default (Rp)</Label>
                      <Input
                        id="s-def"
                        type="number"
                        min={0}
                        step={500}
                        value={defaultKasAmount}
                        onChange={(e) => setDefaultKasAmount(e.target.value)}
                        className="tabular-nums"
                      />
                    </div>
                  </div>

                  <div className="space-y-2.5 pt-1">
                    <div>
                      <Label>Metode Pembayaran yang Diterima</Label>
                      <p className="text-muted-foreground mt-1 text-xs">
                        Hanya metode yang dicentang yang akan tampil di halaman
                        Bayar Kas anggota.
                      </p>
                    </div>

                    <div className="grid gap-2.5">
                      {(
                        [
                          {
                            id: 'transfer',
                            title: 'Transfer Rekening / E-Wallet',
                            desc: 'Anggota mentransfer ke nomor rekening/e-wallet kelas',
                          },
                          {
                            id: 'qris',
                            title: 'Scan QRIS',
                            desc: 'Anggota memindai gambar QRIS kelas',
                          },
                          {
                            id: 'tunai',
                            title: 'Tunai ke Bendahara',
                            desc: 'Setor uang tunai disertai foto tanda terima/kwitansi',
                          },
                        ] as const
                      ).map((item) => {
                        const isChecked = enabledMethods.includes(item.id)
                        return (
                          <label
                            key={item.id}
                            htmlFor={`pm-${item.id}`}
                            className="hover:bg-muted/50 flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors"
                          >
                            <Checkbox
                              id={`pm-${item.id}`}
                              checked={isChecked}
                              onCheckedChange={(checked) =>
                                togglePaymentMethod(item.id, checked === true)
                              }
                              className="mt-0.5"
                            />
                            <div className="space-y-0.5 leading-snug">
                              <span className="block text-sm font-medium">
                                {item.title}
                              </span>
                              <span className="text-muted-foreground block text-xs">
                                {item.desc}
                              </span>
                            </div>
                          </label>
                        )
                      })}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="s-qris" className="text-muted-foreground">
                      Gambar QRIS Kelas (Opsional)
                    </Label>
                    <Input
                      id="s-qris"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => setQrisFile(e.target.files?.[0] ?? null)}
                    />
                    {settings?.qris_url && (
                      <div className="pt-1">
                        <ProofViewerButton
                          url={settings.qris_url}
                          label="Lihat QRIS Saat Ini"
                          title="QRIS Kelas Saat Ini"
                          compact
                        />
                      </div>
                    )}
                  </div>

                  <Button
                    type="submit"
                    className="w-full"
                    disabled={savingSettings}
                  >
                    {savingSettings && <Loader2 className="animate-spin" />}
                    Simpan Pengaturan Kelas
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>

      {/* Dialog: Catat Belanja Langsung */}
      <Dialog open={directOpen} onOpenChange={setDirectOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Catat Belanja Langsung + Nota</DialogTitle>
            <DialogDescription>
              Gunakan fitur ini jika Bendahara berbelanja langsung kebutuhan
              kelas dan sudah memegang struk/nota asli.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateDirectExpense} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="d-title">Judul Pengeluaran</Label>
              <Input
                id="d-title"
                required
                value={directTitle}
                onChange={(e) => setDirectTitle(e.target.value)}
                placeholder="Fotokopi Modul Praktikum"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="d-cat">Kategori</Label>
                <Input
                  id="d-cat"
                  value={directCat}
                  onChange={(e) => setDirectCat(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="d-amount">Nominal Nota (Rp)</Label>
                <Input
                  id="d-amount"
                  type="number"
                  min={500}
                  required
                  value={directAmount}
                  onChange={(e) => setDirectAmount(e.target.value)}
                  className="font-medium tabular-nums"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="d-file">Foto Nota / Struk Asli (Wajib)</Label>
              <Input
                id="d-file"
                type="file"
                required
                accept="image/jpeg,image/png,image/webp,application/pdf"
                onChange={(e) => setDirectFile(e.target.files?.[0] ?? null)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="d-desc" className="text-muted-foreground">
                Rincian Singkat (Opsional)
              </Label>
              <Textarea
                id="d-desc"
                rows={2}
                value={directDesc}
                onChange={(e) => setDirectDesc(e.target.value)}
                placeholder="Keterangan barang yang dibeli..."
              />
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setDirectOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit" disabled={savingDirect}>
                {savingDirect && <Loader2 className="animate-spin" />}
                Simpan ke Buku Kas
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog: Alasan Penolakan */}
      <Dialog
        open={Boolean(rejectModal)}
        onOpenChange={(open) => !open && setRejectModal(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{rejectModal?.title}</DialogTitle>
            <DialogDescription>
              Alasan ini akan ditampilkan kepada anggota yang bersangkutan.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleConfirmReject} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="reject-reason">Alasan Penolakan</Label>
              <Textarea
                id="reject-reason"
                rows={3}
                required
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Screenshot buram / nominal transfer tidak sesuai..."
              />
            </div>
            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setRejectModal(null)}
              >
                Batal
              </Button>
              <Button
                type="submit"
                variant="destructive"
                disabled={busyId === rejectModal?.id}
              >
                Konfirmasi Tolak
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
