'use server'

import { revalidatePath } from 'next/cache'
import { requireProfile } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import type { EngagementTargetType } from '@/lib/types'

const VALID_EMOJIS = new Set(['👍', '❤️', '🔥', '🎉', '🙏', '👀'])
const VALID_TYPES = new Set<EngagementTargetType>(['curriculum', 'task'])

function formatEngagementDbError(message: string): string {
  if (
    (message.includes('item_reactions') || message.includes('item_comments')) &&
    (message.includes('does not exist') || message.includes('schema cache'))
  ) {
    return 'Tabel diskusi belum diaktifkan. Jalankan script supabase/migrations/20261205_reactions_and_comments.sql di Supabase SQL Editor.'
  }
  return message
}

function revalidateTarget(targetType: EngagementTargetType) {
  if (targetType === 'curriculum') {
    revalidatePath('/kurikulum')
  } else {
    revalidatePath('/tugas')
  }
}

export async function toggleReactionAction(input: {
  targetType: EngagementTargetType
  targetId: string
  emoji: string
}): Promise<{ error?: string }> {
  const profile = await requireProfile()

  if (!VALID_TYPES.has(input.targetType) || !VALID_EMOJIS.has(input.emoji)) {
    return { error: 'Reaksi tidak valid.' }
  }

  const supabase = await createClient()

  const { data: existing, error: selectErr } = await supabase
    .from('item_reactions')
    .select('id')
    .eq('target_type', input.targetType)
    .eq('target_id', input.targetId)
    .eq('user_id', profile.id)
    .eq('emoji', input.emoji)
    .maybeSingle()

  if (selectErr) {
    return { error: formatEngagementDbError(selectErr.message) }
  }

  if (existing) {
    const { error: delErr } = await supabase
      .from('item_reactions')
      .delete()
      .eq('id', existing.id)
    if (delErr) {
      return { error: formatEngagementDbError(delErr.message) }
    }
  } else {
    const { error: insErr } = await supabase.from('item_reactions').insert({
      target_type: input.targetType,
      target_id: input.targetId,
      user_id: profile.id,
      emoji: input.emoji,
    })
    if (insErr) {
      return { error: formatEngagementDbError(insErr.message) }
    }
  }

  revalidateTarget(input.targetType)
  return {}
}

export async function addCommentAction(input: {
  targetType: EngagementTargetType
  targetId: string
  content: string
}): Promise<{ error?: string }> {
  const profile = await requireProfile()

  if (!VALID_TYPES.has(input.targetType)) {
    return { error: 'Target komentar tidak valid.' }
  }

  const trimmed = (input.content ?? '').trim()
  if (!trimmed) {
    return { error: 'Komentar tidak boleh kosong.' }
  }
  if (trimmed.length > 1000) {
    return { error: 'Komentar maksimal 1.000 karakter.' }
  }

  const supabase = await createClient()
  const { error } = await supabase.from('item_comments').insert({
    target_type: input.targetType,
    target_id: input.targetId,
    user_id: profile.id,
    content: trimmed,
  })

  if (error) {
    return { error: formatEngagementDbError(error.message) }
  }

  revalidateTarget(input.targetType)
  return {}
}

export async function deleteCommentAction(input: {
  commentId: string
  targetType: EngagementTargetType
}): Promise<{ error?: string }> {
  const profile = await requireProfile()
  const supabase = await createClient()

  const { data: existing, error: fetchErr } = await supabase
    .from('item_comments')
    .select('id, user_id')
    .eq('id', input.commentId)
    .maybeSingle()

  if (fetchErr) {
    return { error: formatEngagementDbError(fetchErr.message) }
  }
  if (!existing) {
    return { error: 'Komentar sudah dihapus.' }
  }

  if (existing.user_id !== profile.id && profile.role !== 'admin') {
    return { error: 'Anda hanya dapat menghapus komentar milik sendiri.' }
  }

  const { error } = await supabase
    .from('item_comments')
    .delete()
    .eq('id', input.commentId)

  if (error) {
    return { error: formatEngagementDbError(error.message) }
  }

  revalidateTarget(input.targetType)
  return {}
}
