'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Clock } from 'lucide-react'

function formatWibShort(ms: number): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(new Date(ms))
}

export function HeaderClock() {
  const [timeText, setTimeText] = useState<string | null>(null)

  useEffect(() => {
    let timerId: ReturnType<typeof setTimeout>

    function tick() {
      const now = Date.now()
      setTimeText(formatWibShort(now))
      timerId = setTimeout(tick, Math.max(50, 1000 - (now % 1000) + 5))
    }

    timerId = setTimeout(tick, 0)
    return () => clearTimeout(timerId)
  }, [])

  return (
    <Link
      href="/waktu"
      title="Buka halaman Waktu Sekarang"
      className="text-muted-foreground hover:text-foreground hover:bg-muted/60 hidden h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-mono tabular-nums transition-colors sm:inline-flex"
    >
      <Clock className="size-3.5" />
      <span>{timeText ? `${timeText} WIB` : '--:--:-- WIB'}</span>
    </Link>
  )
}
