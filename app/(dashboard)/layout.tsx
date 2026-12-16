import { Suspense } from 'react'
import { requireProfile } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { isStaffRole, normalizeCawu } from '@/lib/utils'
import { AppShellFrame, SidebarContentList } from '@/components/sidebar-nav'
import { Skeleton } from '@/components/ui/skeleton'

async function SidebarServerSlot() {
  const profile = await requireProfile()
  const supabase = await createClient()

  const [
    { data: settingsData },
    { data: tasksData },
    { data: myDoneData },
    staffCounts,
  ] = await Promise.all([
    supabase.from('class_settings').select('active_cawu').eq('id', 1).maybeSingle(),
    supabase.from('class_tasks').select('id, cawu, scope'),
    supabase
      .from('task_completions')
      .select('task_id')
      .eq('user_id', profile.id),
    isStaffRole(profile.role)
      ? Promise.all([
          supabase
            .from('income_submissions')
            .select('*', { count: 'exact', head: true })
            .eq('status', 'pending'),
          supabase
            .from('expense_requests')
            .select('*', { count: 'exact', head: true })
            .in('status', ['pending', 'receipt_uploaded']),
        ])
      : Promise.resolve([{ count: 0 }, { count: 0 }]),
  ])

  const activeCawu = normalizeCawu(
    (settingsData as { active_cawu?: number | null } | null)?.active_cawu,
    1
  )

  const doneSet = new Set(
    ((myDoneData ?? []) as { task_id: string }[]).map((d) => d.task_id)
  )
  const pendingTaskCount = (
    (tasksData ?? []) as { id: string; cawu?: number | null; scope?: string }[]
  ).filter(
    (t) =>
      !doneSet.has(t.id) &&
      (t.scope === 'personal' || normalizeCawu(t.cawu, 1) === activeCawu)
  ).length

  const pendingAdminCount =
    (staffCounts[0].count ?? 0) + (staffCounts[1].count ?? 0)

  return (
    <SidebarContentList
      profile={profile}
      classNameTitle="PPTI 26"
      activeCawu={activeCawu}
      pendingAdminCount={pendingAdminCount}
      pendingTaskCount={pendingTaskCount}
    />
  )
}

function SidebarSkeleton() {
  return (
    <div className="flex h-full flex-col gap-3 p-4">
      <Skeleton className="h-7 w-36" />
      <Skeleton className="h-8 w-full" />
      <div className="pt-3 space-y-1.5">
        {[1, 2, 3, 4].map((i) => (
          <Skeleton key={i} className="h-8 w-full" />
        ))}
      </div>
    </div>
  )
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <Suspense fallback={<div className="bg-sidebar min-h-svh" />}>
      <AppShellFrame
        sidebarSlot={
          <Suspense fallback={<SidebarSkeleton />}>
            <SidebarServerSlot />
          </Suspense>
        }
      >
        {children}
      </AppShellFrame>
    </Suspense>
  )
}
