import type { SupabaseClient } from '@supabase/supabase-js'
import type {
  EngagementTargetType,
  ItemComment,
  Profile,
  ReactionSummary,
} from './types'

export const ALLOWED_REACTION_EMOJIS = [
  { emoji: '👍', label: 'Paham / Setuju' },
  { emoji: '❤️', label: 'Terima kasih' },
  { emoji: '🔥', label: 'Penting / Mantap' },
  { emoji: '🎉', label: 'Selesai / Asik' },
  { emoji: '🙏', label: 'Mohon bantuan' },
  { emoji: '👀', label: 'Sedang dicek' },
] as const

interface RawReactionRow {
  target_id: string
  user_id: string
  emoji: string
}

interface RawCommentRow {
  id: string
  target_type: EngagementTargetType
  target_id: string
  user_id: string
  content: string
  created_at: string
}

export async function loadEngagementForTargets(
  supabase: SupabaseClient,
  targetType: EngagementTargetType,
  targetIds: string[],
  currentUserId: string,
  profileMap: Map<string, Pick<Profile, 'id' | 'full_name' | 'email' | 'role'>>
): Promise<{
  reactionsByTarget: Map<string, ReactionSummary[]>
  commentsByTarget: Map<string, ItemComment[]>
}> {
  const reactionsByTarget = new Map<string, ReactionSummary[]>()
  const commentsByTarget = new Map<string, ItemComment[]>()

  if (targetIds.length === 0) {
    return { reactionsByTarget, commentsByTarget }
  }

  const [{ data: rawReactions }, { data: rawComments }] = await Promise.all([
    supabase
      .from('item_reactions')
      .select('target_id, user_id, emoji')
      .eq('target_type', targetType)
      .in('target_id', targetIds),
    supabase
      .from('item_comments')
      .select('id, target_type, target_id, user_id, content, created_at')
      .eq('target_type', targetType)
      .in('target_id', targetIds)
      .order('created_at', { ascending: true }),
  ])

  // Kelompokkan reactions per target_id -> emoji
  const groupedReactions = new Map<
    string,
    Map<string, { userIds: Set<string>; names: string[] }>
  >()

  for (const row of (rawReactions ?? []) as RawReactionRow[]) {
    if (!groupedReactions.has(row.target_id)) {
      groupedReactions.set(row.target_id, new Map())
    }
    const emojiMap = groupedReactions.get(row.target_id)!
    if (!emojiMap.has(row.emoji)) {
      emojiMap.set(row.emoji, { userIds: new Set(), names: [] })
    }
    const bucket = emojiMap.get(row.emoji)!
    if (!bucket.userIds.has(row.user_id)) {
      bucket.userIds.add(row.user_id)
      const prof = profileMap.get(row.user_id)
      bucket.names.push(prof?.full_name || prof?.email || 'Anggota')
    }
  }

  const emojiOrder: string[] = ALLOWED_REACTION_EMOJIS.map((e) => e.emoji)
  for (const [targetId, emojiMap] of groupedReactions.entries()) {
    const summaries: ReactionSummary[] = Array.from(emojiMap.entries())
      .map(([emoji, bucket]) => ({
        emoji,
        count: bucket.userIds.size,
        reacted_by_me: bucket.userIds.has(currentUserId),
        reactor_names: bucket.names,
      }))
      .sort((a, b) => {
        const idxA = emojiOrder.indexOf(a.emoji)
        const idxB = emojiOrder.indexOf(b.emoji)
        return (idxA === -1 ? 99 : idxA) - (idxB === -1 ? 99 : idxB)
      })

    reactionsByTarget.set(targetId, summaries)
  }

  // Kelompokkan comments per target_id
  for (const row of (rawComments ?? []) as RawCommentRow[]) {
    if (!commentsByTarget.has(row.target_id)) {
      commentsByTarget.set(row.target_id, [])
    }
    commentsByTarget.get(row.target_id)!.push({
      ...row,
      author: profileMap.get(row.user_id) ?? null,
    })
  }

  return { reactionsByTarget, commentsByTarget }
}
