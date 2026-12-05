'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Maximize2,
  Minimize2,
  Copy,
  Globe,
} from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'

type ZoneOption = {
  id: string
  shortLabel: string
  city: string
  timeZone: string
  utcLabel: string
}

const ZONE_OPTIONS: ZoneOption[] = [
  {
    id: 'wib',
    shortLabel: 'WIB',
    city: 'Jakarta / Waktu Indonesia Barat',
    timeZone: 'Asia/Jakarta',
    utcLabel: 'UTC+7',
  },
  {
    id: 'wita',
    shortLabel: 'WITA',
    city: 'Makassar / Bali',
    timeZone: 'Asia/Makassar',
    utcLabel: 'UTC+8',
  },
  {
    id: 'wit',
    shortLabel: 'WIT',
    city: 'Jayapura / Maluku',
    timeZone: 'Asia/Jayapura',
    utcLabel: 'UTC+9',
  },
  {
    id: 'utc',
    shortLabel: 'UTC',
    city: 'Coordinated Universal Time',
    timeZone: 'UTC',
    utcLabel: 'UTC+0',
  },
]

function formatZoneClock(
  timestampMs: number,
  timeZone: string,
  use24Hour: boolean
): { main: string; period?: string } {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: !use24Hour,
  }).formatToParts(new Date(timestampMs))

  const hh = parts.find((p) => p.type === 'hour')?.value ?? '00'
  const mm = parts.find((p) => p.type === 'minute')?.value ?? '00'
  const ss = parts.find((p) => p.type === 'second')?.value ?? '00'
  const dayPeriod = parts.find((p) => p.type === 'dayPeriod')?.value?.toUpperCase()

  return {
    main: `${hh}:${mm}:${ss}`,
    period: dayPeriod,
  }
}

function formatFullDateId(timestampMs: number, timeZone: string): string {
  return new Intl.DateTimeFormat('id-ID', {
    timeZone,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(timestampMs))
}

function getDayAndWeekOfYear(
  timestampMs: number,
  timeZone: string
): { dayOfYear: number; weekOfYear: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(timestampMs))

  const year = Number(parts.find((p) => p.type === 'year')?.value ?? 2026)
  const month = Number(parts.find((p) => p.type === 'month')?.value ?? 1)
  const day = Number(parts.find((p) => p.type === 'day')?.value ?? 1)

  const currentUtc = Date.UTC(year, month - 1, day)
  const startOfYearUtc = Date.UTC(year, 0, 1)
  const dayOfYear = Math.floor((currentUtc - startOfYearUtc) / 86_400_000) + 1
  const weekOfYear = Math.ceil(dayOfYear / 7)

  return { dayOfYear, weekOfYear }
}

export function LiveClock() {
  const containerRef = useRef<HTMLDivElement>(null)

  const [selectedZoneId, setSelectedZoneId] = useState<string>('wib')
  const [use24Hour, setUse24Hour] = useState<boolean>(true)
  const [showTenths, setShowTenths] = useState<boolean>(false)
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false)

  // Offset = deviceClockMs - serverClockMs (positif berarti jam perangkat lebih cepat)
  const [offsetMs, setOffsetMs] = useState<number>(0)
  const [rttMs, setRttMs] = useState<number | null>(null)
  const [syncing, setSyncing] = useState<boolean>(true)
  const [nowMs, setNowMs] = useState<number | null>(null)

  const measureServerClock = useCallback(async () => {
    try {
      let bestSample: { offset: number; rtt: number } | null = null

      // Ambil 3 sampel cepat seperti time.is lalu gunakan sampel dengan latensi RTT terkecil
      for (let i = 0; i < 3; i++) {
        const t0Perf = performance.now()
        const res = await fetch('/api/time', { cache: 'no-store' })
        const t1Perf = performance.now()
        const deviceAfterMs = Date.now()

        if (!res.ok) continue
        const payload = (await res.json()) as { serverTimeMs: number }
        const rtt = t1Perf - t0Perf
        const estimatedServerAtReceive = payload.serverTimeMs + rtt / 2
        const sampleOffset = deviceAfterMs - estimatedServerAtReceive

        if (!bestSample || rtt < bestSample.rtt) {
          bestSample = { offset: sampleOffset, rtt }
        }
      }

      if (bestSample) {
        setOffsetMs(Math.round(bestSample.offset))
        setRttMs(Math.round(bestSample.rtt))
      }
    } catch {
      // Fallback ke jam perangkat bila offline
    } finally {
      setSyncing(false)
    }
  }, [])

  function handleManualResync() {
    setSyncing(true)
    void measureServerClock()
  }

  useEffect(() => {
    const id = setTimeout(() => {
      void measureServerClock()
    }, 0)
    return () => clearTimeout(id)
  }, [measureServerClock])

  // Loop detak presisi tepat pada batas detik (atau 50ms saat mode desidetik aktif)
  useEffect(() => {
    let timerId: ReturnType<typeof setTimeout>

    function tick() {
      const calibrated = Date.now() - offsetMs
      setNowMs(calibrated)

      const delay = showTenths
        ? 50
        : Math.max(16, 1000 - (calibrated % 1000) + 2)
      timerId = setTimeout(tick, delay)
    }

    timerId = setTimeout(tick, 0)
    return () => clearTimeout(timerId)
  }, [offsetMs, showTenths])

  useEffect(() => {
    function handleFsChange() {
      setIsFullscreen(Boolean(document.fullscreenElement))
    }
    document.addEventListener('fullscreenchange', handleFsChange)
    return () => document.removeEventListener('fullscreenchange', handleFsChange)
  }, [])

  async function toggleFullscreen() {
    if (!containerRef.current) return
    try {
      if (!document.fullscreenElement) {
        await containerRef.current.requestFullscreen()
      } else {
        await document.exitFullscreen()
      }
    } catch {
      toast.error('Mode layar penuh tidak didukung pada browser ini.')
    }
  }

  const activeZone =
    ZONE_OPTIONS.find((z) => z.id === selectedZoneId) ?? ZONE_OPTIONS[0]

  const calibratedNow = nowMs ?? 0
  const clockFormatted = calibratedNow
    ? formatZoneClock(calibratedNow, activeZone.timeZone, use24Hour)
    : { main: '--:--:--', period: undefined }
  const tenthsDigit = calibratedNow
    ? Math.floor((calibratedNow % 1000) / 100)
    : 0
  const fullDateStr = calibratedNow
    ? formatFullDateId(calibratedNow, activeZone.timeZone)
    : 'Memuat kalibrasi waktu...'
  const { dayOfYear, weekOfYear } = calibratedNow
    ? getDayAndWeekOfYear(calibratedNow, activeZone.timeZone)
    : { dayOfYear: 0, weekOfYear: 0 }

  const absOffsetMs = Math.abs(offsetMs)
  const isExact = absOffsetMs < 1000

  function handleCopyTimestamp() {
    if (!calibratedNow) return
    const text = `${clockFormatted.main}${clockFormatted.period ? ` ${clockFormatted.period}` : ''} ${activeZone.shortLabel} — ${fullDateStr}`
    navigator.clipboard.writeText(text)
    toast.success('Waktu sekarang berhasil disalin ke clipboard')
  }

  return (
    <div className="space-y-6">
      {/* HERO CLOCK CARD (Mendukung Fullscreen Mode untuk Proyektor Kelas) */}
      <div
        ref={containerRef}
        className={cn(
          'bg-card text-card-foreground relative flex flex-col justify-between rounded-xl border p-6 shadow-xs transition-all sm:p-10',
          isFullscreen && 'min-h-svh justify-center rounded-none border-0 p-10 sm:p-16'
        )}
      >
        {/* Top Bar: Status Akurasi ala time.is + Kontrol */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {syncing ? (
              <Badge variant="secondary" className="gap-1.5 font-normal">
                <RefreshCw className="size-3 animate-spin" />
                Mengkalibrasi waktu server...
              </Badge>
            ) : isExact ? (
              <Badge variant="secondary" className="gap-1.5 font-normal">
                <CheckCircle2 className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                Waktu perangkat Anda tepat (selisih {absOffsetMs} ms)
              </Badge>
            ) : (
              <Badge variant="outline" className="gap-1.5 font-normal">
                <AlertCircle className="size-3.5 text-amber-500" />
                Jam perangkat Anda{' '}
                {offsetMs > 0 ? 'lebih cepat' : 'lebih lambat'}{' '}
                {(absOffsetMs / 1000).toFixed(1)} detik (otomatis dikoreksi)
              </Badge>
            )}

            {rttMs !== null && !syncing && (
              <span className="text-muted-foreground text-xs tabular-nums">
                &bull; Latensi {rttMs} ms
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              variant={use24Hour ? 'secondary' : 'outline'}
              size="sm"
              onClick={() => setUse24Hour((v) => !v)}
              className="h-8 px-2.5 text-xs"
            >
              {use24Hour ? '24 Jam' : '12 Jam'}
            </Button>

            <Button
              type="button"
              variant={showTenths ? 'secondary' : 'outline'}
              size="sm"
              onClick={() => setShowTenths((v) => !v)}
              className="h-8 px-2.5 text-xs font-mono"
            >
              .0s
            </Button>

            <Button
              type="button"
              variant="outline"
              size="icon"
              className="size-8"
              onClick={handleManualResync}
              disabled={syncing}
              title="Kalibrasi ulang waktu server"
            >
              <RefreshCw className={cn('size-3.5', syncing && 'animate-spin')} />
              <span className="sr-only">Sinkronkan ulang</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="icon"
              className="size-8"
              onClick={handleCopyTimestamp}
              title="Salin waktu sekarang"
            >
              <Copy className="size-3.5" />
              <span className="sr-only">Salin waktu</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="icon"
              className="size-8"
              onClick={toggleFullscreen}
              title={isFullscreen ? 'Keluar layar penuh' : 'Layar penuh'}
            >
              {isFullscreen ? (
                <Minimize2 className="size-3.5" />
              ) : (
                <Maximize2 className="size-3.5" />
              )}
              <span className="sr-only">Layar penuh</span>
            </Button>
          </div>
        </div>

        {/* Center Display: Giant time.is Typography */}
        <div className="my-10 flex flex-col items-center text-center sm:my-14">
          <div className="text-muted-foreground mb-3 inline-flex items-center gap-2 text-xs font-medium tracking-wide uppercase">
            <Globe className="size-3.5" />
            <span>
              {activeZone.city} ({activeZone.shortLabel} &bull;{' '}
              {activeZone.utcLabel})
            </span>
          </div>

          <div className="flex items-baseline justify-center font-mono tracking-[-0.04em] tabular-nums select-all">
            <span
              className={cn(
                'leading-none font-semibold',
                isFullscreen
                  ? 'text-6xl sm:text-8xl md:text-[7.5rem]'
                  : 'text-5xl sm:text-7xl md:text-[5.5rem]'
              )}
            >
              {clockFormatted.main}
            </span>

            {showTenths && calibratedNow > 0 && (
              <span
                className={cn(
                  'text-muted-foreground ml-1 font-medium leading-none',
                  isFullscreen
                    ? 'text-3xl sm:text-5xl'
                    : 'text-2xl sm:text-4xl'
                )}
              >
                .{tenthsDigit}
              </span>
            )}

            {clockFormatted.period && (
              <span className="text-muted-foreground ml-2.5 text-lg font-medium sm:text-2xl">
                {clockFormatted.period}
              </span>
            )}
          </div>

          <p
            className={cn(
              'mt-4 font-medium tracking-[-0.015em]',
              isFullscreen ? 'text-xl sm:text-2xl' : 'text-base sm:text-lg'
            )}
          >
            {fullDateStr}
          </p>
        </div>

        {/* Bottom Metadata Row */}
        <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-3 border-t pt-4 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <span>
              Minggu ke-
              <strong className="text-foreground font-medium tabular-nums">
                {weekOfYear || '-'}
              </strong>
            </span>
            <span>&bull;</span>
            <span>
              Hari ke-
              <strong className="text-foreground font-medium tabular-nums">
                {dayOfYear || '-'}
              </strong>{' '}
              tahun ini
            </span>
          </div>

          <span className="font-mono tabular-nums">
            Unix:{' '}
            {calibratedNow ? Math.floor(calibratedNow / 1000) : '----------'}
          </span>
        </div>
      </div>

      {/* ZONA WAKTU NUSANTARA & INTERNASIONAL */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {ZONE_OPTIONS.map((zone) => {
          const isSelected = zone.id === selectedZoneId
          const zTime = calibratedNow
            ? formatZoneClock(calibratedNow, zone.timeZone, use24Hour)
            : { main: '--:--:--', period: undefined }

          return (
            <Card
              key={zone.id}
              onClick={() => setSelectedZoneId(zone.id)}
              className={cn(
                'cursor-pointer py-4 transition-colors hover:bg-muted/40',
                isSelected && 'border-foreground/50 bg-muted/30'
              )}
            >
              <CardContent className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold">
                    {zone.shortLabel}
                  </span>
                  <span className="text-muted-foreground text-xs font-mono">
                    {zone.utcLabel}
                  </span>
                </div>
                <p className="font-mono text-2xl font-semibold tracking-[-0.03em] tabular-nums">
                  {zTime.main}
                  {zTime.period && (
                    <span className="text-muted-foreground ml-1.5 text-xs font-medium">
                      {zTime.period}
                    </span>
                  )}
                </p>
                <p className="text-muted-foreground truncate text-xs">
                  {zone.city}
                </p>
              </CardContent>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
