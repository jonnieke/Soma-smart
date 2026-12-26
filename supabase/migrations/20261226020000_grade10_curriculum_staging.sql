-- Grade 10 CBE Senior School Curriculum Staging & Approved Alignment Schema
-- Strictly separates unverified staging catalogues/draft topic maps from
-- teacher-reviewed official strands, sub-strands, and learning outcomes.
-- Zero collision with Phase 7 curriculum_frameworks/curriculum_nodes or
-- public.curriculum_mapping_reviews (Grade 6/9 pilot).

create or replace function public.is_soma_educator_or_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    (select public.is_soma_admin())
    or exists (
      select 1
      from public.profiles p
      where p.id = (select auth.uid())
        and p.role in ('teacher', 'admin', 'school_admin')
    );
$$;

revoke all on function public.is_soma_educator_or_admin() from public;
grant execute on function public.is_soma_educator_or_admin() to authenticated, service_role;

-- 1. Releases
create table if not exists public.curriculum_releases (
  id text primary key,
  schema_version text not null,
  data_version text not null,
  generated_at date not null,
  country text not null default 'Kenya',
  grade integer not null check (grade between 1 and 12),
  level text not null,
  curriculum_framework text not null,
  publisher_reference text not null,
  dataset_status text not null check (dataset_status in ('draft_catalogue_and_candidate_topics', 'in_review', 'approved_release')),
  rights_note text not null,
  scope_note text not null,
  coverage jsonb not null default '{}'::jsonb,
  pathways jsonb not null default '[]'::jsonb,
  senior_school_structure jsonb not null default '{}'::jsonb,
  published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (not published or dataset_status = 'approved_release')
);

-- 2. Subjects (catalogue metadata + hard publish/AI generation gates)
create table if not exists public.curriculum_subjects (
  id text primary key,
  release_id text not null references public.curriculum_releases(id) on delete cascade,
  grade integer not null check (grade between 1 and 12),
  name text not null,
  category text not null,
  role text not null check (role in ('core', 'elective', 'cross_pathway_support')),
  pathways text[] not null default '{}',
  language_of_instruction text not null default 'en',
  weekly_lessons integer check (weekly_lessons is null or weekly_lessons > 0),
  official_source jsonb not null default '{}'::jsonb,
  secondary_sources jsonb not null default '[]'::jsonb,
  document_grade_matched boolean not null default false,
  full_design_verified boolean not null default false,
  approval_status text not null default 'pending_source_pdf_review' check (
    approval_status in (
      'pending_source_pdf_review',
      'source_mismatch_blocked',
      'in_review',
      'changes_requested',
      'approved'
    )
  ),
  learner_publish_allowed boolean not null default false,
  assessment_generation_status text not null default 'blocked_until_reviewed' check (
    assessment_generation_status in ('blocked_until_reviewed', 'approved_for_generation')
  ),
  review_notes text[] not null default '{}',
  approved_by uuid references auth.users(id),
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    not learner_publish_allowed
    or (
      approval_status = 'approved'
      and document_grade_matched = true
      and full_design_verified = true
      and approved_by is not null
    )
  ),
  check (
    assessment_generation_status <> 'approved_for_generation'
    or (approval_status = 'approved' and learner_publish_allowed = true)
  )
);

create index if not exists idx_curriculum_subjects_release on public.curriculum_subjects(release_id);
create index if not exists idx_curriculum_subjects_grade on public.curriculum_subjects(grade);

-- 3. Provisional draft topic groups (staging only — NEVER learner-facing)
create table if not exists public.curriculum_draft_groups (
  id text primary key,
  subject_id text not null references public.curriculum_subjects(id) on delete cascade,
  label text not null,
  official_strand_code text,
  official_page integer,
  status text not null default 'draft_secondary_summary',
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_curriculum_draft_groups_subject on public.curriculum_draft_groups(subject_id, sort_order);

-- 4. Provisional draft candidate topics (staging only — NEVER learner-facing)
create table if not exists public.curriculum_draft_topics (
  id text primary key,
  group_id text not null references public.curriculum_draft_groups(id) on delete cascade,
  subject_id text not null references public.curriculum_subjects(id) on delete cascade,
  label text not null,
  official_substrand_code text,
  official_page integer,
  status text not null default 'draft_candidate_topic',
  reviewed boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_curriculum_draft_topics_group on public.curriculum_draft_topics(group_id, sort_order);
create index if not exists idx_curriculum_draft_topics_subject on public.curriculum_draft_topics(subject_id);

-- 5. Official source-cited strands (populated only via teacher review)
create table if not exists public.curriculum_official_strands (
  id text primary key,
  subject_id text not null references public.curriculum_subjects(id) on delete cascade,
  release_version text not null default '1.0.0',
  official_code text not null check (length(trim(official_code)) > 0),
  title text not null check (length(trim(title)) > 0),
  source_document_url text not null check (length(trim(source_document_url)) > 0),
  source_edition text,
  source_page integer not null check (source_page >= 1),
  review_status text not null default 'draft' check (review_status in ('draft', 'in_review', 'changes_requested', 'approved')),
  author_id uuid not null references auth.users(id),
  reviewer_id uuid references auth.users(id),
  review_note text not null default '' check (length(review_note) <= 4000),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (reviewer_id is null or reviewer_id <> author_id)
);

create index if not exists idx_curriculum_official_strands_subject on public.curriculum_official_strands(subject_id, review_status);

-- 6. Official source-cited sub-strands
create table if not exists public.curriculum_official_sub_strands (
  id text primary key,
  strand_id text not null references public.curriculum_official_strands(id) on delete cascade,
  subject_id text not null references public.curriculum_subjects(id) on delete cascade,
  official_code text not null check (length(trim(official_code)) > 0),
  title text not null check (length(trim(title)) > 0),
  suggested_lessons integer check (suggested_lessons is null or suggested_lessons > 0),
  source_page integer not null check (source_page >= 1),
  suggested_learning_experiences jsonb not null default '[]'::jsonb,
  key_inquiry_questions jsonb not null default '[]'::jsonb,
  core_competencies jsonb not null default '[]'::jsonb,
  values jsonb not null default '[]'::jsonb,
  pertinent_contemporary_issues jsonb not null default '[]'::jsonb,
  assessment_rubrics jsonb not null default '[]'::jsonb,
  review_status text not null default 'draft' check (review_status in ('draft', 'in_review', 'changes_requested', 'approved')),
  author_id uuid not null references auth.users(id),
  reviewer_id uuid references auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (reviewer_id is null or reviewer_id <> author_id)
);

create index if not exists idx_curriculum_official_sub_strands_strand on public.curriculum_official_sub_strands(strand_id);

-- 7. Official paraphrased specific learning outcomes
create table if not exists public.curriculum_official_outcomes (
  id text primary key,
  sub_strand_id text not null references public.curriculum_official_sub_strands(id) on delete cascade,
  subject_id text not null references public.curriculum_subjects(id) on delete cascade,
  summary text not null check (length(trim(summary)) between 1 and 2000),
  source_page integer not null check (source_page >= 1),
  review_status text not null default 'draft' check (review_status in ('draft', 'in_review', 'changes_requested', 'approved')),
  author_id uuid not null references auth.users(id),
  reviewer_id uuid references auth.users(id),
  review_note text not null default '' check (length(review_note) <= 4000),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (reviewer_id is null or reviewer_id <> author_id)
);

create index if not exists idx_curriculum_official_outcomes_subject on public.curriculum_official_outcomes(subject_id, review_status);

-- 8. Append-only curriculum review audit log
create table if not exists public.curriculum_review_audit_log (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null,
  entity_id text not null,
  subject_id text references public.curriculum_subjects(id) on delete set null,
  action text not null,
  actor_id uuid not null references auth.users(id),
  previous_status text,
  new_status text,
  note text not null default '',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_curriculum_audit_subject on public.curriculum_review_audit_log(subject_id, created_at desc);

-- Immutability & reviewer separation guard for official curriculum tables
create or replace function public.guard_approved_curriculum_immutable()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if old.review_status = 'approved' then
      raise exception 'Approved curriculum records are immutable and cannot be deleted; create a new release version.';
    end if;
    return old;
  end if;

  if tg_op = 'UPDATE' then
    if old.review_status = 'approved' then
      raise exception 'Approved curriculum records are immutable; create a new release version.';
    end if;
    if new.reviewer_id is not null and new.reviewer_id = new.author_id then
      raise exception 'Authors cannot review or approve their own curriculum records.';
    end if;
    if new.review_status = 'approved' then
      if not exists (
        select 1 from public.curriculum_subjects s
        where s.id = new.subject_id and s.document_grade_matched = true
      ) then
        raise exception 'Cannot approve curriculum record while source document grade mismatch is unresolved.';
      end if;
      new.reviewed_at := coalesce(new.reviewed_at, now());
    end if;
    new.updated_at := now();
    return new;
  end if;

  return new;
end;
$$;

revoke all on function public.guard_approved_curriculum_immutable() from public, anon, authenticated;

drop trigger if exists trg_guard_official_strands on public.curriculum_official_strands;
create trigger trg_guard_official_strands
  before update or delete on public.curriculum_official_strands
  for each row execute function public.guard_approved_curriculum_immutable();

drop trigger if exists trg_guard_official_sub_strands on public.curriculum_official_sub_strands;
create trigger trg_guard_official_sub_strands
  before update or delete on public.curriculum_official_sub_strands
  for each row execute function public.guard_approved_curriculum_immutable();

drop trigger if exists trg_guard_official_outcomes on public.curriculum_official_outcomes;
create trigger trg_guard_official_outcomes
  before update or delete on public.curriculum_official_outcomes
  for each row execute function public.guard_approved_curriculum_immutable();

-- Enable RLS across all 8 tables
alter table public.curriculum_releases enable row level security;
alter table public.curriculum_subjects enable row level security;
alter table public.curriculum_draft_groups enable row level security;
alter table public.curriculum_draft_topics enable row level security;
alter table public.curriculum_official_strands enable row level security;
alter table public.curriculum_official_sub_strands enable row level security;
alter table public.curriculum_official_outcomes enable row level security;
alter table public.curriculum_review_audit_log enable row level security;

revoke all on public.curriculum_releases from anon, authenticated;
revoke all on public.curriculum_subjects from anon, authenticated;
revoke all on public.curriculum_draft_groups from anon, authenticated;
revoke all on public.curriculum_draft_topics from anon, authenticated;
revoke all on public.curriculum_official_strands from anon, authenticated;
revoke all on public.curriculum_official_sub_strands from anon, authenticated;
revoke all on public.curriculum_official_outcomes from anon, authenticated;
revoke all on public.curriculum_review_audit_log from anon, authenticated;

grant select on public.curriculum_releases to authenticated;
grant insert, update, delete on public.curriculum_releases to authenticated;

grant select on public.curriculum_subjects to authenticated;
grant insert, update, delete on public.curriculum_subjects to authenticated;

grant select, insert, update, delete on public.curriculum_draft_groups to authenticated;
grant select, insert, update, delete on public.curriculum_draft_topics to authenticated;

grant select on public.curriculum_official_strands to anon, authenticated;
grant insert, update on public.curriculum_official_strands to authenticated;

grant select on public.curriculum_official_sub_strands to anon, authenticated;
grant insert, update on public.curriculum_official_sub_strands to authenticated;

grant select on public.curriculum_official_outcomes to anon, authenticated;
grant insert, update on public.curriculum_official_outcomes to authenticated;

grant select, insert on public.curriculum_review_audit_log to authenticated;

-- RLS: Releases & Subjects
drop policy if exists curriculum_releases_select on public.curriculum_releases;
create policy curriculum_releases_select on public.curriculum_releases
  for select to authenticated using (true);

drop policy if exists curriculum_releases_admin_write on public.curriculum_releases;
create policy curriculum_releases_admin_write on public.curriculum_releases
  for all to authenticated
  using ((select public.is_soma_admin()))
  with check ((select public.is_soma_admin()));

drop policy if exists curriculum_subjects_select on public.curriculum_subjects;
create policy curriculum_subjects_select on public.curriculum_subjects
  for select to authenticated using (true);

drop policy if exists curriculum_subjects_admin_write on public.curriculum_subjects;
create policy curriculum_subjects_admin_write on public.curriculum_subjects
  for all to authenticated
  using ((select public.is_soma_admin()))
  with check ((select public.is_soma_admin()));

-- RLS: Draft groups & topics (STRICT: educators/admins ONLY; never anon or students)
drop policy if exists curriculum_draft_groups_read on public.curriculum_draft_groups;
create policy curriculum_draft_groups_read on public.curriculum_draft_groups
  for select to authenticated
  using ((select public.is_soma_educator_or_admin()));

drop policy if exists curriculum_draft_groups_admin_write on public.curriculum_draft_groups;
create policy curriculum_draft_groups_admin_write on public.curriculum_draft_groups
  for all to authenticated
  using ((select public.is_soma_admin()))
  with check ((select public.is_soma_admin()));

drop policy if exists curriculum_draft_topics_read on public.curriculum_draft_topics;
create policy curriculum_draft_topics_read on public.curriculum_draft_topics
  for select to authenticated
  using ((select public.is_soma_educator_or_admin()));

drop policy if exists curriculum_draft_topics_admin_write on public.curriculum_draft_topics;
create policy curriculum_draft_topics_admin_write on public.curriculum_draft_topics
  for all to authenticated
  using ((select public.is_soma_admin()))
  with check ((select public.is_soma_admin()));

-- RLS: Official Strands
drop policy if exists curriculum_official_strands_public_read on public.curriculum_official_strands;
create policy curriculum_official_strands_public_read on public.curriculum_official_strands
  for select to anon, authenticated
  using (
    review_status = 'approved'
    and exists (
      select 1 from public.curriculum_subjects s
      where s.id = subject_id and s.learner_publish_allowed = true
    )
  );

drop policy if exists curriculum_official_strands_educator_read on public.curriculum_official_strands;
create policy curriculum_official_strands_educator_read on public.curriculum_official_strands
  for select to authenticated
  using ((select public.is_soma_educator_or_admin()));

drop policy if exists curriculum_official_strands_insert on public.curriculum_official_strands;
create policy curriculum_official_strands_insert on public.curriculum_official_strands
  for insert to authenticated
  with check (
    (select public.is_soma_educator_or_admin())
    and author_id = (select auth.uid())
  );

drop policy if exists curriculum_official_strands_update on public.curriculum_official_strands;
create policy curriculum_official_strands_update on public.curriculum_official_strands
  for update to authenticated
  using (
    (select public.is_soma_admin())
    or author_id = (select auth.uid())
    or (review_status = 'in_review' and reviewer_id = (select auth.uid()))
  )
  with check (
    (select public.is_soma_admin())
    or author_id = (select auth.uid())
    or reviewer_id = (select auth.uid())
  );

-- RLS: Official Sub-strands
drop policy if exists curriculum_official_sub_strands_public_read on public.curriculum_official_sub_strands;
create policy curriculum_official_sub_strands_public_read on public.curriculum_official_sub_strands
  for select to anon, authenticated
  using (
    review_status = 'approved'
    and exists (
      select 1 from public.curriculum_subjects s
      where s.id = subject_id and s.learner_publish_allowed = true
    )
  );

drop policy if exists curriculum_official_sub_strands_educator_read on public.curriculum_official_sub_strands;
create policy curriculum_official_sub_strands_educator_read on public.curriculum_official_sub_strands
  for select to authenticated
  using ((select public.is_soma_educator_or_admin()));

drop policy if exists curriculum_official_sub_strands_insert on public.curriculum_official_sub_strands;
create policy curriculum_official_sub_strands_insert on public.curriculum_official_sub_strands
  for insert to authenticated
  with check (
    (select public.is_soma_educator_or_admin())
    and author_id = (select auth.uid())
  );

drop policy if exists curriculum_official_sub_strands_update on public.curriculum_official_sub_strands;
create policy curriculum_official_sub_strands_update on public.curriculum_official_sub_strands
  for update to authenticated
  using (
    (select public.is_soma_admin())
    or author_id = (select auth.uid())
    or (review_status = 'in_review' and reviewer_id = (select auth.uid()))
  )
  with check (
    (select public.is_soma_admin())
    or author_id = (select auth.uid())
    or reviewer_id = (select auth.uid())
  );

-- RLS: Official Outcomes
drop policy if exists curriculum_official_outcomes_public_read on public.curriculum_official_outcomes;
create policy curriculum_official_outcomes_public_read on public.curriculum_official_outcomes
  for select to anon, authenticated
  using (
    review_status = 'approved'
    and exists (
      select 1 from public.curriculum_subjects s
      where s.id = subject_id and s.learner_publish_allowed = true
    )
  );

drop policy if exists curriculum_official_outcomes_educator_read on public.curriculum_official_outcomes;
create policy curriculum_official_outcomes_educator_read on public.curriculum_official_outcomes
  for select to authenticated
  using ((select public.is_soma_educator_or_admin()));

drop policy if exists curriculum_official_outcomes_insert on public.curriculum_official_outcomes;
create policy curriculum_official_outcomes_insert on public.curriculum_official_outcomes
  for insert to authenticated
  with check (
    (select public.is_soma_educator_or_admin())
    and author_id = (select auth.uid())
  );

drop policy if exists curriculum_official_outcomes_update on public.curriculum_official_outcomes;
create policy curriculum_official_outcomes_update on public.curriculum_official_outcomes
  for update to authenticated
  using (
    (select public.is_soma_admin())
    or author_id = (select auth.uid())
    or (review_status = 'in_review' and reviewer_id = (select auth.uid()))
  )
  with check (
    (select public.is_soma_admin())
    or author_id = (select auth.uid())
    or reviewer_id = (select auth.uid())
  );

-- RLS: Audit Log (append-only)
drop policy if exists curriculum_review_audit_log_read on public.curriculum_review_audit_log;
create policy curriculum_review_audit_log_read on public.curriculum_review_audit_log
  for select to authenticated
  using ((select public.is_soma_educator_or_admin()));

drop policy if exists curriculum_review_audit_log_insert on public.curriculum_review_audit_log;
create policy curriculum_review_audit_log_insert on public.curriculum_review_audit_log
  for insert to authenticated
  with check (actor_id = (select auth.uid()));

-- Server-side review gate check for AI tutor, lesson plan, and exam endpoints
create or replace function public.can_use_curriculum_for_ai(p_subject_id text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_subject public.curriculum_subjects%rowtype;
  v_approved_outcomes integer := 0;
  v_allowed boolean := false;
  v_reason text;
begin
  select * into v_subject
  from public.curriculum_subjects
  where id = p_subject_id;

  if not found then
    return jsonb_build_object(
      'allowed', false,
      'reason', 'Subject not found in curriculum registry.',
      'subject_id', p_subject_id,
      'subject_name', null,
      'approval_status', null,
      'document_grade_matched', false,
      'approved_outcomes_count', 0
    );
  end if;

  select count(*)::integer into v_approved_outcomes
  from public.curriculum_official_outcomes o
  where o.subject_id = p_subject_id
    and o.review_status = 'approved';

  if not v_subject.document_grade_matched then
    v_reason := 'Source document grade mismatch must be resolved before AI alignment.';
  elsif not v_subject.full_design_verified then
    v_reason := 'Full official KICD design has not yet been verified.';
  elsif v_subject.approval_status <> 'approved' then
    v_reason := format('Subject approval status is %s, not approved.', v_subject.approval_status);
  elsif not v_subject.learner_publish_allowed then
    v_reason := 'Learner publish gate is closed for this subject.';
  elsif v_subject.assessment_generation_status <> 'approved_for_generation' then
    v_reason := 'Assessment generation is blocked until review approval.';
  elsif v_approved_outcomes <= 0 then
    v_reason := 'No teacher-approved official learning outcomes exist yet.';
  else
    v_allowed := true;
    v_reason := 'Approved Grade 10 alignment with verified learning outcomes.';
  end if;

  return jsonb_build_object(
    'allowed', v_allowed,
    'reason', v_reason,
    'subject_id', v_subject.id,
    'subject_name', v_subject.name,
    'approval_status', v_subject.approval_status,
    'document_grade_matched', v_subject.document_grade_matched,
    'approved_outcomes_count', v_approved_outcomes
  );
end;
$$;

revoke all on function public.can_use_curriculum_for_ai(text) from public;
grant execute on function public.can_use_curriculum_for_ai(text) to authenticated, service_role;
