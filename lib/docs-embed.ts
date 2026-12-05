export interface ParsedDocEmbed {
  providerLabel: string
  embedUrl: string | null
  cleanExternalUrl: string
}

/**
 * Mengubah link Google Docs / Slides / Sheets / Drive biasa menjadi URL embed preview
 * sehingga anggota kelas PPTI 26 dapat membaca isi dokumen langsung di dalam aplikasi.
 */
export function parseDocumentEmbed(rawUrl: string): ParsedDocEmbed {
  const trimmed = rawUrl.trim()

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
        cleanExternalUrl: trimmed,
      }
    }

    // 2. Google Docs Published: /document/d/e/{PUB_ID}/pub
    const pubDocMatch = path.match(/\/document\/d\/e\/([a-zA-Z0-9_-]+)/)
    if (host.includes('docs.google.com') && pubDocMatch?.[1]) {
      const pubId = pubDocMatch[1]
      return {
        providerLabel: 'Google Docs',
        embedUrl: `https://docs.google.com/document/d/e/${pubId}/pub?embedded=true`,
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
        cleanExternalUrl: trimmed,
      }
    }

    if (host.includes('notion.so') || host.includes('notion.site')) {
      return {
        providerLabel: 'Notion',
        embedUrl: null,
        cleanExternalUrl: trimmed,
      }
    }

    return {
      providerLabel: 'Tautan Dokumen',
      embedUrl: null,
      cleanExternalUrl: trimmed,
    }
  } catch {
    return {
      providerLabel: 'Tautan Dokumen',
      embedUrl: null,
      cleanExternalUrl: trimmed,
    }
  }
}
