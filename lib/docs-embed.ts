export interface ParsedDocEmbed {
  providerLabel: string
  embedUrl: string | null
  youtubeEmbedUrl: string | null
  isYoutube: boolean
  cleanExternalUrl: string
}

function parseYoutubeStartSeconds(rawParam: string | null): number | null {
  if (!rawParam) return null
  const clean = rawParam.trim().toLowerCase()
  if (/^\d+$/.test(clean)) {
    const sec = Number(clean)
    return sec > 0 ? sec : null
  }
  // Format seperti 1h2m30s atau 2m15s atau 90s
  const match = clean.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/)
  if (!match) return null
  const h = Number(match[1] ?? 0)
  const m = Number(match[2] ?? 0)
  const s = Number(match[3] ?? 0)
  const total = h * 3600 + m * 60 + s
  return total > 0 ? total : null
}

/**
 * Mengekstrak URL embed YouTube dari berbagai format link:
 * - https://www.youtube.com/watch?v=VIDEO_ID (&t=90s)
 * - https://youtu.be/VIDEO_ID (?t=90)
 * - https://www.youtube.com/live/VIDEO_ID
 * - https://www.youtube.com/shorts/VIDEO_ID
 * - https://www.youtube.com/embed/VIDEO_ID
 * - https://www.youtube.com/playlist?list=PLAYLIST_ID
 */
export function extractYoutubeEmbedUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim()
  if (!trimmed) return null

  try {
    const url = new URL(trimmed)
    const host = url.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '')
    const path = url.pathname

    let videoId: string | null = null
    const listId = url.searchParams.get('list')
    const startSec =
      parseYoutubeStartSeconds(url.searchParams.get('t')) ??
      parseYoutubeStartSeconds(url.searchParams.get('start'))

    if (host === 'youtu.be') {
      const seg = path.split('/').filter(Boolean)[0]
      if (seg && /^[a-zA-Z0-9_-]{6,20}$/.test(seg)) {
        videoId = seg
      }
    } else if (
      host === 'youtube.com' ||
      host === 'youtube-nocookie.com'
    ) {
      if (path === '/watch') {
        const v = url.searchParams.get('v')
        if (v && /^[a-zA-Z0-9_-]{6,20}$/.test(v)) {
          videoId = v
        }
      } else {
        const pathMatch = path.match(
          /^\/(?:embed|live|shorts|v)\/([a-zA-Z0-9_-]{6,20})/
        )
        if (pathMatch?.[1]) {
          videoId = pathMatch[1]
        }
      }
    }

    if (videoId) {
      const params = new URLSearchParams({ rel: '0' })
      if (startSec) params.set('start', String(startSec))
      if (listId) params.set('list', listId)
      return `https://www.youtube.com/embed/${videoId}?${params.toString()}`
    }

    if (
      (host === 'youtube.com' || host === 'youtube-nocookie.com') &&
      path === '/playlist' &&
      listId
    ) {
      return `https://www.youtube.com/embed/videoseries?list=${encodeURIComponent(listId)}&rel=0`
    }

    return null
  } catch {
    return null
  }
}

/**
 * Mengubah link YouTube / Google Docs / Slides / Sheets / Drive biasa menjadi URL embed
 * sehingga anggota kelas PPTI 26 dapat menonton video atau membaca dokumen langsung di dalam website.
 */
export function parseDocumentEmbed(rawUrl: string): ParsedDocEmbed {
  const trimmed = rawUrl.trim()

  const ytEmbed = extractYoutubeEmbedUrl(trimmed)
  if (ytEmbed) {
    return {
      providerLabel: 'YouTube',
      embedUrl: ytEmbed,
      youtubeEmbedUrl: ytEmbed,
      isYoutube: true,
      cleanExternalUrl: trimmed,
    }
  }

  try {
    const url = new URL(trimmed)
    const host = url.hostname.toLowerCase()
    const path = url.pathname

    // 1. Google Docs: /document/d/{ID}/...
    const docMatch = path.match(/\/document\/d\/([a-zA-Z0-9_-]+)/)
    if (host.includes('docs.google.com') && docMatch?.[1]) {
      const id = docMatch[1]
      return {
        providerLabel: 'Google Docs',
        embedUrl: `https://docs.google.com/document/d/${id}/preview`,
        youtubeEmbedUrl: null,
        isYoutube: false,
        cleanExternalUrl: trimmed,
      }
    }

    // 2. Google Docs Published: /document/d/e/{PUB_ID}/pub
    const pubDocMatch = path.match(/\/document/i) && path.match(/\/document\/d\/e\/([a-zA-Z0-9_-]+)/)
    if (host.includes('docs.google.com') && pubDocMatch?.[1]) {
      const pubId = pubDocMatch[1]
      return {
        providerLabel: 'Google Docs',
        embedUrl: `https://docs.google.com/document/d/e/${pubId}/pub?embedded=true`,
        youtubeEmbedUrl: null,
        isYoutube: false,
        cleanExternalUrl: trimmed,
      }
    }

    // 3. Google Slides: /presentation/d/{ID}/...
    const slideMatch = path.match(/\/presentation\/d\/([a-zA-Z0-9_-]+)/)
    if (host.includes('docs.google.com') && slideMatch?.[1]) {
      const id = slideMatch[1]
      return {
        providerLabel: 'Google Slides',
        embedUrl: `https://docs.google.com/presentation/d/${id}/embed`,
        youtubeEmbedUrl: null,
        isYoutube: false,
        cleanExternalUrl: trimmed,
      }
    }

    // 4. Google Sheets: /spreadsheets/d/{ID}/...
    const sheetMatch = path.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/)
    if (host.includes('docs.google.com') && sheetMatch?.[1]) {
      const id = sheetMatch[1]
      return {
        providerLabel: 'Google Sheets',
        embedUrl: `https://docs.google.com/spreadsheets/d/${id}/preview`,
        youtubeEmbedUrl: null,
        isYoutube: false,
        cleanExternalUrl: trimmed,
      }
    }

    // 5. Google Drive File (PDF / Gambar / Materi): /file/d/{ID}/...
    const driveMatch = path.match(/\/file\/d\/([a-zA-Z0-9_-]+)/)
    if (host.includes('drive.google.com') && driveMatch?.[1]) {
      const id = driveMatch[1]
      return {
        providerLabel: 'Google Drive',
        embedUrl: `https://drive.google.com/file/d/${id}/preview`,
        youtubeEmbedUrl: null,
        isYoutube: false,
        cleanExternalUrl: trimmed,
      }
    }

    if (host.includes('notion.so') || host.includes('notion.site')) {
      return {
        providerLabel: 'Notion',
        embedUrl: null,
        youtubeEmbedUrl: null,
        isYoutube: false,
        cleanExternalUrl: trimmed,
      }
    }

    return {
      providerLabel: 'Tautan Materi',
      embedUrl: null,
      youtubeEmbedUrl: null,
      isYoutube: false,
      cleanExternalUrl: trimmed,
    }
  } catch {
    return {
      providerLabel: 'Tautan Materi',
      embedUrl: null,
      youtubeEmbedUrl: null,
      isYoutube: false,
      cleanExternalUrl: trimmed,
    }
  }
}
