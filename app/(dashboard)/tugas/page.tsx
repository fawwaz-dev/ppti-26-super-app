import { Suspense } from 'react'
import { requireProfile } from '@/lib/auth'
import { loadCalendarEvents, toWibDateKey } from '@/lib/calendar-events'
import { loadEngagementForTargets } from '@/lib/engagement-server'
import { PPTI26_OFFICIAL_SUBJECTS } from '@/lib/ppti26-schedule'
import { createClient } from '@/lib/supabase/server'
import { getServerNowMs } from '@/lib/task-utils'
import { canManageClassTasks, normalizeCawu } from '@/lib/utils'
import type { ClassTask, Profile } from '@/lib/types'
import { Skeleton } from '@/components/ui/skeleton'
import { TugasClient } from '@/components/tugas-client'

async function TugasContent() {
  const profile = await requireProfile()
  const supabase = await createClient()
  const nowMs = getServerNowMs()

  const [
    { data: settingsData },
    { data: rawTasks, error: tasksError },
    { data: completionsData },
    { data: profilesData },
    { data: curriculumSubjects },
    calendarEvents,
  ] = await Promise.all([
    supabase.from('class_settings').select('active_cawu').eq('id', 1).maybeSingle(),
    supabase
      .from('class_tasks')
      .select('*')
      .order('due_at', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: false }),
    supabase.from('task_completions').select('task_id, user_id'),
    supabase.from('profiles').select('id, full_name, email, role'),
    supabase.from('curriculum_notes').select('subject_name'),
    loadCalendarEvents(supabase, profile.id, nowMs),
  ])

  const activeCawu = normalizeCawu(
    (settingsData as { active_cawu?: number | null } | null)?.active_cawu,
    1
  )

  const dbTableMissing = Boolean(
    tasksError &&
      (tasksError.code === '42P01' ||
        tasksError.message.includes('does not exist') ||
        tasksError.message.includes('schema cache'))
  )

  const profileMap = new Map<
    string,
    Pick<Profile, 'id' | 'full_name' | 'email' | 'role'>
  >()
  for (const p of (profilesData ?? []) as Pick<
    Profile,
    'id' | 'full_name' | 'email' | 'role'
  >[]) {
    profileMap.set(p.id, p)
  }

  const myCompletedSet = new Set<string>()
  const completionCounts = new Map<string, number>()

  for (const row of (completionsData ?? []) as {
    task_id: string
    user_id: string
  }[]) {
    if (row.user_id === profile.id) {
      myCompletedSet.add(row.task_id)
    }
    completionCounts.set(
      row.task_id,
      (completionCounts.get(row.task_id) ?? 0) + 1
    )
  }

  const baseTasks = (rawTasks as ClassTask[] | null) ?? []
  const classTaskIds = baseTasks
    .filter((t) => t.scope === 'class')
    .map((t) => t.id)

  const { reactionsByTarget, commentsByTarget } =
    await loadEngagementForTargets(
      supabase,
      'task',
      classTaskIds,
      profile.id,
      profileMap
    )

  const enrichedTasks: ClassTask[] = baseTasks.map((t) => ({
    ...t,
    author: profileMap.get(t.created_by) ?? null,
    is_completed_by_me: myCompletedSet.has(t.id),
    completed_count: completionCounts.get(t.id) ?? 0,
    reactions: reactionsByTarget.get(t.id) ?? [],
    comments: commentsByTarget.get(t.id) ?? [],
  }))

  const subjectSet = new Set<string>(PPTI26_OFFICIAL_SUBJECTS)
  for (const row of (curriculumSubjects ?? []) as { subject_name: string }[]) {
    if (row.subject_name?.trim()) subjectSet.add(row.subject_name.trim())
  }

  const todayKey =
    toWibDateKey(new Date(nowMs).toISOString()) ?? '2026-12-05'

  return (
    <TugasClient
      tasks={enrichedTasks}
      activeCawu={activeCawu}
      knownSubjects={Array.from(subjectSet)}
      calendarEvents={calendarEvents}
      todayKey={todayKey}
      currentUserId={profile.id}
      isSuperAdmin={profile.role === 'admin'}
      canManageClass={canManageClassTasks(profile.role)}
      initialNowMs={nowMs}
      dbTableMissing={dbTableMissing}
    />
  )
}

export default function TugasPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-8">
          <Skeleton className="h-14 w-64" />
          <Skeleton className="h-24 w-full" />
          <div className="grid gap-3">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        </div>
      }
    >
      <TugasContent />
    </Suspense>
  )
}
