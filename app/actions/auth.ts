'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { isSupabaseConfigured } from '@/lib/supabase/env'
import { resolveLoginIdentifierToEmail } from '@/lib/username-auth'

export type AuthActionState = {
  error?: string
}

export async function signInAction(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  if (!isSupabaseConfigured()) {
    return { error: 'Konfigurasi Supabase (.env.local) belum diisi.' }
  }

  const identifier = String(
    formData.get('username') ?? formData.get('email') ?? ''
  ).trim()
  const password = String(formData.get('password') ?? '')

  if (!identifier || !password) {
    return { error: 'Username dan password wajib diisi.' }
  }

  const resolvedEmail = resolveLoginIdentifierToEmail(identifier)

  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithPassword({
    email: resolvedEmail,
    password,
  })

  if (error) {
    if (error.message.toLowerCase().includes('invalid login credentials')) {
      return { error: 'Username atau password tidak sesuai.' }
    }
    return { error: error.message }
  }

  revalidatePath('/', 'layout')
  redirect('/')
}

export async function signOutAction() {
  if (isSupabaseConfigured()) {
    const supabase = await createClient()
    await supabase.auth.signOut()
  }
  revalidatePath('/', 'layout')
  redirect('/login')
}

export async function changeOwnPasswordAction(input: {
  currentPassword: string
  newPassword: string
}): Promise<{ error?: string; success?: string }> {
  if (!isSupabaseConfigured()) {
    return { error: 'Konfigurasi Supabase (.env.local) belum diisi.' }
  }

  const currentPassword = input.currentPassword ?? ''
  const newPassword = input.newPassword ?? ''

  if (!currentPassword || !newPassword) {
    return { error: 'Password saat ini dan password baru wajib diisi.' }
  }

  if (newPassword.length < 6) {
    return { error: 'Password baru minimal 6 karakter.' }
  }

  if (currentPassword === newPassword) {
    return { error: 'Password baru harus berbeda dari password saat ini.' }
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user?.email) {
    return { error: 'Sesi login tidak ditemukan. Silakan masuk kembali.' }
  }

  const { error: verifyError } = await supabase.auth.signInWithPassword({
    email: user.email,
    password: currentPassword,
  })

  if (verifyError) {
    return { error: 'Password saat ini tidak sesuai.' }
  }

  const { error: updateError } = await supabase.auth.updateUser({
    password: newPassword,
  })

  if (updateError) {
    return { error: `Gagal memperbarui password: ${updateError.message}` }
  }

  return { success: 'Password akun Anda berhasil diperbarui.' }
}
