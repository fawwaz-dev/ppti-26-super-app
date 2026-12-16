'use server'

import { revalidatePath } from 'next/cache'
import { requireProfile } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { canManageClassTasks, normalizeCawu } from '@/lib/utils'
import type { TaskCategory, TaskPriority, TaskScope } from '@/lib/types'

export interface TaskFormInput {
  cawu: number | null
  scope: TaskScope
  category: TaskCategory
  priority: TaskPriority
  subjectName: string
  title: string
  description: string
  linkUrl: string
  dueAtIso: string | null
}

const VALID_SCOPES: TaskScope[] = ['class', 'personal']
const VALID_CATEGORIES: TaskCategory[] = [
  'tugas',
  'kuis',
  'ujian',
  'agenda',
  'lainnya',
]
const VALID_PRIORITIES: TaskPriority[] = ['normal', 'high', 'urgent']

function validateTaskInput(input: TaskFormInput): {
  error?: string
  cleaned?: {
    cawu: number | null
    scope: TaskScope
    category: TaskCategory
    priority: TaskPriority
    subject_name: string | null
    title: string
    description: string | null
    link_url: string | null
    due_at: string | null
  }
} {
  const title = (input.title ?? '').trim()
  if (!title) {
    return { error: 'Judul tugas atau pengingat wajib diisi.' }
  }

  const scope: TaskScope = VALID_SCOPES.includes(input.scope)
    ? input.scope
    : 'class'
  const cawu =
    scope === 'personal' && input.cawu === null
      ? null
      : normalizeCawu(input.cawu, 1)
  const category: TaskCategory = VALID_CATEGORIES.includes(input.category)
    ? input.category
    : 'tugas'
  const priority: TaskPriority = VALID_PRIORITIES.includes(input.priority)
    ? input.priority
    : 'normal'

  const subjectName = (input.subjectName ?? '').trim() || null
  const description = (input.description ?? '').trim() || null
  const rawLink = (input.linkUrl ?? '').trim()

  if (rawLink) {
    try {
      const parsed = new URL(rawLink)
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return { error: 'Tautan harus diawali https:// atau http://' }
      }
    } catch {
      return { error: 'Format tautan tidak valid.' }
    }
  }

  let dueAt: string | null = null
  if (input.dueAtIso) {
    const parsedDate = new Date(input.dueAtIso)
    if (!Number.isNaN(parsedDate.getTime())) {
      dueAt = parsedDate.toISOString()
    }
  }

  return {
    cleaned: {
      cawu,
      scope,
      category,
      priority,
      subject_name: subjectName,
      title,
      description,
      link_url: rawLink || null,
      due_at: dueAt,
    },
  }
}

function formatTaskDbError(message: string): string {
  if (message.includes('cawu')) {
    return 'Kolom cawu belum diaktifkan. Jalankan script supabase/migrations/20261206_cawu_academic_term.sql di Supabase SQL Editor terlebih dahulu.'
  }
  if (
    (message.includes('class_tasks') || message.includes('task_completions')) &&
    (message.includes('does not exist') || message.includes('schema cache'))
  ) {
    return 'Tabel tugas belum diaktifkan. Jalankan script supabase/migrations/20261205_five_roles_rbac.sql di Supabase SQL Editor terlebih dahulu.'
  }
  return message
}

export async function createTaskAction(
  input: TaskFormInput
): Promise<{ error?: string; success?: string }> {
  const profile = await requireProfile()
  const validated = validateTaskInput(input)
  if (validated.error || !validated.cleaned) {
    return { error: validated.error }
  }

  if (
    validated.cleaned.scope === 'class' &&
    !canManageClassTasks(profile.role)
  ) {
    return {
      error:
        'Hanya Sekretaris atau Admin yang dapat membuat Tugas & Reminder Kelas. Gunakan cakupan To-Do Pribadi untuk pengingat milik sendiri.',
    }
  }

  const supabase = await createClient()
  const { error } = await supabase.from('class_tasks').insert({
    ...validated.cleaned,
    created_by: profile.id,
  })

  if (error) {
    return { error: `Gagal menyimpan pengingat: ${formatTaskDbError(error.message)}` }
  }

  revalidatePath('/', 'layout')
  return {
    success:
      validated.cleaned.scope === 'class'
        ? 'Pengingat kelas PPTI 26 berhasil ditambahkan!'
        : 'To-Do pribadi berhasil ditambahkan!',
  }
}

export async function updateTaskAction(
  taskId: string,
  input: TaskFormInput
): Promise<{ error?: string; success?: string }> {
  const profile = await requireProfile()
  const validated = validateTaskInput(input)
  if (validated.error || !validated.cleaned) {
    return { error: validated.error }
  }

  const supabase = await createClient()
  const { data: existing } = await supabase
    .from('class_tasks')
    .select('id, scope, created_by')
    .eq('id', taskId)
    .maybeSingle()

  if (!existing) {
    return { error: 'Data pengingat tidak ditemukan.' }
  }

  if (existing.scope === 'class' || validated.cleaned.scope === 'class') {
    if (!canManageClassTasks(profile.role)) {
      return {
        error:
          'Hanya Sekretaris atau Admin yang dapat mengubah Tugas & Reminder Kelas.',
      }
    }
  } else if (existing.created_by !== profile.id) {
    return { error: 'Anda hanya dapat mengubah To-Do pribadi milik sendiri.' }
  }

  const { error } = await supabase
    .from('class_tasks')
    .update({
      ...validated.cleaned,
      updated_at: new Date().toISOString(),
    })
    .eq('id', taskId)

  if (error) {
    return { error: `Gagal memperbarui pengingat: ${formatTaskDbError(error.message)}` }
  }

  revalidatePath('/', 'layout')
  return { success: 'Pengingat berhasil diperbarui.' }
}

export async function deleteTaskAction(
  taskId: string
): Promise<{ error?: string; success?: string }> {
  const profile = await requireProfile()
  const supabase = await createClient()

  const { data: existing } = await supabase
    .from('class_tasks')
    .select('id, scope, created_by')
    .eq('id', taskId)
    .maybeSingle()

  if (!existing) {
    return { error: 'Data pengingat tidak ditemukan.' }
  }

  if (existing.scope === 'class') {
    if (!canManageClassTasks(profile.role)) {
      return {
        error:
          'Hanya Sekretaris atau Admin yang dapat menghapus Tugas & Reminder Kelas.',
      }
    }
  } else if (existing.created_by !== profile.id) {
    return { error: 'Anda hanya dapat menghapus To-Do pribadi milik sendiri.' }
  }

  const { error } = await supabase.from('class_tasks').delete().eq('id', taskId)

  if (error) {
    return { error: `Gagal menghapus pengingat: ${formatTaskDbError(error.message)}` }
  }

  revalidatePath('/', 'layout')
  return { success: 'Pengingat berhasil dihapus.' }
}

export async function toggleTaskCompletionAction(
  taskId: string,
  completed: boolean
): Promise<{ error?: string }> {
  const profile = await requireProfile()
  const supabase = await createClient()

  if (completed) {
    const { error } = await supabase.from('task_completions').upsert(
      {
        task_id: taskId,
        user_id: profile.id,
      },
      { onConflict: 'task_id,user_id' }
    )
    if (error) {
      return { error: formatTaskDbError(error.message) }
    }
  } else {
    const { error } = await supabase
      .from('task_completions')
      .delete()
      .eq('task_id', taskId)
      .eq('user_id', profile.id)
    if (error) {
      return { error: formatTaskDbError(error.message) }
    }
  }

  revalidatePath('/', 'layout')
  return {}
}
