import type { Metadata } from 'next'
import { GeistSans } from 'geist/font/sans'
import { GeistMono } from 'geist/font/mono'
import { Toaster } from 'sonner'
import './globals.css'

export const metadata: Metadata = {
  title: 'PPTI 26 — Super App Kelas',
  description:
    'Super App Kelas PPTI 26: Utilitas akademik, waktu presisi kelas, catatan kurikulum, serta transparansi kas dan anggaran kelas.',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html
      lang="id"
      className={`${GeistSans.variable} ${GeistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-background text-foreground font-sans">
        {children}
        <Toaster richColors closeButton position="top-right" />
      </body>
    </html>
  )
}
