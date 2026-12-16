import { Suspense } from 'react'
import { requireProfile } from '@/lib/auth'
import { loadCalendarEvents, toWibDateKey } from '@/lib/calendar-events'
import { createClient } from '@/lib/supabase/server'
import { getServerNowMs } from '@/lib/task-utils'
import { canManageAcademicCalendar, normalizeCawu } from '@/lib/utils'
import type { AcademicEvent } from '@/lib/types'
import { Skeleton } from '@/components/ui/skeleton'
import { KalenderPendidikanClient } from '@/components/kalender-pendidikan-client'

async function KalenderPendidikanContent() {
  const profile = await requireProfile()
  const supabase = await createClient()
  const nowMs = getServerNowMs()

  const [{ data: settingsData }, { data: rawEvents }, crossEvents] =
    await Promise.all([
      supabase
        .from('class_settings')
        .select('active_cawu')
        .eq('id', 1)
        .maybeSingle(),
      supabase
        .from('academic_events')
        .select('*')
        .order('start_date', { ascending: true }),
      loadCalendarEvents(supabase, profile.id, nowMs),
    ])

  const activeCawu = normalizeCawu(
    (settingsData as { active_cawu?: number | null } | null)?.active_cawu,
    2
  )

  const todayKey =
    toWibDateKey(new Date(nowMs).toISOString()) ?? '2026-12-16'

  return (
    <KalenderPendidikanClient
      todayKey={todayKey}
      activeCawu={activeCawu}
      canManage={canManageAcademicCalendar(profile.role)}
      academicEvents={(rawEvents as AcademicEvent[] | null) ?? []}
      crossModuleEvents={crossEvents}
    />
  )
}

export default function KalenderPendidikanPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-8">
          <Skeleton className="h-14 w-72" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-[460px] w-full" />
        </div>
      }
    >
      <KalenderPendidikanContent />
    </Suspense>
  )
}
