'use server'

import { revalidatePath } from 'next/cache'
import { requireProfile, requireStaff } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { normalizeCawu } from '@/lib/utils'
import type { PaymentMethod, PeriodType, Profile, UserRole } from '@/lib/types'

const MISSING_SERVICE_ROLE_MSG =
  'Tambahkan SUPABASE_SERVICE_ROLE_KEY ke file .env.local (dari Supabase Dashboard -> Project Settings -> API -> service_role secret), lalu jalankan ulang pnpm dev.'

async function ensureSuperAdmin(): Promise<{
  admin?: Profile
  error?: string
}> {
  const profile = await requireProfile()
  if (profile.role !== 'admin') {
    return {
      error: 'Akses ditolak: Hanya Admin yang dapat mengubah Master Anggota.',
    }
  }
  return { admin: profile }
}

function normalizeRole(role: string | undefined): UserRole {
  const r = (role ?? '').trim().toLowerCase()
  if (r === 'admin') return 'admin'
  if (r === 'bendahara') return 'bendahara'
  if (r === 'sekretaris') return 'sekretaris'
  if (r === 'kurikulum' || r === 'tim kurikulum' || r === 'tim_kurikulum') {
    return 'kurikulum'
  }
  return 'member'
}

export async function verifyIncomeSubmissionAction(input: {
  submissionId: string
  decision: 'approved' | 'rejected'
  rejectionReason?: string
}): Promise<{ error?: string; success?: string }> {
  const staff = await requireStaff()
  const supabase = await createClient()

  if (input.decision === 'rejected' && !input.rejectionReason?.trim()) {
    return { error: 'Tuliskan alasan penolakan agar anggota dapat memperbaikinya.' }
  }

  const { error } = await supabase
    .from('income_submissions')
    .update({
      status: input.decision,
      rejection_reason:
        input.decision === 'rejected' ? input.rejectionReason?.trim() : null,
      verified_at: new Date().toISOString(),
      verified_by: staff.id,
    })
    .eq('id', input.submissionId)

  if (error) {
    return { error: `Gagal memproses verifikasi: ${error.message}` }
  }

  revalidatePath('/', 'layout')
  return {
    success:
      input.decision === 'approved'
        ? 'Pembayaran disetujui dan tercatat ke Buku Besar Kas.'
        : 'Bukti pembayaran ditolak.',
  }
}

export async function reviewExpenseRequestAction(input: {
  requestId: string
  decision: 'approved' | 'rejected'
  rejectionReason?: string
}): Promise<{ error?: string; success?: string }> {
  const staff = await requireStaff()
  const supabase = await createClient()

  if (input.decision === 'rejected' && !input.rejectionReason?.trim()) {
    return { error: 'Tuliskan alasan penolakan pengajuan.' }
  }

  const { error } = await supabase
    .from('expense_requests')
    .update({
      status: input.decision,
      rejection_reason:
        input.decision === 'rejected' ? input.rejectionReason?.trim() : null,
      approved_at: input.decision === 'approved' ? new Date().toISOString() : null,
      approved_by: input.decision === 'approved' ? staff.id : null,
    })
    .eq('id', input.requestId)

  if (error) {
    return { error: `Gagal memperbarui pengajuan: ${error.message}` }
  }

  revalidatePath('/', 'layout')
  return {
    success:
      input.decision === 'approved'
        ? 'Pengajuan disetujui! Pemohon diwajibkan mengunggah nota belanja.'
        : 'Pengajuan telah ditolak.',
  }
}

export async function finalizeExpenseReceiptAction(input: {
  requestId: string
  realizedAmount?: number
}): Promise<{ error?: string; success?: string }> {
  const staff = await requireStaff()
  const supabase = await createClient()

  const { data: reqRow } = await supabase
    .from('expense_requests')
    .select('id, receipt_url, realized_amount, amount')
    .eq('id', input.requestId)
    .maybeSingle()

  if (!reqRow) {
    return { error: 'Data pengajuan tidak ditemukan.' }
  }

  if (!reqRow.receipt_url) {
    return {
      error:
        'Nota belum diunggah! Pengeluaran tidak dapat diselesaikan tanpa bukti nota belanja.',
    }
  }

  const finalAmount =
    input.realizedAmount && input.realizedAmount > 0
      ? input.realizedAmount
      : Number(reqRow.realized_amount ?? reqRow.amount)

  const { error } = await supabase
    .from('expense_requests')
    .update({
      realized_amount: finalAmount,
      status: 'completed',
      completed_at: new Date().toISOString(),
      completed_by: staff.id,
    })
    .eq('id', input.requestId)

  if (error) {
    return { error: `Gagal menyelesaikan pengeluaran: ${error.message}` }
  }

  revalidatePath('/', 'layout')
  return {
    success: 'Nota terverifikasi! Pengeluaran resmi tercatat ke Buku Kas.',
  }
}

export async function createDirectExpenseAction(input: {
  title: string
  category: string
  amount: number
  description: string
  receiptUrl: string
}): Promise<{ error?: string; success?: string }> {
  const staff = await requireStaff()
  const supabase = await createClient()

  if (!input.title.trim() || !input.receiptUrl) {
    return { error: 'Judul pengeluaran dan foto nota belanja wajib diisi.' }
  }

  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    return { error: 'Nominal pengeluaran harus lebih dari Rp 0.' }
  }

  const nowIso = new Date().toISOString()

  const { error } = await supabase.from('expense_requests').insert({
    requested_by: staff.id,
    title: input.title.trim(),
    category: input.category.trim() || 'Operasional Kelas',
    amount: input.amount,
    realized_amount: input.amount,
    description: input.description.trim() || input.title.trim(),
    receipt_url: input.receiptUrl,
    receipt_uploaded_at: nowIso,
    status: 'completed',
    approved_at: nowIso,
    approved_by: staff.id,
    completed_at: nowIso,
    completed_by: staff.id,
  })

  if (error) {
    return { error: `Gagal mencatat pengeluaran: ${error.message}` }
  }

  revalidatePath('/', 'layout')
  return {
    success: 'Pengeluaran beserta nota berhasil dicatat langsung ke Buku Kas!',
  }
}

export async function createBillingPeriodAction(input: {
  name: string
  periodType: PeriodType
  amount: number
  dueDate: string
  description: string
}): Promise<{ error?: string; success?: string }> {
  const staff = await requireStaff()
  const supabase = await createClient()

  if (!input.name.trim()) {
    return { error: 'Nama periode tagihan wajib diisi.' }
  }

  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    return { error: 'Nominal tagihan harus lebih dari Rp 0.' }
  }

  const { error } = await supabase.from('billing_periods').insert({
    name: input.name.trim(),
    period_type: input.periodType,
    amount: input.amount,
    due_date: input.dueDate || null,
    description: input.description.trim() || null,
    is_active: true,
    created_by: staff.id,
  })

  if (error) {
    return { error: `Gagal membuat periode kas: ${error.message}` }
  }

  revalidatePath('/', 'layout')
  return { success: `Periode "${input.name.trim()}" berhasil dibuka!` }
}

export async function toggleBillingPeriodAction(
  periodId: string,
  nextActive: boolean
): Promise<{ error?: string; success?: string }> {
  await requireStaff()
  const supabase = await createClient()

  const { error } = await supabase
    .from('billing_periods')
    .update({ is_active: nextActive })
    .eq('id', periodId)

  if (error) {
    return { error: `Gagal mengubah status periode: ${error.message}` }
  }

  revalidatePath('/', 'layout')
  return {
    success: nextActive
      ? 'Periode tagihan kembali diaktifkan.'
      : 'Periode tagihan ditutup.',
  }
}

export async function updateClassSettingsAction(input: {
  className: string
  classSubtitle: string
  bankName: string
  accountNumber: string
  accountHolder: string
  defaultKasAmount: number
  activeCawu?: number
  qrisUrl: string | null
  enabledPaymentMethods: PaymentMethod[]
}): Promise<{ error?: string; success?: string }> {
  await requireStaff()
  const supabase = await createClient()

  if (!input.className.trim()) {
    return { error: 'Nama kelas tidak boleh kosong.' }
  }

  const allowed: PaymentMethod[] = ['transfer', 'qris', 'tunai']
  const cleanMethods = allowed.filter((m) =>
    input.enabledPaymentMethods.includes(m)
  )

  if (cleanMethods.length === 0) {
    return { error: 'Pilih minimal satu metode pembayaran yang diterima.' }
  }

  const { error } = await supabase.from('class_settings').upsert({
    id: 1,
    class_name: input.className.trim(),
    class_subtitle: input.classSubtitle.trim() || null,
    bank_name: input.bankName.trim() || null,
    account_number: input.accountNumber.trim() || null,
    account_holder: input.accountHolder.trim() || null,
    default_kas_amount:
      Number.isFinite(input.defaultKasAmount) && input.defaultKasAmount >= 0
        ? input.defaultKasAmount
        : 10000,
    active_cawu: normalizeCawu(input.activeCawu, 1),
    qris_url: input.qrisUrl,
    enabled_payment_methods: cleanMethods,
    updated_at: new Date().toISOString(),
  })

  if (error) {
    if (error.message.includes('active_cawu')) {
      return {
        error:
          'Jalankan script supabase/migrations/20261206_cawu_academic_term.sql di Supabase SQL Editor untuk mengaktifkan pengaturan Cawu Aktif.',
      }
    }
    if (error.message.includes('enabled_payment_methods')) {
      return {
        error:
          'Jalankan script supabase/migrations/20261205_three_roles_and_payment_methods.sql di Supabase SQL Editor terlebih dahulu.',
      }
    }
    return { error: `Gagal menyimpan pengaturan: ${error.message}` }
  }

  revalidatePath('/', 'layout')
  return { success: 'Pengaturan kelas & metode pembayaran berhasil disimpan!' }
}

// ============================================================================
// MASTER ANGGOTA ACTIONS — KHUSUS ROLE 'admin' SAJA
// ============================================================================

export async function updateMemberRoleAction(
  memberId: string,
  role: UserRole
): Promise<{ error?: string; success?: string }> {
  const { admin, error: authErr } = await ensureSuperAdmin()
  if (authErr || !admin) return { error: authErr }

  if (memberId === admin.id && role !== 'admin') {
    return { error: 'Anda tidak dapat mencabut peran Admin milik sendiri.' }
  }

  const validRole = normalizeRole(role)
  const supabase = await createClient()
  const { error } = await supabase
    .from('profiles')
    .update({ role: validRole })
    .eq('id', memberId)

  if (error) {
    if (error.message.includes('profiles_role_check')) {
      return {
        error:
          'Jalankan script supabase/migrations/20261205_five_roles_rbac.sql di Supabase SQL Editor untuk mengaktifkan role Sekretaris & Tim Kurikulum.',
      }
    }
    return { error: `Gagal mengubah peran anggota: ${error.message}` }
  }

  revalidatePath('/', 'layout')
  return { success: 'Peran anggota berhasil diperbarui.' }
}

export async function createMemberAccountAction(input: {
  fullName: string
  nim: string
  email: string
  password: string
  role: UserRole
}): Promise<{ error?: string; success?: string }> {
  const { error: authErr } = await ensureSuperAdmin()
  if (authErr) return { error: authErr }

  const fullName = input.fullName.trim()
  const nim = input.nim.trim()
  const email = input.email.trim().toLowerCase()
  const password = input.password
  const role = normalizeRole(input.role)

  if (!fullName || !email || !password) {
    return { error: 'Nama lengkap, email, dan password wajib diisi.' }
  }

  if (password.length < 6) {
    return { error: 'Password minimal 6 karakter.' }
  }

  const adminSupabase = createAdminClient()
  if (!adminSupabase) {
    return { error: MISSING_SERVICE_ROLE_MSG }
  }

  const { data, error } = await adminSupabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: {
      full_name: fullName,
      nim: nim || null,
      role,
    },
  })

  if (error || !data.user) {
    return {
      error: `Gagal membuat akun anggota: ${error?.message || 'Unknown error'}`,
    }
  }

  const { error: profileError } = await adminSupabase.from('profiles').upsert({
    id: data.user.id,
    email,
    full_name: fullName,
    nim: nim || null,
    role,
  })

  if (profileError) {
    if (profileError.message.includes('profiles_role_check')) {
      return {
        error:
          'Akun dibuat, namun jalankan script supabase/migrations/20261205_five_roles_rbac.sql di Supabase SQL Editor agar seluruh 5 role didukung.',
      }
    }
    return {
      error: `Akun dibuat namun gagal menyimpan profil: ${profileError.message}`,
    }
  }

  revalidatePath('/', 'layout')
  return { success: `Akun "${fullName}" berhasil ditambahkan.` }
}

export interface CsvMemberImportRow {
  fullName: string
  nim: string
  email: string
  password: string
  role: UserRole
}

export async function bulkImportMembersAction(
  rows: CsvMemberImportRow[]
): Promise<{
  error?: string
  success?: string
  created?: number
  skipped?: number
}> {
  const { error: authErr } = await ensureSuperAdmin()
  if (authErr) return { error: authErr }

  if (!Array.isArray(rows) || rows.length === 0) {
    return { error: 'Tidak ada data anggota valid untuk diimpor.' }
  }

  if (rows.length > 200) {
    return { error: 'Maksimal 200 baris per satu kali impor CSV.' }
  }

  const adminSupabase = createAdminClient()
  if (!adminSupabase) {
    return { error: MISSING_SERVICE_ROLE_MSG }
  }

  let created = 0
  let skipped = 0
  let firstErrorMsg: string | null = null

  for (const row of rows) {
    const fullName = (row.fullName ?? '').trim()
    const nim = (row.nim ?? '').trim()
    const email = (row.email ?? '').trim().toLowerCase()
    const password = row.password ?? ''
    const role = normalizeRole(row.role)

    if (!fullName || !email || password.length < 6) {
      skipped++
      continue
    }

    const { data, error } = await adminSupabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        full_name: fullName,
        nim: nim || null,
        role,
      },
    })

    if (error || !data.user) {
      skipped++
      if (!firstErrorMsg && error?.message) {
        firstErrorMsg = `${email}: ${error.message}`
      }
      continue
    }

    const { error: profileErr } = await adminSupabase.from('profiles').upsert({
      id: data.user.id,
      email,
      full_name: fullName,
      nim: nim || null,
      role,
    })

    if (profileErr) {
      if (!firstErrorMsg) firstErrorMsg = profileErr.message
    }

    created++
  }

  revalidatePath('/', 'layout')

  if (created === 0) {
    return {
      error: `Tidak ada anggota baru yang berhasil diimpor (${skipped} baris dilewati${firstErrorMsg ? ` — ${firstErrorMsg}` : ''}).`,
    }
  }

  return {
    created,
    skipped,
    success:
      skipped > 0
        ? `Berhasil mengimpor ${created} anggota (${skipped} dilewati karena sudah terdaftar/tidak valid).`
        : `Berhasil mengimpor seluruh ${created} anggota kelas!`,
  }
}

export async function deleteMemberAccountAction(
  memberId: string
): Promise<{ error?: string; success?: string }> {
  const { admin, error: authErr } = await ensureSuperAdmin()
  if (authErr || !admin) return { error: authErr }

  if (memberId === admin.id) {
    return { error: 'Anda tidak dapat menghapus akun Anda sendiri.' }
  }

  const adminSupabase = createAdminClient()
  if (!adminSupabase) {
    return { error: MISSING_SERVICE_ROLE_MSG }
  }

  const { error } = await adminSupabase.auth.admin.deleteUser(memberId)
  if (error) {
    return { error: `Gagal menghapus akun anggota: ${error.message}` }
  }

  revalidatePath('/', 'layout')
  return { success: 'Akun anggota berhasil dihapus dari Master Anggota.' }
}

export async function resetMemberPasswordAction(
  memberId: string,
  newPassword: string
): Promise<{ error?: string; success?: string }> {
  const { error: authErr } = await ensureSuperAdmin()
  if (authErr) return { error: authErr }

  const cleanPassword = newPassword ?? ''
  if (cleanPassword.length < 6) {
    return { error: 'Password baru minimal 6 karakter.' }
  }

  const adminSupabase = createAdminClient()
  if (!adminSupabase) {
    return { error: MISSING_SERVICE_ROLE_MSG }
  }

  const { error } = await adminSupabase.auth.admin.updateUserById(memberId, {
    password: cleanPassword,
  })

  if (error) {
    return { error: `Gagal mereset password anggota: ${error.message}` }
  }

  return { success: 'Password anggota berhasil diperbarui.' }
}
