'use client'

import { useMemo, useState } from 'react'
import {
  SmilePlus,
  MessageSquare,
  SendHorizontal,
  Trash2,
  Loader2,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  toggleReactionAction,
  addCommentAction,
  deleteCommentAction,
} from '@/app/actions/engagement'
import type {
  EngagementTargetType,
  ItemComment,
  ReactionSummary,
} from '@/lib/types'
import { cn, formatDateId, getInitials, ROLE_LABELS } from '@/lib/utils'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'

const REACTION_OPTIONS = [
  { emoji: '👍', label: 'Paham / Setuju' },
  { emoji: '❤️', label: 'Terima kasih' },
  { emoji: '🔥', label: 'Penting / Mantap' },
  { emoji: '🎉', label: 'Selesai / Asik' },
  { emoji: '🙏', label: 'Mohon bantuan' },
  { emoji: '👀', label: 'Sedang dicek' },
] as const

interface EngagementBarProps {
  targetType: EngagementTargetType
  targetId: string
  currentUserId: string
  isSuperAdmin?: boolean
  reactions?: ReactionSummary[]
  comments?: ItemComment[]
  className?: string
}

export function EngagementBar({
  targetType,
  targetId,
  currentUserId,
  isSuperAdmin = false,
  reactions = [],
  comments = [],
  className,
}: EngagementBarProps) {
  const [pickerOpen, setPickerOpen] = useState(false)
  const [commentsOpen, setCommentsOpen] = useState(false)
  const [optimisticReactions, setOptimisticReactions] = useState<
    Record<string, boolean>
  >({})
  const [commentText, setCommentText] = useState('')
  const [submittingComment, setSubmittingComment] = useState(false)
  const [deletingCommentId, setDeletingCommentId] = useState<string | null>(
    null
  )

  // Gabungkan data server dengan klik optimistik instan pengguna
  const displayReactions = useMemo(() => {
    const serverMap = new Map<string, ReactionSummary>()
    for (const r of reactions) {
      serverMap.set(r.emoji, r)
    }

    const allEmojis = new Set<string>([
      ...reactions.map((r) => r.emoji),
      ...Object.keys(optimisticReactions),
    ])

    const list: ReactionSummary[] = []
    for (const emoji of allEmojis) {
      const base = serverMap.get(emoji)
      const hasOverride = Object.prototype.hasOwnProperty.call(
        optimisticReactions,
        emoji
      )
      const serverMine = base?.reacted_by_me ?? false
      const isMine = hasOverride ? optimisticReactions[emoji] : serverMine
      const baseCount = base?.count ?? 0
      const count =
        isMine === serverMine
          ? baseCount
          : isMine
            ? baseCount + 1
            : Math.max(0, baseCount - 1)

      if (count > 0) {
        list.push({
          emoji,
          count,
          reacted_by_me: isMine,
          reactor_names: base?.reactor_names ?? [],
        })
      }
    }

    return list
  }, [reactions, optimisticReactions])

  async function handleToggleEmoji(emoji: string) {
    setPickerOpen(false)
    const currentItem = displayReactions.find((r) => r.emoji === emoji)
    const nextMine = !(currentItem?.reacted_by_me ?? false)

    setOptimisticReactions((prev) => ({ ...prev, [emoji]: nextMine }))

    try {
      const res = await toggleReactionAction({
        targetType,
        targetId,
        emoji,
      })
      if (res.error) {
        toast.error(res.error)
      }
    } finally {
      setOptimisticReactions((prev) => {
        const copy = { ...prev }
        delete copy[emoji]
        return copy
      })
    }
  }

  async function handleSubmitComment(e: React.FormEvent) {
    e.preventDefault()
    const trimmed = commentText.trim()
    if (!trimmed) return

    setSubmittingComment(true)
    try {
      const res = await addCommentAction({
        targetType,
        targetId,
        content: trimmed,
      })
      if (res.error) {
        toast.error(res.error)
      } else {
        setCommentText('')
      }
    } finally {
      setSubmittingComment(false)
    }
  }

  async function handleDeleteComment(commentId: string) {
    setDeletingCommentId(commentId)
    try {
      const res = await deleteCommentAction({
        commentId,
        targetType,
      })
      if (res.error) {
        toast.error(res.error)
      }
    } finally {
      setDeletingCommentId(null)
    }
  }

  return (
    <div className={cn('space-y-3', className)}>
      {/* Baris Pil Reaction & Tombol Diskusi */}
      <div className="flex flex-wrap items-center gap-1.5">
        {displayReactions.map((r) => {
          const tooltipNames =
            r.reactor_names.length > 0
              ? r.reactor_names.slice(0, 6).join(', ') +
                (r.reactor_names.length > 6
                  ? `, dan ${r.reactor_names.length - 6} lainnya`
                  : '')
              : 'Klik untuk bereaksi'

          return (
            <button
              key={r.emoji}
              type="button"
              onClick={() => handleToggleEmoji(r.emoji)}
              title={tooltipNames}
              className={cn(
                'inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 text-xs transition-colors',
                r.reacted_by_me
                  ? 'border-foreground/35 bg-secondary text-secondary-foreground font-medium'
                  : 'bg-muted/35 text-muted-foreground hover:bg-muted hover:text-foreground border-transparent font-normal'
              )}
            >
              <span>{r.emoji}</span>
              <span className="tabular-nums">{r.count}</span>
            </button>
          )
        })}

        {/* Pemilih Emoji Baru */}
        <DropdownMenu open={pickerOpen} onOpenChange={setPickerOpen}>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              title="Tambah reaksi"
              className="text-muted-foreground hover:text-foreground hover:bg-muted inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-dashed px-2 text-xs transition-colors"
            >
              <SmilePlus className="size-3.5" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-auto p-1.5">
            <div className="flex items-center gap-1">
              {REACTION_OPTIONS.map((opt) => {
                const active = displayReactions.some(
                  (r) => r.emoji === opt.emoji && r.reacted_by_me
                )
                return (
                  <button
                    key={opt.emoji}
                    type="button"
                    onClick={() => handleToggleEmoji(opt.emoji)}
                    title={opt.label}
                    className={cn(
                      'hover:bg-muted flex size-8 cursor-pointer items-center justify-center rounded-md text-base transition-transform hover:scale-110',
                      active && 'bg-secondary ring-border ring-1'
                    )}
                  >
                    {opt.emoji}
                  </button>
                )
              })}
            </div>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Tombol Buka / Tutup Diskusi Komentar */}
        <button
          type="button"
          onClick={() => setCommentsOpen((v) => !v)}
          className={cn(
            'inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 text-xs transition-colors',
            commentsOpen
              ? 'border-foreground/30 bg-secondary text-secondary-foreground font-medium'
              : 'text-muted-foreground hover:text-foreground hover:bg-muted border-transparent'
          )}
        >
          <MessageSquare className="size-3.5" />
          <span>
            {comments.length > 0 ? `${comments.length} Komentar` : 'Komentar'}
          </span>
        </button>
      </div>

      {/* Panel Diskusi Komentar */}
      {commentsOpen && (
        <div className="bg-muted/25 space-y-3 rounded-lg border p-3.5">
          {comments.length === 0 ? (
            <p className="text-muted-foreground py-1 text-xs">
              Belum ada komentar. Mulai diskusi atau ajukan pertanyaan di bawah.
            </p>
          ) : (
            <div className="space-y-3">
              {comments.map((c) => {
                const authorName =
                  c.author?.full_name || c.author?.email || 'Anggota'
                const authorRole = c.author?.role
                const canDelete = c.user_id === currentUserId || isSuperAdmin

                return (
                  <div
                    key={c.id}
                    className="group flex items-start justify-between gap-2.5"
                  >
                    <div className="flex min-w-0 items-start gap-2.5">
                      <Avatar className="mt-0.5 size-6 shrink-0 border">
                        <AvatarFallback className="text-[10px]">
                          {getInitials(authorName)}
                        </AvatarFallback>
                      </Avatar>

                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-medium">
                            {authorName}
                          </span>
                          {authorRole && authorRole !== 'member' && (
                            <Badge
                              variant="outline"
                              className="px-1.5 py-0 text-[10px] font-normal"
                            >
                              {ROLE_LABELS[authorRole]}
                            </Badge>
                          )}
                          <span className="text-muted-foreground text-[11px]">
                            &bull; {formatDateId(c.created_at, true)}
                          </span>
                        </div>
                        <p className="text-foreground text-sm leading-[1.55] break-words whitespace-pre-line">
                          {c.content}
                        </p>
                      </div>
                    </div>

                    {canDelete && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={deletingCommentId === c.id}
                        onClick={() => handleDeleteComment(c.id)}
                        className="text-muted-foreground hover:text-destructive size-6 shrink-0 opacity-70 hover:opacity-100"
                        title="Hapus komentar"
                      >
                        {deletingCommentId === c.id ? (
                          <Loader2 className="size-3 animate-spin" />
                        ) : (
                          <Trash2 className="size-3" />
                        )}
                        <span className="sr-only">Hapus komentar</span>
                      </Button>
                    )}
                  </div>
                )
              })}
            </div>
          )}

          {/* Form Kirim Komentar Baru */}
          <form onSubmit={handleSubmitComment} className="flex items-center gap-2 pt-1">
            <Input
              type="text"
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder="Tulis komentar atau pertanyaan..."
              maxLength={1000}
              className="bg-background h-8 text-xs"
            />
            <Button
              type="submit"
              size="sm"
              variant="secondary"
              disabled={submittingComment || !commentText.trim()}
              className="h-8 shrink-0 px-3 text-xs"
            >
              {submittingComment ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <SendHorizontal className="size-3.5" />
              )}
              <span>Kirim</span>
            </Button>
          </form>
        </div>
      )}
    </div>
  )
}
