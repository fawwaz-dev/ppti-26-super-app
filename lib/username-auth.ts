const INTERNAL_AUTH_DOMAIN = 'ppti26.id'
const INTERNAL_PREFIX = 'u.'

export function normalizeUsername(raw: string): string {
  return raw.trim().replace(/^@+/, '').toLowerCase()
}

/**
 * Mengonversi username (termasuk yang diawali '_', mengandung '._.', atau angka)
 * secara 1-ke-1 (lossless) menjadi alamat email alfanumerik murni untuk Supabase Auth.
 */
export function usernameToAuthEmail(rawUsername: string): string {
  const clean = normalizeUsername(rawUsername)
  let encoded = ''

  for (const ch of clean) {
    if ((ch >= 'a' && ch <= 'y') || (ch >= '0' && ch <= '9')) {
      encoded += ch
    } else if (ch === 'z') {
      encoded += 'zz'
    } else if (ch === '_') {
      encoded += 'zu'
    } else if (ch === '.') {
      encoded += 'zd'
    } else {
      encoded += `zx${ch.charCodeAt(0).toString(16).padStart(2, '0')}`
    }
  }

  return `${INTERNAL_PREFIX}${encoded}@${INTERNAL_AUTH_DOMAIN}`
}

/**
 * Mengembalikan username asli dari email internal Supabase Auth (jika merupakan akun username PPTI 26).
 */
export function authEmailToUsername(
  email: string | null | undefined
): string | null {
  if (!email) return null
  const lower = email.trim().toLowerCase()
  const suffix = `@${INTERNAL_AUTH_DOMAIN}`
  if (!lower.startsWith(INTERNAL_PREFIX) || !lower.endsWith(suffix)) {
    return null
  }

  const encoded = lower.slice(
    INTERNAL_PREFIX.length,
    lower.length - suffix.length
  )
  let decoded = ''
  let i = 0

  while (i < encoded.length) {
    if (encoded[i] === 'z' && i + 1 < encoded.length) {
      const next = encoded[i + 1]
      if (next === 'z') {
        decoded += 'z'
        i += 2
        continue
      }
      if (next === 'u') {
        decoded += '_'
        i += 2
        continue
      }
      if (next === 'd') {
        decoded += '.'
        i += 2
        continue
      }
      if (next === 'x' && i + 3 < encoded.length) {
        const hex = encoded.slice(i + 2, i + 4)
        const code = Number.parseInt(hex, 16)
        if (!Number.isNaN(code)) {
          decoded += String.fromCharCode(code)
          i += 4
          continue
        }
      }
    }
    decoded += encoded[i]
    i += 1
  }

  return decoded || null
}

/**
 * Menerima input login berupa Username ('aaronn.nathanael' atau '@aaronn.nathanael')
 * maupun Email (untuk akun Admin lama yang menggunakan email biasa).
 */
export function resolveLoginIdentifierToEmail(identifier: string): string {
  const trimmed = identifier.trim()
  if (
    !trimmed.startsWith('@') &&
    /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(trimmed)
  ) {
    return trimmed.toLowerCase()
  }
  return usernameToAuthEmail(trimmed)
}

/**
 * Menampilkan @username yang bersih pada tabel anggota, ceklis iuran, dan menu profil.
 */
export function formatProfileHandle(profile: {
  nim?: string | null
  email: string
}): string {
  const rawNim = (profile.nim ?? '').trim()
  if (rawNim.startsWith('@')) return rawNim
  const decoded = authEmailToUsername(profile.email)
  if (decoded) return `@${decoded}`
  if (rawNim) return rawNim
  return profile.email
}
