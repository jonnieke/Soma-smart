-- ============================================================
-- Teacher Ecosystem Production Upgrade Migration
-- 1. Private Supabase Storage bucket & teacher_materials table
-- 2. Real monthly collections & server-side 60/40 settlement RPCs
-- 3. Single-user notification RPC for doubts & moderation
-- 4. Revision XP leaderboard table & privacy-safe RPC
-- ============================================================

-- ── 1. Teacher Materials Table & Private Storage Bucket ──
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'teacher-materials',
  'teacher-materials',
  false,
  20971520,
  array[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'image/jpeg',
    'image/png',
    'image/webp',
    'text/plain',
    'application/zip'
  ]
)
on conflict (id) do update set
  public = false,
  file_size_limit = 20971520;

create table if not exists public.teacher_materials (
  id                text primary key,
  teacher_id        text not null,
  teacher_name      text not null,
  teacher_email     text,
  school            text not null default '',
  title             text not null,
  description       text not null default '',
  subject           text not null,
  grade             text not null,
  material_type     text not null,
  visibility        text not null default 'school' check (visibility in ('class_only', 'school', 'public')),
  file_name         text not null,
  file_type         text not null,
  file_size         bigint not null default 0,
  storage_path      text,
  downloads         integer not null default 0,
  tags              text[] not null default '{}',
  moderation_status text not null default 'PENDING' check (moderation_status in ('PENDING', 'APPROVED', 'NEEDS_REVISION', 'REJECTED')),
  ai_report         jsonb,
  audio_script_en   text,
  audio_script_sw   text,
  uploaded_at       timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create index if not exists idx_teacher_materials_mod_vis_uploaded
  on public.teacher_materials (moderation_status, visibility, uploaded_at desc);

create index if not exists idx_teacher_materials_teacher_uploaded
  on public.teacher_materials (teacher_id, uploaded_at desc);

alter table public.teacher_materials enable row level security;

drop policy if exists "Public reads approved teacher materials" on public.teacher_materials;
create policy "Public reads approved teacher materials"
  on public.teacher_materials
  for select to anon, authenticated
  using (
    (moderation_status = 'APPROVED' and visibility in ('public', 'school'))
    or teacher_id = auth.uid()::text
    or public.is_soma_admin()
  );

drop policy if exists "Teachers insert own materials" on public.teacher_materials;
create policy "Teachers insert own materials"
  on public.teacher_materials
  for insert to authenticated
  with check (
    teacher_id = auth.uid()::text
    or public.is_soma_admin()
  );

drop policy if exists "Teachers update own materials" on public.teacher_materials;
create policy "Teachers update own materials"
  on public.teacher_materials
  for update to authenticated
  using (
    teacher_id = auth.uid()::text
    or public.is_soma_admin()
  )
  with check (
    teacher_id = auth.uid()::text
    or public.is_soma_admin()
  );

drop policy if exists "Teachers delete own materials" on public.teacher_materials;
create policy "Teachers delete own materials"
  on public.teacher_materials
  for delete to authenticated
  using (
    teacher_id = auth.uid()::text
    or public.is_soma_admin()
  );

drop policy if exists "Teachers upload own material files" on storage.objects;
create policy "Teachers upload own material files"
  on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'teacher-materials'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.is_soma_admin())
  );

drop policy if exists "Teachers update own material files" on storage.objects;
create policy "Teachers update own material files"
  on storage.objects
  for update to authenticated
  using (
    bucket_id = 'teacher-materials'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.is_soma_admin())
  )
  with check (
    bucket_id = 'teacher-materials'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.is_soma_admin())
  );

drop policy if exists "Teachers delete own material files" on storage.objects;
create policy "Teachers delete own material files"
  on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'teacher-materials'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.is_soma_admin())
  );

drop policy if exists "Authorized users read teacher material files" on storage.objects;
create policy "Authorized users read teacher material files"
  on storage.objects
  for select to anon, authenticated
  using (
    bucket_id = 'teacher-materials'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_soma_admin()
      or exists (
        select 1 from public.teacher_materials tm
        where tm.storage_path = name
          and tm.moderation_status = 'APPROVED'
          and tm.visibility in ('public', 'school')
      )
    )
  );

create or replace function public.increment_teacher_material_downloads(p_material_id text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_downloads integer;
begin
  update public.teacher_materials
  set downloads = coalesce(downloads, 0) + 1,
      updated_at = now()
  where id = p_material_id
    and (
      (moderation_status = 'APPROVED' and visibility in ('public', 'school'))
      or teacher_id = auth.uid()::text
      or public.is_soma_admin()
    )
  returning downloads into v_downloads;

  return coalesce(v_downloads, 0);
end;
$$;

grant execute on function public.increment_teacher_material_downloads(text) to anon, authenticated;

-- ── 2. Real Monthly Collections & Server-Side 60/40 Settlement RPCs ──
create or replace function public.get_monthly_platform_collections(p_month_key text)
returns table (
  month_key text,
  gross_collections_kes numeric,
  educator_pool_kes numeric,
  platform_fee_kes numeric,
  paid_transaction_count integer
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_gross numeric := 0;
  v_count integer := 0;
begin
  select
    coalesce(sum(t.amount), 0)::numeric,
    count(*)::integer
  into v_gross, v_count
  from public.transactions t
  where upper(coalesce(t.status, '')) in ('SUCCESS', 'COMPLETED')
    and upper(coalesce(t.type, '')) not in ('WITHDRAWAL', 'PAYOUT', 'REFUND')
    and to_char(t.created_at at time zone 'Africa/Nairobi', 'YYYY-MM') = p_month_key;

  return query select
    p_month_key,
    round(v_gross, 2),
    round(v_gross * 0.60, 2),
    round(v_gross * 0.40, 2),
    v_count;
end;
$$;

grant execute on function public.get_monthly_platform_collections(text) to authenticated;

create or replace function public.run_monthly_teacher_settlement(p_month_key text)
returns setof public.teacher_monthly_settlements
language plpgsql
security definer
set search_path = public
as $$
declare
  v_gross numeric := 0;
  v_educator_pool numeric := 0;
  v_platform_fee numeric := 0;
  v_total_points integer := 0;
  v_month_name text;
begin
  if not public.is_soma_admin() then
    raise exception 'Admin access required';
  end if;

  select c.gross_collections_kes, c.educator_pool_kes, c.platform_fee_kes
    into v_gross, v_educator_pool, v_platform_fee
  from public.get_monthly_platform_collections(p_month_key) c;

  v_month_name := trim(to_char(to_date(p_month_key || '-01', 'YYYY-MM-DD'), 'FMMonth YYYY'));

  with material_multipliers as (
    select
      material_id,
      case when avg(stars) >= 4.5 then 1.25 else 1.0 end as mult
    from public.teacher_material_ratings
    group by material_id
  ),
  teacher_points as (
    select
      e.teacher_id,
      sum(round(e.points * coalesce(m.mult, 1.0)))::integer as eff_points
    from public.teacher_material_usage_events e
    left join material_multipliers m on m.material_id = e.material_id
    where e.month_key = p_month_key
    group by e.teacher_id
  )
  select coalesce(sum(eff_points), 0)::integer
    into v_total_points
  from teacher_points;

  if v_total_points <= 0 then
    return;
  end if;

  return query
  with material_multipliers as (
    select
      material_id,
      case when avg(stars) >= 4.5 then 1.25 else 1.0 end as mult
    from public.teacher_material_ratings
    group by material_id
  ),
  teacher_points as (
    select
      e.teacher_id,
      sum(round(e.points * coalesce(m.mult, 1.0)))::integer as eff_points
    from public.teacher_material_usage_events e
    left join material_multipliers m on m.material_id = e.material_id
    where e.month_key = p_month_key
    group by e.teacher_id
  ),
  upserted as (
    insert into public.teacher_monthly_settlements (
      id,
      month_key,
      month_name,
      teacher_id,
      teacher_name,
      phone,
      total_platform_collections_kes,
      total_educator_pool_kes,
      platform_fee_pool_kes,
      teacher_usage_points,
      total_platform_usage_points,
      earned_percentage,
      earned_amount_kes,
      payout_status,
      mpesa_receipt_number,
      disbursed_at
    )
    select
      'set_srv_' || p_month_key || '_' || tp.teacher_id,
      p_month_key,
      v_month_name,
      tp.teacher_id,
      coalesce(nullif(p.full_name, ''), 'Educator'),
      coalesce(nullif(p.phone, ''), 'PENDING_MPESA'),
      round(v_gross, 2),
      round(v_educator_pool, 2),
      round(v_platform_fee, 2),
      tp.eff_points,
      v_total_points,
      round((tp.eff_points::numeric / v_total_points::numeric) * 100, 2),
      round(v_educator_pool * (tp.eff_points::numeric / v_total_points::numeric), 2),
      'SCHEDULED',
      null,
      null
    from teacher_points tp
    left join public.profiles p on p.id::text = tp.teacher_id
    on conflict (id) do update set
      total_platform_collections_kes = excluded.total_platform_collections_kes,
      total_educator_pool_kes = excluded.total_educator_pool_kes,
      platform_fee_pool_kes = excluded.platform_fee_pool_kes,
      teacher_usage_points = excluded.teacher_usage_points,
      total_platform_usage_points = excluded.total_platform_usage_points,
      earned_percentage = excluded.earned_percentage,
      earned_amount_kes = excluded.earned_amount_kes,
      teacher_name = excluded.teacher_name,
      phone = excluded.phone
    returning *
  )
  select * from upserted;
end;
$$;

grant execute on function public.run_monthly_teacher_settlement(text) to authenticated;

-- ── 3. Targeted Single-User Notification RPC ──
create or replace function public.notify_single_user(
  p_user_id uuid,
  p_source_table text,
  p_source_id text,
  p_item_type text,
  p_title text,
  p_body text,
  p_action_url text default null,
  p_channels text[] default array['IN_APP', 'WHATSAPP']::text[]
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event_id uuid;
  v_phone text;
  v_whatsapp_enabled boolean := false;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if p_user_id is null then
    return null;
  end if;

  insert into public.notification_events (
    source_table, source_id, item_type, title, body, action_url,
    target_roles, channels, created_by
  )
  values (
    p_source_table, p_source_id, p_item_type, p_title, p_body, p_action_url,
    array['LEARNER', 'TEACHER']::text[], p_channels, auth.uid()
  )
  on conflict (source_table, source_id, item_type) do update set
    title = excluded.title,
    body = excluded.body,
    action_url = excluded.action_url
  returning id into v_event_id;

  if exists (select 1 from public.profiles where id = p_user_id) then
    insert into public.user_notifications (
      event_id, user_id, title, body, item_type, action_url
    )
    values (
      v_event_id, p_user_id, p_title, p_body, p_item_type, p_action_url
    )
    on conflict (event_id, user_id) do nothing;

    if 'WHATSAPP' = any(p_channels) then
      select p.phone, coalesce(np.whatsapp_enabled, false)
        into v_phone, v_whatsapp_enabled
      from public.profiles p
      left join public.notification_preferences np on np.user_id = p.id
      where p.id = p_user_id;

      if v_whatsapp_enabled and nullif(trim(coalesce(v_phone, '')), '') is not null then
        insert into public.notification_delivery_jobs (
          event_id, user_id, channel, recipient, title, body, action_url, status
        )
        values (
          v_event_id, p_user_id, 'WHATSAPP', trim(v_phone), p_title, p_body, p_action_url, 'PENDING'
        );
      end if;
    end if;
  end if;

  return v_event_id;
end;
$$;

grant execute on function public.notify_single_user(uuid, text, text, text, text, text, text, text[]) to authenticated;

-- ── 4. Revision XP Leaderboard Table & Privacy-Safe RPC ──
create table if not exists public.revision_quiz_scores (
  id            text primary key,
  learner_id    text not null,
  learner_name  text not null,
  subject       text not null,
  material_id   text,
  score_percent integer not null check (score_percent between 0 and 100),
  xp_earned     integer not null default 50,
  created_at    timestamptz not null default now()
);

create index if not exists idx_revision_quiz_scores_subject_created
  on public.revision_quiz_scores (subject, created_at desc);

create index if not exists idx_revision_quiz_scores_learner_created
  on public.revision_quiz_scores (learner_id, created_at desc);

alter table public.revision_quiz_scores enable row level security;

drop policy if exists "Learners insert own quiz scores" on public.revision_quiz_scores;
create policy "Learners insert own quiz scores"
  on public.revision_quiz_scores
  for insert to authenticated
  with check (learner_id = auth.uid()::text);

drop policy if exists "Learners and admins read quiz scores" on public.revision_quiz_scores;
create policy "Learners and admins read quiz scores"
  on public.revision_quiz_scores
  for select to authenticated
  using (
    learner_id = auth.uid()::text
    or public.is_soma_admin()
  );

create or replace function public.get_revision_leaderboard(
  p_subject text default null,
  p_limit integer default 10
)
returns table (
  rank integer,
  learner_id text,
  display_name text,
  total_xp integer,
  quizzes_completed integer,
  avg_score integer
)
language sql
stable
security definer
set search_path = public
as $$
  with agg as (
    select
      s.learner_id,
      max(s.learner_name) as raw_name,
      sum(s.xp_earned)::integer as total_xp,
      count(*)::integer as quizzes_completed,
      round(avg(s.score_percent))::integer as avg_score
    from public.revision_quiz_scores s
    where p_subject is null
       or lower(p_subject) in ('all', '')
       or lower(s.subject) = lower(p_subject)
    group by s.learner_id
    order by total_xp desc, avg_score desc
    limit least(greatest(coalesce(p_limit, 10), 1), 50)
  )
  select
    row_number() over (order by agg.total_xp desc, agg.avg_score desc)::integer as rank,
    agg.learner_id,
    case
      when position(' ' in trim(agg.raw_name)) > 0 then
        split_part(trim(agg.raw_name), ' ', 1) || ' ' ||
        left(split_part(trim(agg.raw_name), ' ', 2), 1) || '.'
      else
        coalesce(nullif(trim(agg.raw_name), ''), 'Candidate')
    end as display_name,
    agg.total_xp,
    agg.quizzes_completed,
    agg.avg_score
  from agg;
$$;

grant execute on function public.get_revision_leaderboard(text, integer) to anon, authenticated;
