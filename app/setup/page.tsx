import { Suspense } from 'react'
import Link from 'next/link'
import {
  CheckCircle2,
  AlertCircle,
  Database,
  KeyRound,
  ShieldCheck,
  ArrowRight,
  Command,
} from 'lucide-react'
import { isSupabaseConfigured } from '@/lib/supabase/env'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'

function SetupStatusCard() {
  const configured = isSupabaseConfigured()

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-3">
          <CardTitle className="flex items-center gap-2">
            {configured ? (
              <CheckCircle2 className="size-4 text-green-600" />
            ) : (
              <AlertCircle className="size-4 text-amber-500" />
            )}
            {configured
              ? 'Environment Variables Supabase Terdeteksi'
              : 'Menunggu Konfigurasi .env.local'}
          </CardTitle>
          <Badge variant="outline">
            {configured ? 'Siap Digunakan' : 'Belum Terhubung'}
          </Badge>
        </div>
        <CardDescription>
          {configured
            ? 'URL dan Anon Key Supabase sudah terpasang. Pastikan script SQL migrasi sudah dijalankan, lalu masuk ke aplikasi.'
            : 'Buat file .env.local di root folder project dan isi dengan URL serta Anon Key dari dashboard Supabase Anda.'}
        </CardDescription>
      </CardHeader>
      {configured && (
        <CardContent>
          <Button asChild size="sm">
            <Link href="/login">
              Buka Halaman Login
              <ArrowRight />
            </Link>
          </Button>
        </CardContent>
      )}
    </Card>
  )
}

export default function SetupPage() {
  return (
    <div className="bg-muted/40 min-h-svh px-4 py-14">
      <div className="mx-auto max-w-2xl space-y-8">
        <div className="space-y-2">
          <div className="mb-4 flex items-center gap-2.5 text-sm font-semibold tracking-[-0.015em]">
            <div className="bg-primary text-primary-foreground flex size-6 items-center justify-center rounded-md">
              <Command className="size-3.5" />
            </div>
            <span>PPTI 26</span>
          </div>
          <h1 className="text-[1.4375rem] leading-[1.25] font-semibold tracking-[-0.025em]">
            Konfigurasi Database Supabase
          </h1>
          <p className="text-muted-foreground text-sm leading-[1.618]">
            Ikuti tiga langkah berikut untuk mengaktifkan autentikasi anggota,
            penyimpanan bukti pembayaran, dan buku besar kas transparan.
          </p>
        </div>

        <Suspense fallback={<Skeleton className="h-32 w-full" />}>
          <SetupStatusCard />
        </Suspense>

        <div className="grid gap-5">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <KeyRound className="text-muted-foreground size-4" />
                1. Buat file{' '}
                <code className="bg-muted rounded px-1.5 py-0.5 font-mono text-xs font-medium">
                  .env.local
                </code>
              </CardTitle>
              <CardDescription>
                Salin kredensial dari Supabase Dashboard &rarr; Project Settings
                &rarr; API, lalu jalankan ulang{' '}
                <code className="bg-muted rounded px-1.5 py-0.5 font-mono text-xs">
                  pnpm dev
                </code>
                .
              </CardDescription>
            </CardHeader>
            <CardContent>
              <pre className="bg-muted overflow-x-auto rounded-lg border p-4 font-mono text-xs leading-[1.6]">
{`NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...`}
              </pre>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Database className="text-muted-foreground size-4" />
                2. Jalankan SQL Schema di Supabase SQL Editor
              </CardTitle>
              <CardDescription>
                Salin seluruh isi file{' '}
                <code className="bg-muted rounded px-1.5 py-0.5 font-mono text-xs">
                  supabase/migrations/20261204_kasflow_complete_schema.sql
                </code>{' '}
                ke SQL Editor di Supabase dan klik Run.
              </CardDescription>
            </CardHeader>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="text-muted-foreground size-4" />
                3. Buat Akun Bendahara Pertama di Supabase Auth
              </CardTitle>
              <CardDescription>
                Tambahkan akun pertama melalui menu Authentication &rarr; Users
                &rarr; Add user di Supabase Dashboard. Selanjutnya Bendahara
                dapat menambahkan atau menghapus akun anggota langsung dari
                Panel Bendahara.
              </CardDescription>
            </CardHeader>
          </Card>
        </div>
      </div>
    </div>
  )
}
