import { Suspense } from 'react'
import { requireProfile } from '@/lib/auth'
import { loadCalendarEvents, toWibDateKey } from '@/lib/calendar-events'
import { createClient } from '@/lib/supabase/server'
import { getServerNowMs } from '@/lib/task-utils'
import { isBillableRole, isStaffRole } from '@/lib/utils'
import type { BillingPeriod, IncomeSubmission, Profile } from '@/lib/types'
import { Skeleton } from '@/components/ui/skeleton'
import { PaymentMatrix } from '@/components/payment-matrix'

async function IuranContent() {
  const profile = await requireProfile()
  const supabase = await createClient()
  const nowMs = getServerNowMs()

  const [
    { data: periods },
    { data: members },
    { data: submissions },
    calendarEvents,
  ] = await Promise.all([
    supabase
      .from('billing_periods')
      .select('*')
      .order('is_active', { ascending: false })
      .order('created_at', { ascending: false }),
    supabase
      .from('profiles')
      .select('*')
      .neq('role', 'admin')
      .order('nim', { ascending: true, nullsFirst: false })
      .order('full_name', { ascending: true }),
    supabase
      .from('income_submissions')
      .select('id, user_id, billing_period_id, status, amount, created_at')
      .not('billing_period_id', 'is', null)
      .in('status', ['approved', 'pending']),
    loadCalendarEvents(supabase, profile.id, nowMs),
  ])

  const billableMembers = ((members as Profile[] | null) ?? []).filter((m) =>
    isBillableRole(m.role)
  )
  const billableIds = new Set(billableMembers.map((m) => m.id))
  const billableSubmissions = (
    (submissions as Pick<
      IncomeSubmission,
      'id' | 'user_id' | 'billing_period_id' | 'status' | 'amount' | 'created_at'
    >[] | null) ?? []
  ).filter((s) => billableIds.has(s.user_id))

  const todayKey =
    toWibDateKey(new Date(nowMs).toISOString()) ?? '2026-12-06'

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-[1.4375rem] leading-[1.25] font-semibold tracking-[-0.025em]">
          Ceklis Kas Rutin
        </h2>
        <p className="text-muted-foreground mt-1.5 text-sm leading-[1.618]">
          Status pembayaran iuran setiap anggota dan pengurus kelas per periode
          tagihan.
        </p>
      </div>

      <PaymentMatrix
        periods={(periods as BillingPeriod[] | null) ?? []}
        members={billableMembers}
        submissions={billableSubmissions}
        calendarEvents={calendarEvents}
        todayKey={todayKey}
        currentUserId={profile.id}
        isAdmin={isStaffRole(profile.role)}
        isBillable={isBillableRole(profile.role)}
      />
    </div>
  )
}

export default function IuranPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-8">
          <Skeleton className="h-14 w-64" />
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-80 w-full" />
        </div>
      }
    >
      <IuranContent />
    </Suspense>
  )
}
