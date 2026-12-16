import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
import type { ClassSettings, PaymentMethod, UserRole } from './types'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatRupiah(amount: number | string | null | undefined): string {
  const numeric = typeof amount === 'string' ? Number(amount) : (amount ?? 0)
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Number.isFinite(numeric) ? numeric : 0)
}

export function formatDateId(
  dateStr: string | null | undefined,
  withTime = false
): string {
  if (!dateStr) return '-'
  const date = new Date(dateStr)
  if (Number.isNaN(date.getTime())) return '-'
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  }).format(date)
}

export function getInitials(nameOrEmail: string | null | undefined): string {
  if (!nameOrEmail) return 'AK'
  const cleaned = nameOrEmail.split('@')[0].trim()
  const parts = cleaned.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
  }
  return cleaned.slice(0, 2).toUpperCase()
}

export const INCOME_CATEGORY_LABELS: Record<string, string> = {
  kas_rutin: 'Kas Rutin',
  lainnya: 'Pemasukan Lainnya',
}

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  transfer: 'Transfer Rekening / E-Wallet',
  qris: 'Scan QRIS',
  tunai: 'Tunai ke Bendahara',
}

const VALID_PAYMENT_METHODS: PaymentMethod[] = ['transfer', 'qris', 'tunai']

export function getEnabledPaymentMethods(
  settings: Pick<ClassSettings, 'enabled_payment_methods'> | null | undefined
): PaymentMethod[] {
  const raw = settings?.enabled_payment_methods
  if (!Array.isArray(raw) || raw.length === 0) {
    // Default non-tunai: hanya Transfer & QRIS
    return ['transfer', 'qris']
  }
  const filtered = VALID_PAYMENT_METHODS.filter((m) => raw.includes(m))
  return filtered.length > 0 ? filtered : ['transfer', 'qris']
}

export const PERIOD_TYPE_LABELS: Record<string, string> = {
  weekly: 'Mingguan',
  monthly: 'Bulanan',
  event: 'Event / Agenda',
}

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Admin',
  bendahara: 'Bendahara',
  sekretaris: 'Sekretaris',
  kurikulum: 'Tim Kurikulum',
  member: 'Anggota',
}

export function isStaffRole(role: UserRole | string | null | undefined): boolean {
  return role === 'admin' || role === 'bendahara'
}

export function canManageCurriculum(
  role: UserRole | string | null | undefined
): boolean {
  return role === 'admin' || role === 'kurikulum'
}

export function canManageClassTasks(
  role: UserRole | string | null | undefined
): boolean {
  return role === 'admin' || role === 'sekretaris'
}

export function canManageAcademicCalendar(
  role: UserRole | string | null | undefined
): boolean {
  return role === 'admin' || role === 'sekretaris' || role === 'kurikulum'
}

/**
 * Seluruh pengurus kelas (Bendahara, Sekretaris, Tim Kurikulum) dan Anggota biasa
 * merupakan mahasiswa kelas PPTI 26 sehingga wajib membayar iuran kas.
 * Hanya role 'admin' (akun pengelola sistem) yang bebas iuran.
 */
export const CAWU_LIST = [1, 2, 3, 4, 5, 6, 7, 8] as const

export function normalizeCawu(value: number | string | null | undefined, fallback = 1): number {
  const num = typeof value === 'string' ? Number(value) : value
  if (typeof num === 'number' && Number.isInteger(num) && num >= 1 && num <= 8) {
    return num
  }
  return fallback
}

export function isBillableRole(
  role: UserRole | string | null | undefined
): boolean {
  return (
    role === 'member' ||
    role === 'bendahara' ||
    role === 'sekretaris' ||
    role === 'kurikulum'
  )
}
