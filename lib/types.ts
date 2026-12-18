export type UserRole =
  | 'admin'
  | 'bendahara'
  | 'sekretaris'
  | 'kurikulum'
  | 'member'

export interface Profile {
  id: string
  email: string
  full_name: string | null
  nim: string | null
  role: UserRole
  created_at: string
}

export interface ClassSettings {
  id: number
  class_name: string
  class_subtitle: string | null
  bank_name: string | null
  account_number: string | null
  account_holder: string | null
  qris_url: string | null
  enabled_payment_methods?: PaymentMethod[] | null
  default_kas_amount: number
  active_cawu?: number | null
  updated_at: string
}

export type PeriodType = 'weekly' | 'monthly' | 'event'

export interface BillingPeriod {
  id: string
  name: string
  period_type: PeriodType
  amount: number
  due_date: string | null
  description: string | null
  is_active: boolean
  created_by: string | null
  created_at: string
}

export type IncomeCategory = 'kas_rutin' | 'lainnya'
export type PaymentMethod = 'qris' | 'transfer' | 'tunai'
export type SubmissionStatus = 'pending' | 'approved' | 'rejected'

export interface IncomeSubmission {
  id: string
  user_id: string
  billing_period_id: string | null
  category: IncomeCategory
  payment_method: PaymentMethod
  amount: number
  notes: string | null
  proof_url: string
  status: SubmissionStatus
  rejection_reason: string | null
  verified_at: string | null
  verified_by: string | null
  created_at: string
  profiles?: Pick<Profile, 'id' | 'full_name' | 'nim' | 'email'> | null
  billing_periods?: Pick<BillingPeriod, 'id' | 'name' | 'amount' | 'period_type'> | null
}

export type ExpenseStatus =
  | 'pending'
  | 'approved'
  | 'receipt_uploaded'
  | 'completed'
  | 'rejected'

export interface ExpenseRequest {
  id: string
  requested_by: string
  title: string
  amount: number
  realized_amount: number | null
  description: string
  category: string | null
  target_account: string | null
  status: ExpenseStatus
  rejection_reason: string | null
  receipt_url: string | null
  receipt_uploaded_at: string | null
  completion_notes: string | null
  approved_at: string | null
  approved_by: string | null
  completed_at: string | null
  completed_by: string | null
  created_at: string
  requester?: Pick<Profile, 'id' | 'full_name' | 'nim' | 'email'> | null
  approver?: Pick<Profile, 'id' | 'full_name'> | null
}

export interface Transaction {
  id: string
  amount: number
  type: 'income' | 'expense'
  category: string | null
  description: string
  proof_url: string | null
  actor_name: string | null
  reference_id: string | null
  created_by: string | null
  created_at: string
}

export interface CurriculumNote {
  id: string
  cawu?: number | null
  subject_name: string
  session_number: number | null
  session_date: string | null
  title: string
  summary: string | null
  doc_url: string
  video_url?: string | null
  created_by: string | null
  created_at: string
  updated_at: string
  author?: Pick<Profile, 'id' | 'full_name' | 'email'> | null
  reactions?: ReactionSummary[]
  comments?: ItemComment[]
}

export type TaskScope = 'class' | 'personal'
export type TaskCategory = 'tugas' | 'kuis' | 'ujian' | 'agenda' | 'lainnya'
export type TaskPriority = 'normal' | 'high' | 'urgent'

export interface ClassTask {
  id: string
  cawu?: number | null
  scope: TaskScope
  category: TaskCategory
  priority: TaskPriority
  subject_name: string | null
  title: string
  description: string | null
  link_url: string | null
  due_at: string | null
  created_by: string
  created_at: string
  updated_at: string
  author?: Pick<Profile, 'id' | 'full_name' | 'email'> | null
  is_completed_by_me?: boolean
  completed_count?: number
  reactions?: ReactionSummary[]
  comments?: ItemComment[]
}

export type EngagementTargetType = 'curriculum' | 'task'

export interface ReactionSummary {
  emoji: string
  count: number
  reacted_by_me: boolean
  reactor_names: string[]
}

export interface ItemComment {
  id: string
  target_type: EngagementTargetType
  target_id: string
  user_id: string
  content: string
  created_at: string
  author?: Pick<Profile, 'id' | 'full_name' | 'email' | 'role'> | null
}

export type AcademicEventType =
  | 'milestone'
  | 'ujian'
  | 'libur'
  | 'pengganti'
  | 'self_learning'
  | 'kegiatan'

export interface AcademicEvent {
  id: string
  cawu: number
  title: string
  event_type: AcademicEventType
  start_date: string // YYYY-MM-DD
  end_date: string // YYYY-MM-DD
  shift: string | null
  course_name: string | null
  lecturer_name: string | null
  notes: string | null
  created_by: string | null
  created_at: string
}
