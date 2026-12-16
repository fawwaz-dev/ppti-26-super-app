'use client'

import { createClient } from '@/lib/supabase/client'

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const ALLOWED_TYPES = [...ALLOWED_IMAGE_TYPES, 'application/pdf']

const MAX_INPUT_IMAGE_BYTES = 12 * 1024 * 1024 // Terima foto kamera HP hingga 12 MB sebelum dikompres
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024 // Batas akhir bucket Supabase 5 MB
const TARGET_WEBP_BYTES = 300 * 1024 // Target < 300 KB agar hemat kuota 1 GB Supabase

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(objectUrl)
      resolve(img)
    }
    img.onerror = (err) => {
      URL.revokeObjectURL(objectUrl)
      reject(err)
    }
    img.src = objectUrl
  })
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality)
  })
}

async function compressImageToWebp(
  file: File,
  folder: 'income' | 'receipts' | 'qris'
): Promise<{ blob: Blob; ext: string; contentType: string }> {
  // Bila sudah WebP dan berukuran ringan (< 240 KB), tidak perlu dikompres ulang
  if (file.type === 'image/webp' && file.size <= 240 * 1024) {
    return { blob: file, ext: 'webp', contentType: 'image/webp' }
  }

  try {
    const img = await loadImageElement(file)
    const srcW = img.naturalWidth || img.width
    const srcH = img.naturalHeight || img.height

    if (!srcW || !srcH) {
      const fallbackExt = file.name.split('.').pop()?.toLowerCase() || 'jpg'
      return { blob: file, ext: fallbackExt, contentType: file.type }
    }

    // QRIS dijaga ekstra tajam untuk pemindaian kamera; bukti/nota dioptimalkan < 300 KB
    const maxDimFirstPass = folder === 'qris' ? 1280 : 1500
    const qualityFirstPass = folder === 'qris' ? 0.9 : 0.8

    const renderPass = async (maxDim: number, quality: number) => {
      const scale = Math.min(1, maxDim / Math.max(srcW, srcH))
      const targetW = Math.max(1, Math.round(srcW * scale))
      const targetH = Math.max(1, Math.round(srcH * scale))

      const canvas = document.createElement('canvas')
      canvas.width = targetW
      canvas.height = targetH
      const ctx = canvas.getContext('2d')
      if (!ctx) return null

      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(img, 0, 0, targetW, targetH)

      const webpBlob = await canvasToBlob(canvas, 'image/webp', quality)
      if (webpBlob && webpBlob.type === 'image/webp') {
        return { blob: webpBlob, ext: 'webp', contentType: 'image/webp' }
      }

      const jpegBlob = await canvasToBlob(canvas, 'image/jpeg', quality)
      if (jpegBlob) {
        return { blob: jpegBlob, ext: 'jpg', contentType: 'image/jpeg' }
      }
      return null
    }

    let result = await renderPass(maxDimFirstPass, qualityFirstPass)

    // Pass kedua khusus bukti transfer / nota bila masih > 300 KB
    if (
      result &&
      folder !== 'qris' &&
      result.blob.size > TARGET_WEBP_BYTES
    ) {
      const secondPass = await renderPass(1280, 0.68)
      if (secondPass && secondPass.blob.size < result.blob.size) {
        result = secondPass
      }
    }

    // Gunakan hasil kompresi hanya jika lebih hemat atau file asli melebihi batas upload 5 MB
    if (
      result &&
      (result.blob.size < file.size || file.size > MAX_UPLOAD_BYTES)
    ) {
      return result
    }
  } catch {
    // Fallback aman ke file asli jika browser gagal mendekode canvas
  }

  const origExt = file.name.split('.').pop()?.toLowerCase() || 'jpg'
  return { blob: file, ext: origExt, contentType: file.type }
}

export async function uploadProofFile(
  file: File,
  userId: string,
  folder: 'income' | 'receipts' | 'qris'
): Promise<{ publicUrl?: string; error?: string }> {
  if (!ALLOWED_TYPES.includes(file.type)) {
    return {
      error: 'Format file harus berupa gambar (JPG, PNG, WEBP) atau PDF.',
    }
  }

  const isPdf = file.type === 'application/pdf'

  if (isPdf && file.size > MAX_UPLOAD_BYTES) {
    return {
      error: 'Ukuran dokumen PDF maksimal 5 MB.',
    }
  }

  if (!isPdf && file.size > MAX_INPUT_IMAGE_BYTES) {
    return {
      error: 'Ukuran foto maksimal 12 MB.',
    }
  }

  let uploadBlob: Blob = file
  let ext = file.name.split('.').pop()?.toLowerCase() || (isPdf ? 'pdf' : 'jpg')
  let contentType = file.type

  if (!isPdf) {
    const compressed = await compressImageToWebp(file, folder)
    uploadBlob = compressed.blob
    ext = compressed.ext
    contentType = compressed.contentType
  }

  if (uploadBlob.size > MAX_UPLOAD_BYTES) {
    return {
      error: 'Ukuran file setelah dikompres masih melebihi 5 MB.',
    }
  }

  const safeName = file.name
    .replace(/\.[^/.]+$/, '')
    .replace(/[^a-zA-Z0-9-_]/g, '-')
    .slice(0, 40)

  // Tambahkan suffix acak singkat agar nama path tidak mudah ditebak
  const randSuffix = Math.random().toString(36).slice(2, 8)
  const filePath = `${userId}/${folder}/${Date.now()}-${randSuffix}-${safeName}.${ext}`

  const supabase = createClient()
  const { error: uploadError } = await supabase.storage
    .from('kas-proofs')
    .upload(filePath, uploadBlob, {
      cacheControl: '31536000',
      contentType,
      upsert: false,
    })

  if (uploadError) {
    return {
      error: `Gagal mengunggah file ke Storage: ${uploadError.message}. Pastikan script SQL migrasi (bucket kas-proofs) sudah dijalankan.`,
    }
  }

  const { data } = supabase.storage.from('kas-proofs').getPublicUrl(filePath)
  return { publicUrl: data.publicUrl }
}
