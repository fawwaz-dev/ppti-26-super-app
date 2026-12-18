-- ============================================================================
-- KASFLOW KELAS - COMPLETE IDEMPOTENT SUPABASE SCHEMA
-- Jalankan seluruh script ini di Supabase SQL Editor (aman dijalankan ulang)
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. PROFILES (Data Anggota Kelas, Bendahara & Admin)
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid references auth.users on delete cascade primary key,
  email text unique not null,
  full_name text,
  nim text,
  role text check (role in ('admin', 'bendahara', 'sekretaris', 'kurikulum', 'member')) default 'member' not null,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

alter table public.profiles add column if not exists nim text;

do $$
begin
  alter table public.profiles drop constraint if exists profiles_role_check;
  alter table public.profiles
    add constraint profiles_role_check
    check (role in ('admin', 'bendahara', 'sekretaris', 'kurikulum', 'member'));
exception
  when others then null;
end $$;

-- Helper function khusus cek apakah user saat ini adalah Super Admin (role = 'admin')
-- Hanya Super Admin yang berhak mengubah Master Anggota (profiles)
create or replace function public.is_super_admin()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

-- Helper function untuk cek apakah user saat ini adalah Pengurus Keuangan ('admin' atau 'bendahara')
-- Menggunakan SECURITY DEFINER agar tidak terjadi infinite recursion pada RLS profiles
create or replace function public.is_admin()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role in ('admin', 'bendahara')
  );
$$;

-- Trigger otomatis membuat profile saat user Sign Up
-- User PERTAMA yang mendaftar di aplikasi otomatis menjadi 'admin' (Bendahara)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  has_admin boolean;
begin
  select exists (select 1 from public.profiles where role = 'admin') into has_admin;

  insert into public.profiles (id, email, full_name, nim, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    nullif(trim(coalesce(new.raw_user_meta_data->>'nim', '')), ''),
    case when has_admin then 'member' else 'admin' end
  )
  on conflict (id) do update
  set
    email = excluded.email,
    full_name = coalesce(excluded.full_name, public.profiles.full_name),
    nim = coalesce(excluded.nim, public.profiles.nim);

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- ----------------------------------------------------------------------------
-- 2. CLASS SETTINGS ( Pengaturan Info Kelas, Rekening & QRIS )
-- ----------------------------------------------------------------------------
create table if not exists public.class_settings (
  id int primary key default 1 check (id = 1),
  class_name text not null default 'Kas Kelas Kita',
  class_subtitle text default 'Transparansi Kas & Pencatatan Keuangan Kelas',
  bank_name text default 'BCA / Dana / SeaBank',
  account_number text default '',
  account_holder text default '',
  qris_url text,
  enabled_payment_methods text[] not null default array['transfer', 'qris'],
  default_kas_amount numeric default 10000 check (default_kas_amount >= 0),
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

alter table public.class_settings
  add column if not exists enabled_payment_methods text[] not null default array['transfer', 'qris'];

insert into public.class_settings (id, class_name)
values (1, 'KasFlow Kelas')
on conflict (id) do nothing;

-- ----------------------------------------------------------------------------
-- 3. BILLING PERIODS ( Tagihan Kas Rutin Mingguan / Bulanan / Event )
-- ----------------------------------------------------------------------------
create table if not exists public.billing_periods (
  id uuid default gen_random_uuid() primary key,
  name text not null,
  period_type text check (period_type in ('weekly', 'monthly', 'event')) default 'monthly' not null,
  amount numeric not null check (amount > 0),
  due_date date,
  description text,
  is_active boolean default true not null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- ----------------------------------------------------------------------------
-- 4. INCOME SUBMISSIONS ( Upload Bukti Pembayaran Kas & Pemasukan Lain )
-- ----------------------------------------------------------------------------
create table if not exists public.income_submissions (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references public.profiles(id) on delete cascade not null,
  billing_period_id uuid references public.billing_periods(id) on delete set null,
  category text check (category in ('kas_rutin', 'donasi', 'sisa_kegiatan', 'lainnya')) default 'kas_rutin' not null,
  payment_method text check (payment_method in ('qris', 'transfer', 'tunai')) default 'transfer' not null,
  amount numeric not null check (amount > 0),
  notes text,
  proof_url text not null,
  status text check (status in ('pending', 'approved', 'rejected')) default 'pending' not null,
  rejection_reason text,
  verified_at timestamp with time zone,
  verified_by uuid references public.profiles(id) on delete set null,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

alter table public.income_submissions add column if not exists billing_period_id uuid references public.billing_periods(id) on delete set null;
alter table public.income_submissions add column if not exists category text default 'kas_rutin';
alter table public.income_submissions add column if not exists payment_method text default 'transfer';
alter table public.income_submissions add column if not exists notes text;
alter table public.income_submissions add column if not exists rejection_reason text;

-- ----------------------------------------------------------------------------
-- 5. EXPENSE REQUESTS ( Pengajuan Dana -> Setuju -> Upload Nota -> Selesai )
-- ----------------------------------------------------------------------------
create table if not exists public.expense_requests (
  id uuid default gen_random_uuid() primary key,
  requested_by uuid references public.profiles(id) on delete cascade not null,
  title text not null default 'Pengajuan Dana',
  amount numeric not null check (amount > 0),
  realized_amount numeric check (realized_amount > 0),
  description text not null,
  category text default 'Operasional Kelas',
  target_account text,
  status text check (status in ('pending', 'approved', 'receipt_uploaded', 'completed', 'rejected')) default 'pending' not null,
  rejection_reason text,
  receipt_url text,
  receipt_uploaded_at timestamp with time zone,
  completion_notes text,
  approved_at timestamp with time zone,
  approved_by uuid references public.profiles(id) on delete set null,
  completed_at timestamp with time zone,
  completed_by uuid references public.profiles(id) on delete set null,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

alter table public.expense_requests add column if not exists title text not null default 'Pengajuan Dana';
alter table public.expense_requests add column if not exists realized_amount numeric check (realized_amount > 0);
alter table public.expense_requests add column if not exists target_account text;
alter table public.expense_requests add column if not exists rejection_reason text;
alter table public.expense_requests add column if not exists receipt_url text;
alter table public.expense_requests add column if not exists receipt_uploaded_at timestamp with time zone;
alter table public.expense_requests add column if not exists completion_notes text;
alter table public.expense_requests add column if not exists completed_at timestamp with time zone;
alter table public.expense_requests add column if not exists completed_by uuid references public.profiles(id) on delete set null;

-- Update check constraint pada expense_requests.status agar mendukung 'receipt_uploaded'
do $$
begin
  alter table public.expense_requests drop constraint if exists expense_requests_status_check;
  alter table public.expense_requests
    add constraint expense_requests_status_check
    check (status in ('pending', 'approved', 'receipt_uploaded', 'completed', 'rejected'));
exception
  when others then null;
end $$;

-- ----------------------------------------------------------------------------
-- 6. TRANSACTIONS ( Buku Besar Kas Transparan - Source of Truth )
-- ----------------------------------------------------------------------------
create table if not exists public.transactions (
  id uuid default gen_random_uuid() primary key,
  amount numeric not null check (amount > 0),
  type text check (type in ('income', 'expense')) not null,
  category text,
  description text not null,
  proof_url text,
  actor_name text,
  reference_id uuid,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

alter table public.transactions add column if not exists category text;
alter table public.transactions add column if not exists proof_url text;
alter table public.transactions add column if not exists actor_name text;
alter table public.transactions add column if not exists created_by uuid references public.profiles(id) on delete set null;

create unique index if not exists idx_transactions_reference_type
  on public.transactions (reference_id, type)
  where reference_id is not null;

-- ----------------------------------------------------------------------------
-- 7. AUTOMATIC LEDGER TRIGGERS (Jaminan Transparansi & Anti-Duplikasi)
-- ----------------------------------------------------------------------------
-- Otomatis catat ke transactions saat bukti bayar disetujui
create or replace function public.sync_income_to_transactions()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  member_name text;
  period_name text;
  tx_desc text;
begin
  if new.status = 'approved' and (old.status is distinct from 'approved') then
    select coalesce(full_name, email) into member_name from public.profiles where id = new.user_id;
    if new.billing_period_id is not null then
      select name into period_name from public.billing_periods where id = new.billing_period_id;
    end if;

    tx_desc := case
      when period_name is not null then 'Pembayaran ' || period_name || ' — ' || coalesce(member_name, 'Anggota')
      else coalesce(nullif(trim(new.notes), ''), 'Pemasukan Kas') || ' — ' || coalesce(member_name, 'Anggota')
    end;

    insert into public.transactions (amount, type, category, description, proof_url, actor_name, reference_id, created_by)
    values (
      new.amount,
      'income',
      coalesce(new.category, 'kas_rutin'),
      tx_desc,
      new.proof_url,
      member_name,
      new.id,
      new.verified_by
    )
    on conflict (reference_id, type) where reference_id is not null do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_sync_income_transaction on public.income_submissions;
create trigger trg_sync_income_transaction
  after insert or update on public.income_submissions
  for each row execute procedure public.sync_income_to_transactions();

-- Otomatis catat ke transactions saat pengajuan pengeluaran selesai (nota terverifikasi)
create or replace function public.sync_expense_to_transactions()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  requester_name text;
  final_amount numeric;
begin
  if new.status = 'completed' and (old.status is distinct from 'completed') then
    select coalesce(full_name, email) into requester_name from public.profiles where id = new.requested_by;
    final_amount := coalesce(new.realized_amount, new.amount);

    insert into public.transactions (amount, type, category, description, proof_url, actor_name, reference_id, created_by)
    values (
      final_amount,
      'expense',
      coalesce(new.category, 'Pengeluaran Kelas'),
      new.title || ' — Diajukan oleh ' || coalesce(requester_name, 'Anggota'),
      new.receipt_url,
      requester_name,
      new.id,
      coalesce(new.completed_by, new.approved_by)
    )
    on conflict (reference_id, type) where reference_id is not null do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_sync_expense_transaction on public.expense_requests;
create trigger trg_sync_expense_transaction
  after insert or update on public.expense_requests
  for each row execute procedure public.sync_expense_to_transactions();

-- ----------------------------------------------------------------------------
-- 8. ROW LEVEL SECURITY (RLS) POLICIES
-- ----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.class_settings enable row level security;
alter table public.billing_periods enable row level security;
alter table public.income_submissions enable row level security;
alter table public.expense_requests enable row level security;
alter table public.transactions enable row level security;

-- Bersihkan policy lama agar idempotent
drop policy if exists "Users can view their own profile" on public.profiles;
drop policy if exists "Admins can view all profiles" on public.profiles;
drop policy if exists "Authenticated members can view class profiles" on public.profiles;
drop policy if exists "Users can update own profile" on public.profiles;
drop policy if exists "Admins can update all profiles" on public.profiles;
drop policy if exists "Super admins can manage all profiles" on public.profiles;

-- Semua anggota kelas yang login dapat melihat daftar anggota kelas (untuk matriks ceklis kas transparan)
create policy "Authenticated members can view class profiles" on public.profiles
  for select to authenticated using (true);

create policy "Users can update own profile" on public.profiles
  for update to authenticated
  using (auth.uid() = id)
  with check (
    auth.uid() = id
    and role = (select p.role from public.profiles p where p.id = auth.uid())
  );

create policy "Super admins can manage all profiles" on public.profiles
  for all to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

-- Class Settings Policies
drop policy if exists "Authenticated users can view class settings" on public.class_settings;
drop policy if exists "Admins can manage class settings" on public.class_settings;

create policy "Authenticated users can view class settings" on public.class_settings
  for select to authenticated using (true);

create policy "Admins can manage class settings" on public.class_settings
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Billing Periods Policies
drop policy if exists "Authenticated users can view billing periods" on public.billing_periods;
drop policy if exists "Admins can manage billing periods" on public.billing_periods;

create policy "Authenticated users can view billing periods" on public.billing_periods
  for select to authenticated using (true);

create policy "Admins can manage billing periods" on public.billing_periods
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Income Submissions Policies
drop policy if exists "Users can view their own submissions" on public.income_submissions;
drop policy if exists "Admins can view and update all submissions" on public.income_submissions;
drop policy if exists "Authenticated members can view income submissions" on public.income_submissions;
drop policy if exists "Members can insert own income submissions" on public.income_submissions;
drop policy if exists "Admins can manage all income submissions" on public.income_submissions;

create policy "Authenticated members can view income submissions" on public.income_submissions
  for select to authenticated using (true);

create policy "Members can insert own income submissions" on public.income_submissions
  for insert to authenticated
  with check (auth.uid() = user_id and status = 'pending');

create policy "Admins can manage all income submissions" on public.income_submissions
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Expense Requests Policies
drop policy if exists "Users can view all expense requests" on public.expense_requests;
drop policy if exists "Admins can manage all expense requests" on public.expense_requests;
drop policy if exists "Authenticated members can view expense requests" on public.expense_requests;
drop policy if exists "Members can create expense requests" on public.expense_requests;
drop policy if exists "Requesters can upload receipt on approved requests" on public.expense_requests;

create policy "Authenticated members can view expense requests" on public.expense_requests
  for select to authenticated using (true);

create policy "Members can create expense requests" on public.expense_requests
  for insert to authenticated
  with check (auth.uid() = requested_by and status = 'pending');

create policy "Requesters can upload receipt on approved requests" on public.expense_requests
  for update to authenticated
  using (auth.uid() = requested_by and status in ('approved', 'receipt_uploaded'))
  with check (auth.uid() = requested_by and status = 'receipt_uploaded');

create policy "Admins can manage all expense requests" on public.expense_requests
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Transactions Policies
drop policy if exists "Everyone can view transactions" on public.transactions;
drop policy if exists "Only system/admin can insert transactions" on public.transactions;
drop policy if exists "Authenticated members can view transactions" on public.transactions;
drop policy if exists "Admins can insert manual transactions" on public.transactions;

create policy "Authenticated members can view transactions" on public.transactions
  for select to authenticated using (true);

create policy "Admins can insert manual transactions" on public.transactions
  for insert to authenticated
  with check (public.is_admin());

-- ----------------------------------------------------------------------------
-- 9. STORAGE BUCKET ('kas-proofs') UNTUK BUKTI TRANSFER & NOTA BELANJA
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'kas-proofs',
  'kas-proofs',
  true,
  5242880, -- Maks 5 MB per file
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do update
set
  public = true,
  file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

drop policy if exists "Authenticated users can view kas proofs" on storage.objects;
drop policy if exists "Public can view kas proofs images" on storage.objects;
drop policy if exists "Authenticated users can upload kas proofs" on storage.objects;
drop policy if exists "Users can update own kas proofs" on storage.objects;

create policy "Authenticated users can view kas proofs" on storage.objects
  for select to authenticated
  using (bucket_id = 'kas-proofs');

create policy "Authenticated users can upload kas proofs" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'kas-proofs'
    and (storage.foldername(name))[1] = auth.uid()::text
  );


-- ----------------------------------------------------------------------------
-- 10. CURRICULUM NOTES ( Modul Catatan Kurikulum PPTI 26 Super App )
-- ----------------------------------------------------------------------------
create table if not exists public.curriculum_notes (
  id uuid default gen_random_uuid() primary key,
  subject_name text not null,
  session_number int check (session_number is null or session_number > 0),
  session_date date,
  title text not null,
  summary text,
  doc_url text not null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

create index if not exists idx_curriculum_notes_subject
  on public.curriculum_notes (subject_name, session_number desc);

alter table public.curriculum_notes enable row level security;

create or replace function public.can_manage_curriculum()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role in ('admin', 'kurikulum')
  );
$$;

create or replace function public.can_manage_class_tasks()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role in ('admin', 'sekretaris')
  );
$$;

drop policy if exists "Authenticated members can view curriculum notes" on public.curriculum_notes;
drop policy if exists "Authenticated members can insert curriculum notes" on public.curriculum_notes;
drop policy if exists "Authenticated members can update curriculum notes" on public.curriculum_notes;
drop policy if exists "Authenticated members can delete curriculum notes" on public.curriculum_notes;
drop policy if exists "Curriculum team can insert curriculum notes" on public.curriculum_notes;
drop policy if exists "Curriculum team can update curriculum notes" on public.curriculum_notes;
drop policy if exists "Curriculum team can delete curriculum notes" on public.curriculum_notes;

create policy "Authenticated members can view curriculum notes" on public.curriculum_notes
  for select to authenticated using (true);

create policy "Curriculum team can insert curriculum notes" on public.curriculum_notes
  for insert to authenticated with check (auth.uid() = created_by and public.can_manage_curriculum());

create policy "Curriculum team can update curriculum notes" on public.curriculum_notes
  for update to authenticated using (public.can_manage_curriculum()) with check (public.can_manage_curriculum());

create policy "Curriculum team can delete curriculum notes" on public.curriculum_notes
  for delete to authenticated using (public.can_manage_curriculum());


-- ----------------------------------------------------------------------------
-- 11. TASKS & REMINDERS ( Modul Tugas Kelas & To-Do Pribadi PPTI 26 )
-- ----------------------------------------------------------------------------
create table if not exists public.class_tasks (
  id uuid default gen_random_uuid() primary key,
  scope text check (scope in ('class', 'personal')) default 'class' not null,
  category text check (category in ('tugas', 'kuis', 'ujian', 'agenda', 'lainnya')) default 'tugas' not null,
  priority text check (priority in ('normal', 'high', 'urgent')) default 'normal' not null,
  subject_name text,
  title text not null,
  description text,
  link_url text,
  due_at timestamp with time zone,
  created_by uuid references public.profiles(id) on delete cascade not null,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

create index if not exists idx_class_tasks_due_at
  on public.class_tasks (due_at asc nulls last, created_at desc);

create table if not exists public.task_completions (
  task_id uuid references public.class_tasks(id) on delete cascade not null,
  user_id uuid references public.profiles(id) on delete cascade not null,
  completed_at timestamp with time zone default timezone('utc'::text, now()) not null,
  primary key (task_id, user_id)
);

alter table public.class_tasks enable row level security;
alter table public.task_completions enable row level security;

drop policy if exists "Members can view class and own personal tasks" on public.class_tasks;
drop policy if exists "Members can insert tasks" on public.class_tasks;
drop policy if exists "Members can update class and own personal tasks" on public.class_tasks;
drop policy if exists "Members can delete class and own personal tasks" on public.class_tasks;

create policy "Members can view class and own personal tasks" on public.class_tasks
  for select to authenticated using (scope = 'class' or created_by = auth.uid());

create policy "Members can insert tasks" on public.class_tasks
  for insert to authenticated
  with check (
    created_by = auth.uid()
    and (
      scope = 'personal'
      or (scope = 'class' and public.can_manage_class_tasks())
    )
  );

create policy "Members can update class and own personal tasks" on public.class_tasks
  for update to authenticated
  using (
    (scope = 'personal' and created_by = auth.uid())
    or (scope = 'class' and public.can_manage_class_tasks())
  )
  with check (
    (scope = 'personal' and created_by = auth.uid())
    or (scope = 'class' and public.can_manage_class_tasks())
  );

create policy "Members can delete class and own personal tasks" on public.class_tasks
  for delete to authenticated
  using (
    (scope = 'personal' and created_by = auth.uid())
    or (scope = 'class' and public.can_manage_class_tasks())
  );

drop policy if exists "Members can view completions" on public.task_completions;
drop policy if exists "Members can mark own task complete" on public.task_completions;
drop policy if exists "Members can unmark own task complete" on public.task_completions;

create policy "Members can view completions" on public.task_completions
  for select to authenticated
  using (
    user_id = auth.uid()
    or exists (
      select 1 from public.class_tasks t
      where t.id = task_id and t.scope = 'class'
    )
  );

create policy "Members can mark own task complete" on public.task_completions
  for insert to authenticated with check (user_id = auth.uid());

create policy "Members can unmark own task complete" on public.task_completions
  for delete to authenticated using (user_id = auth.uid());


-- ----------------------------------------------------------------------------
-- 12. REACTIONS & COMMENTS ( Diskusi Catatan Kurikulum & Tugas PPTI 26 )
-- ----------------------------------------------------------------------------
create or replace function public.can_access_engagement_target(
  p_target_type text,
  p_target_id uuid
)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select case
    when p_target_type = 'curriculum' then exists (
      select 1 from public.curriculum_notes c where c.id = p_target_id
    )
    when p_target_type = 'task' then exists (
      select 1 from public.class_tasks t
      where t.id = p_target_id and (t.scope = 'class' or t.created_by = auth.uid())
    )
    else false
  end;
$$;

create table if not exists public.item_reactions (
  id uuid default gen_random_uuid() primary key,
  target_type text check (target_type in ('curriculum', 'task')) not null,
  target_id uuid not null,
  user_id uuid references public.profiles(id) on delete cascade not null,
  emoji text not null,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  unique (target_type, target_id, user_id, emoji)
);

create index if not exists idx_item_reactions_target
  on public.item_reactions (target_type, target_id);

create table if not exists public.item_comments (
  id uuid default gen_random_uuid() primary key,
  target_type text check (target_type in ('curriculum', 'task')) not null,
  target_id uuid not null,
  user_id uuid references public.profiles(id) on delete cascade not null,
  content text not null check (char_length(trim(content)) > 0),
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

create index if not exists idx_item_comments_target
  on public.item_comments (target_type, target_id, created_at asc);

alter table public.item_reactions enable row level security;
alter table public.item_comments enable row level security;

drop policy if exists "Members can view reactions" on public.item_reactions;
drop policy if exists "Members can add own reactions" on public.item_reactions;
drop policy if exists "Members can remove own reactions" on public.item_reactions;

create policy "Members can view reactions" on public.item_reactions
  for select to authenticated
  using (public.can_access_engagement_target(target_type, target_id));

create policy "Members can add own reactions" on public.item_reactions
  for insert to authenticated
  with check (auth.uid() = user_id and public.can_access_engagement_target(target_type, target_id));

create policy "Members can remove own reactions" on public.item_reactions
  for delete to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Members can view comments" on public.item_comments;
drop policy if exists "Members can insert comments" on public.item_comments;
drop policy if exists "Authors or admins can delete comments" on public.item_comments;

create policy "Members can view comments" on public.item_comments
  for select to authenticated
  using (public.can_access_engagement_target(target_type, target_id));

create policy "Members can insert comments" on public.item_comments
  for insert to authenticated
  with check (auth.uid() = user_id and public.can_access_engagement_target(target_type, target_id));

create policy "Authors or admins can delete comments" on public.item_comments
  for delete to authenticated
  using (auth.uid() = user_id or public.is_super_admin());


-- ----------------------------------------------------------------------------
-- 13. CAWU (CATURWULAN 1 - 8) UNTUK KURIKULUM, TUGAS, & PENGATURAN KELAS
-- ----------------------------------------------------------------------------
alter table public.class_settings
  add column if not exists active_cawu int not null default 1;

alter table public.curriculum_notes
  add column if not exists cawu int not null default 1;

alter table public.class_tasks
  add column if not exists cawu int default 1;


-- ----------------------------------------------------------------------------
-- 14. ACADEMIC CALENDAR EVENTS ( Kalender Pendidikan Khusus PPTI 26 )
-- ----------------------------------------------------------------------------
create or replace function public.can_manage_academic_calendar()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role in ('admin', 'sekretaris', 'kurikulum')
  );
$$;

create table if not exists public.academic_events (
  id uuid default gen_random_uuid() primary key,
  cawu int not null default 2 check (cawu between 1 and 8),
  title text not null,
  event_type text check (event_type in ('milestone', 'ujian', 'libur', 'pengganti', 'self_learning', 'kegiatan')) default 'milestone' not null,
  start_date date not null,
  end_date date not null,
  shift text,
  course_name text,
  lecturer_name text,
  notes text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

create index if not exists idx_academic_events_dates
  on public.academic_events (start_date asc, end_date asc);

alter table public.academic_events enable row level security;

drop policy if exists "Authenticated members can view academic events" on public.academic_events;
drop policy if exists "Academic officers can manage academic events" on public.academic_events;

create policy "Authenticated members can view academic events" on public.academic_events
  for select to authenticated using (true);

create policy "Academic officers can manage academic events" on public.academic_events
  for all to authenticated
  using (public.can_manage_academic_calendar())
  with check (public.can_manage_academic_calendar());


-- ----------------------------------------------------------------------------
-- 15. YOUTUBE VIDEO SUPPORT ON CURRICULUM NOTES
-- ----------------------------------------------------------------------------
alter table public.curriculum_notes
  add column if not exists video_url text;
