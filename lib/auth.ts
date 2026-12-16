import { cache } from 'react'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { isSupabaseConfigured } from '@/lib/supabase/env'
import type { ClassSettings, Profile, UserRole } from '@/lib/types'
import { isStaffRole } from '@/lib/utils'

const VALID_ROLES = new Set<UserRole>([
  'admin',
  'bendahara',
  'sekretaris',
  'kurikulum',
  'member',
])

/**
 * Deduplikasi pembacaan sesi Supabase Auth & baris profil pengguna per request SSR
 * menggunakan React.cache() sehingga Layout dan Page berbagi hasil yang sama tanpa query ganda.
 */
export const requireProfile = cache(async (): Promise<Profile> => {
  if (!isSupabaseConfigured()) {
    redirect('/setup')
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle()

  if (profile) {
    return profile as Profile
  }

  const rawRole = user.user_metadata?.role as UserRole | undefined
  const validRole: UserRole =
    rawRole && VALID_ROLES.has(rawRole) ? rawRole : 'member'

  return {
    id: user.id,
    email: user.email ?? '',
    full_name:
      (user.user_metadata?.full_name as string | undefined) ??
      user.email?.split('@')[0] ??
      'Anggota PPTI 26',
    nim: (user.user_metadata?.nim as string | undefined) ?? null,
    role: validRole,
    created_at: user.created_at,
  }
})

/**
 * Deduplikasi pembacaan pengaturan kelas (termasuk active_cawu) per request SSR.
 */
export const getCachedClassSettings = cache(
  async (): Promise<ClassSettings | null> => {
    if (!isSupabaseConfigured()) return null
    const supabase = await createClient()
    const { data } = await supabase
      .from('class_settings')
      .select('*')
      .eq('id', 1)
      .maybeSingle()
    return (data as ClassSettings | null) ?? null
  }
)

/**
 * Mengizinkan Pengurus Keuangan ('admin' maupun 'bendahara')
 * untuk operasional kas, verifikasi bukti, periode, dan pengaturan rekening.
 */
export async function requireStaff(): Promise<Profile> {
  const profile = await requireProfile()
  if (!isStaffRole(profile.role)) {
    redirect('/')
  }
  return profile
}

/**
 * Mengizinkan HANYA 'admin' untuk mengelola Master Anggota
 * (Tambah, Import CSV, Ubah Role, Reset Password, dan Hapus Anggota).
 */
export async function requireSuperAdmin(): Promise<Profile> {
  const profile = await requireProfile()
  if (profile.role !== 'admin') {
    throw new Error('Hanya Admin yang memiliki izin mengubah Master Anggota.')
  }
  return profile
}
