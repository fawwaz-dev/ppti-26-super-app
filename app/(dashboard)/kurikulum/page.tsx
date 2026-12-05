import { Suspense } from 'react'
import { requireProfile } from '@/lib/auth'
import { loadEngagementForTargets } from '@/lib/engagement-server'
import { createClient } from '@/lib/supabase/server'
import { canManageCurriculum } from '@/lib/utils'
import type { CurriculumNote, Profile } from '@/lib/types'
import { Skeleton } from '@/components/ui/skeleton'
import { KurikulumClient } from '@/components/kurikulum-client'

async function KurikulumContent() {
  const profile = await requireProfile()
  const supabase = await createClient()

  const [{ data: rawNotes, error: notesError }, { data: profilesData }] =
    await Promise.all([
      supabase
        .from('curriculum_notes')
        .select('*')
        .order('session_date', { ascending: false, nullsFirst: false })
        .order('session_number', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false }),
      supabase.from('profiles').select('id, full_name, email, role'),
    ])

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

  return (
    <KurikulumClient
      notes={enrichedNotes}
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
