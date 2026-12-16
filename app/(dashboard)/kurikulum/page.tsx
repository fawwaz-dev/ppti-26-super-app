import { Suspense } from 'react'
import { requireProfile } from '@/lib/auth'
import { loadCalendarEvents, toWibDateKey } from '@/lib/calendar-events'
import { loadEngagementForTargets } from '@/lib/engagement-server'
import { createClient } from '@/lib/supabase/server'
import { getServerNowMs } from '@/lib/task-utils'
import { canManageCurriculum, normalizeCawu } from '@/lib/utils'
import type { CurriculumNote, Profile } from '@/lib/types'
import { Skeleton } from '@/components/ui/skeleton'
import { KurikulumClient } from '@/components/kurikulum-client'

async function KurikulumContent() {
  const profile = await requireProfile()
  const supabase = await createClient()
  const nowMs = getServerNowMs()

  const [
    { data: settingsData },
    { data: rawNotes, error: notesError },
    { data: profilesData },
    calendarEvents,
  ] = await Promise.all([
    supabase.from('class_settings').select('active_cawu').eq('id', 1).maybeSingle(),
    supabase
      .from('curriculum_notes')
      .select('*')
      .order('session_date', { ascending: false, nullsFirst: false })
      .order('session_number', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false }),
    supabase.from('profiles').select('id, full_name, email, role'),
    loadCalendarEvents(supabase, profile.id, nowMs),
  ])

  const activeCawu = normalizeCawu(
    (settingsData as { active_cawu?: number | null } | null)?.active_cawu,
    1
  )

  const dbTableMissing = Boolean(
    notesError &&
      (notesError.code === '42P01' ||
        notesError.message.includes('does not exist') ||
        notesError.message.includes('schema cache'))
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

  const baseNotes = (rawNotes as CurriculumNote[] | null) ?? []
  const { reactionsByTarget, commentsByTarget } =
    await loadEngagementForTargets(
      supabase,
      'curriculum',
      baseNotes.map((n) => n.id),
      profile.id,
      profileMap
    )

  const enrichedNotes: CurriculumNote[] = baseNotes.map((note) => ({
    ...note,
    author: note.created_by ? (profileMap.get(note.created_by) ?? null) : null,
    reactions: reactionsByTarget.get(note.id) ?? [],
    comments: commentsByTarget.get(note.id) ?? [],
  }))

  const todayKey =
    toWibDateKey(new Date(nowMs).toISOString()) ?? '2026-12-06'

  return (
    <KurikulumClient
      notes={enrichedNotes}
      activeCawu={activeCawu}
      calendarEvents={calendarEvents}
      todayKey={todayKey}
      initialNowMs={nowMs}
      currentUserId={profile.id}
      isSuperAdmin={profile.role === 'admin'}
      canManage={canManageCurriculum(profile.role)}
      dbTableMissing={dbTableMissing}
    />
  )
}

export default function KurikulumPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-8">
          <Skeleton className="h-14 w-64" />
          <Skeleton className="h-10 w-80" />
          <div className="grid gap-4">
            <Skeleton className="h-36 w-full" />
            <Skeleton className="h-36 w-full" />
          </div>
        </div>
      }
    >
      <KurikulumContent />
    </Suspense>
  )
}
