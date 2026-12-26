-- ============================================================
-- Teacher Ecosystem Persistence Migration
-- Persists usage events (60/40 pool), 5-star ratings, student doubts,
-- and monthly settlement records with Row Level Security.
-- ============================================================

-- 1. Teacher Material Usage Events (60/40 Compensation Engine)
create table if not exists public.teacher_material_usage_events (
  id          text primary key,
  material_id text not null,
  teacher_id  text not null,
  student_id  text not null,
  event_type  text not null check (event_type in (
    'VIEW', 'DOWNLOAD', 'DOC_CHAT', 'QUIZ_ATTEMPT', 'FLASHCARD_SESSION', 'STUDY_MINUTES'
  )),
  points      integer not null default 5,
  month_key   text not null,
  created_at  timestamptz not null default now()
);

create index if not exists idx_teacher_usage_events_month_teacher
  on public.teacher_material_usage_events (month_key, teacher_id);

create index if not exists idx_teacher_usage_events_material_created
  on public.teacher_material_usage_events (material_id, created_at desc);

alter table public.teacher_material_usage_events enable row level security;

drop policy if exists "Authenticated insert usage events" on public.teacher_material_usage_events;
create policy "Authenticated insert usage events"
  on public.teacher_material_usage_events
  for insert to authenticated
  with check (auth.uid() is not null);

drop policy if exists "Parties and admins read usage events" on public.teacher_material_usage_events;
create policy "Parties and admins read usage events"
  on public.teacher_material_usage_events
  for select to authenticated
  using (
    teacher_id = auth.uid()::text
    or student_id = auth.uid()::text
    or public.is_soma_admin()
  );

drop policy if exists "Admins manage usage events" on public.teacher_material_usage_events;
create policy "Admins manage usage events"
  on public.teacher_material_usage_events
  for all to authenticated
  using (public.is_soma_admin())
  with check (public.is_soma_admin());

-- 2. Teacher Material Ratings (5-Star Quality Reviews)
create table if not exists public.teacher_material_ratings (
  id           text primary key,
  material_id  text not null,
  teacher_id   text not null,
  student_id   text not null,
  student_name text not null,
  stars        integer not null check (stars between 1 and 5),
  tags         text[] not null default '{}',
  comment      text not null default '',
  created_at   timestamptz not null default now()
);

create index if not exists idx_teacher_material_ratings_material_created
  on public.teacher_material_ratings (material_id, created_at desc);

create index if not exists idx_teacher_material_ratings_teacher
  on public.teacher_material_ratings (teacher_id);

alter table public.teacher_material_ratings enable row level security;

drop policy if exists "Public reads material ratings" on public.teacher_material_ratings;
create policy "Public reads material ratings"
  on public.teacher_material_ratings
  for select to anon, authenticated
  using (true);

drop policy if exists "Students insert own material ratings" on public.teacher_material_ratings;
create policy "Students insert own material ratings"
  on public.teacher_material_ratings
  for insert to authenticated
  with check (
    student_id = auth.uid()::text
    or public.is_soma_admin()
  );

drop policy if exists "Students update own material ratings" on public.teacher_material_ratings;
create policy "Students update own material ratings"
  on public.teacher_material_ratings
  for update to authenticated
  using (
    student_id = auth.uid()::text
    or public.is_soma_admin()
  )
  with check (
    student_id = auth.uid()::text
    or public.is_soma_admin()
  );

-- 3. Teacher Material Doubts (Student-Teacher Q&A Threads)
create table if not exists public.teacher_material_doubts (
  id             text primary key,
  material_id    text not null,
  material_title text not null,
  teacher_id     text not null,
  student_id     text not null,
  student_name   text not null,
  student_grade  text not null default '',
  question       text not null,
  topic_tag      text not null default 'General Revision',
  status         text not null default 'OPEN' check (status in ('OPEN', 'ANSWERED')),
  replies        jsonb not null default '[]'::jsonb,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index if not exists idx_teacher_material_doubts_material_created
  on public.teacher_material_doubts (material_id, created_at desc);

create index if not exists idx_teacher_material_doubts_teacher_status_created
  on public.teacher_material_doubts (teacher_id, status, created_at desc);

alter table public.teacher_material_doubts enable row level security;

drop policy if exists "Authenticated reads material doubts" on public.teacher_material_doubts;
create policy "Authenticated reads material doubts"
  on public.teacher_material_doubts
  for select to authenticated
  using (true);

drop policy if exists "Authenticated inserts material doubts" on public.teacher_material_doubts;
create policy "Authenticated inserts material doubts"
  on public.teacher_material_doubts
  for insert to authenticated
  with check (auth.uid() is not null);

drop policy if exists "Parties and admins update material doubts" on public.teacher_material_doubts;
create policy "Parties and admins update material doubts"
  on public.teacher_material_doubts
  for update to authenticated
  using (
    teacher_id = auth.uid()::text
    or student_id = auth.uid()::text
    or public.is_soma_admin()
  )
  with check (
    teacher_id = auth.uid()::text
    or student_id = auth.uid()::text
    or public.is_soma_admin()
  );

-- 4. Teacher Monthly Settlements (60/40 Disbursement Ledger)
create table if not exists public.teacher_monthly_settlements (
  id                          text primary key,
  month_key                   text not null,
  month_name                  text not null,
  teacher_id                  text not null,
  teacher_name                text not null,
  phone                       text not null,
  total_platform_collections_kes numeric(12,2) not null,
  total_educator_pool_kes     numeric(12,2) not null,
  platform_fee_pool_kes       numeric(12,2) not null,
  teacher_usage_points        integer not null,
  total_platform_usage_points integer not null,
  earned_percentage           numeric(6,2) not null,
  earned_amount_kes           numeric(12,2) not null,
  payout_status               text not null default 'ACCRUED' check (payout_status in ('ACCRUED', 'SCHEDULED', 'DISBURSED')),
  mpesa_receipt_number        text,
  disbursed_at                timestamptz,
  created_at                  timestamptz not null default now()
);

create index if not exists idx_teacher_monthly_settlements_teacher_month
  on public.teacher_monthly_settlements (teacher_id, month_key desc);

create index if not exists idx_teacher_monthly_settlements_month_status
  on public.teacher_monthly_settlements (month_key, payout_status);

alter table public.teacher_monthly_settlements enable row level security;

drop policy if exists "Teachers and admins read monthly settlements" on public.teacher_monthly_settlements;
create policy "Teachers and admins read monthly settlements"
  on public.teacher_monthly_settlements
  for select to authenticated
  using (
    teacher_id = auth.uid()::text
    or public.is_soma_admin()
  );

drop policy if exists "Admins manage monthly settlements" on public.teacher_monthly_settlements;
create policy "Admins manage monthly settlements"
  on public.teacher_monthly_settlements
  for all to authenticated
  using (public.is_soma_admin())
  with check (public.is_soma_admin());
