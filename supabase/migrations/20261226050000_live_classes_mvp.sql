-- Live Classes, Special Programs (Music/Art/Coding) & 1-on-1 Tuition MVP

-- Expand transactions.type CHECK constraint to safely allow live class & existing catalog types
do $$
begin
  if exists (
    select 1 from pg_constraint
    where conrelid = 'public.transactions'::regclass
      and conname = 'transactions_type_check'
  ) then
    alter table public.transactions drop constraint transactions_type_check;
  end if;
  alter table public.transactions
    add constraint transactions_type_check
    check (type = any (array[
      'VERIFICATION'::text,
      'SUBSCRIPTION'::text,
      'CREDIT_PACK'::text,
      'MARKETPLACE_PURCHASE'::text,
      'LIVE_CLASS_ENROLLMENT'::text
    ]));
end $$;

create table if not exists public.live_programs (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  teacher_name text not null,
  invite_code text not null unique,
  title text not null,
  description text not null default '',
  program_type text not null check (program_type in ('GROUP_CLASS', 'SPECIAL_PROGRAM', 'ONE_ON_ONE')),
  category text not null check (category in ('ACADEMICS', 'MUSIC', 'ART', 'CODING', 'LANGUAGES', 'CHESS_LIFE_SKILLS', 'OTHER')),
  subject_or_skill text not null,
  grade_or_level text not null default 'All Levels',
  pricing_model text not null default 'MONTHLY' check (pricing_model in ('PER_SESSION', 'WEEKLY', 'MONTHLY', 'PACK_4', 'PACK_8')),
  price_kes numeric(10,2) not null check (price_kes >= 50),
  max_students integer not null default 30 check (max_students >= 1 and max_students <= 200),
  schedule_summary text not null,
  next_session_at timestamptz,
  duration_minutes integer not null default 60 check (duration_minutes >= 15 and duration_minutes <= 240),
  required_kit text,
  music_audio_mode boolean not null default false,
  parent_observer_allowed boolean not null default true,
  room_provider text not null default 'LIVEKIT' check (room_provider in ('LIVEKIT', 'EXTERNAL_LINK')),
  livekit_room_name text not null unique,
  byo_commission_rate numeric(5,4) not null default 0.1500,
  marketplace_commission_rate numeric(5,4) not null default 0.2000,
  is_listed_in_marketplace boolean not null default true,
  status text not null default 'ACTIVE' check (status in ('DRAFT', 'ACTIVE', 'PAUSED', 'ARCHIVED')),
  rating_avg numeric(3,2) not null default 0,
  rating_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Private meeting URL config so optional backup Meet/Zoom links never leak publicly
create table if not exists public.live_program_access_config (
  program_id uuid primary key references public.live_programs(id) on delete cascade,
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  external_meeting_url text,
  updated_at timestamptz not null default now()
);

create table if not exists public.live_teacher_slots (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null references public.live_programs(id) on delete cascade,
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  day_of_week smallint not null check (day_of_week between 0 and 6),
  start_time_eat text not null,
  end_time_eat text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.live_class_enrollments (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null references public.live_programs(id) on delete cascade,
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  student_profile_id uuid references public.profiles(id) on delete set null,
  learner_name text not null,
  learner_phone text,
  parent_phone text,
  parental_consent_accepted boolean not null default false,
  acquisition_source text not null default 'BYO_INVITE' check (acquisition_source in ('BYO_INVITE', 'MARKETPLACE')),
  preferred_slot_note text,
  payment_reference text unique,
  gross_amount_kes numeric(10,2) not null,
  platform_fee_rate numeric(5,4) not null,
  platform_fee_kes numeric(10,2) not null,
  teacher_net_kes numeric(10,2) not null,
  payment_status text not null default 'PENDING' check (payment_status in ('PENDING', 'PAID', 'FAILED', 'REFUNDED')),
  settlement_status text not null default 'UNPAID' check (settlement_status in ('UNPAID', 'ESCROW_HELD', 'RELEASED_TO_WALLET', 'DISPUTED', 'REFUNDED')),
  access_code text not null unique,
  sessions_attended integer not null default 0,
  last_joined_at timestamptz,
  student_rating integer check (student_rating between 1 and 5),
  student_review text,
  paid_at timestamptz,
  released_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_live_programs_teacher on public.live_programs(teacher_id);
create index if not exists idx_live_programs_invite on public.live_programs(invite_code);
create index if not exists idx_live_programs_marketplace on public.live_programs(status, is_listed_in_marketplace, created_at desc);
create index if not exists idx_live_slots_program on public.live_teacher_slots(program_id, is_active);
create index if not exists idx_live_enrollments_program_payment on public.live_class_enrollments(program_id, payment_status);
create index if not exists idx_live_enrollments_teacher_settlement on public.live_class_enrollments(teacher_id, settlement_status);
create index if not exists idx_live_enrollments_student on public.live_class_enrollments(student_profile_id);
create index if not exists idx_live_enrollments_access_code on public.live_class_enrollments(access_code);

alter table public.live_programs enable row level security;
alter table public.live_program_access_config enable row level security;
alter table public.live_teacher_slots enable row level security;
alter table public.live_class_enrollments enable row level security;

-- live_programs policies
drop policy if exists live_programs_public_read on public.live_programs;
create policy live_programs_public_read on public.live_programs
  for select using (status = 'ACTIVE');

drop policy if exists live_programs_teacher_manage on public.live_programs;
create policy live_programs_teacher_manage on public.live_programs
  for all to authenticated
  using (teacher_id = auth.uid() or public.is_soma_admin())
  with check (teacher_id = auth.uid() or public.is_soma_admin());

-- live_program_access_config policies (private backup meeting URLs)
drop policy if exists live_access_config_teacher_only on public.live_program_access_config;
create policy live_access_config_teacher_only on public.live_program_access_config
  for all to authenticated
  using (teacher_id = auth.uid() or public.is_soma_admin())
  with check (teacher_id = auth.uid() or public.is_soma_admin());

-- live_teacher_slots policies
drop policy if exists live_slots_public_read on public.live_teacher_slots;
create policy live_slots_public_read on public.live_teacher_slots
  for select using (is_active = true);

drop policy if exists live_slots_teacher_manage on public.live_teacher_slots;
create policy live_slots_teacher_manage on public.live_teacher_slots
  for all to authenticated
  using (teacher_id = auth.uid() or public.is_soma_admin())
  with check (teacher_id = auth.uid() or public.is_soma_admin());

-- live_class_enrollments policies
drop policy if exists live_enrollments_teacher_read on public.live_class_enrollments;
create policy live_enrollments_teacher_read on public.live_class_enrollments
  for select to authenticated
  using (
    teacher_id = auth.uid()
    or student_profile_id = auth.uid()
    or public.is_soma_admin()
  );

-- Atomic RPC: record paid live class tuition into escrow
create or replace function public.record_live_class_payment(
  p_enrollment_id uuid,
  p_payment_reference text,
  p_gross_amount_kes numeric
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.live_class_enrollments%rowtype;
begin
  select * into v_row
  from public.live_class_enrollments
  where id = p_enrollment_id
  for update;

  if not found then
    raise exception 'Live class enrollment % not found', p_enrollment_id;
  end if;

  if v_row.payment_status = 'PAID' then
    return jsonb_build_object('success', true, 'already_paid', true, 'enrollment_id', v_row.id);
  end if;

  if p_gross_amount_kes is not null and p_gross_amount_kes < v_row.gross_amount_kes then
    raise exception 'Payment amount % is less than required fee %', p_gross_amount_kes, v_row.gross_amount_kes;
  end if;

  update public.live_class_enrollments
  set
    payment_status = 'PAID',
    settlement_status = 'ESCROW_HELD',
    payment_reference = coalesce(payment_reference, p_payment_reference),
    paid_at = coalesce(paid_at, now()),
    updated_at = now()
  where id = p_enrollment_id;

  return jsonb_build_object('success', true, 'enrollment_id', v_row.id, 'access_code', v_row.access_code);
end;
$$;

-- Atomic RPC: release escrow tuition net share into teacher_wallets
create or replace function public.release_live_enrollment_to_wallet(
  p_enrollment_id uuid,
  p_actor_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.live_class_enrollments%rowtype;
  v_is_admin boolean := false;
begin
  select * into v_row
  from public.live_class_enrollments
  where id = p_enrollment_id
  for update;

  if not found then
    raise exception 'Enrollment not found';
  end if;

  v_is_admin := public.is_soma_admin();
  if v_row.teacher_id <> p_actor_id and not v_is_admin then
    raise exception 'Not authorized to release this enrollment';
  end if;

  if v_row.payment_status <> 'PAID' then
    raise exception 'Cannot release unpaid enrollment';
  end if;

  if v_row.settlement_status = 'RELEASED_TO_WALLET' then
    return jsonb_build_object('success', true, 'already_released', true, 'teacherNetKes', v_row.teacher_net_kes);
  end if;

  if v_row.settlement_status <> 'ESCROW_HELD' then
    raise exception 'Enrollment is not in ESCROW_HELD status (current: %)', v_row.settlement_status;
  end if;

  update public.live_class_enrollments
  set
    settlement_status = 'RELEASED_TO_WALLET',
    released_at = now(),
    updated_at = now()
  where id = p_enrollment_id;

  if exists (select 1 from auth.users where id = v_row.teacher_id) then
    insert into public.teacher_wallets (id, balance, currency)
    values (v_row.teacher_id, v_row.teacher_net_kes, 'KES')
    on conflict (id) do update
    set balance = coalesce(public.teacher_wallets.balance, 0) + excluded.balance;
  end if;

  return jsonb_build_object('success', true, 'teacherNetKes', v_row.teacher_net_kes);
end;
$$;

-- Atomic RPC: submit student rating & recompute program aggregate rating
create or replace function public.submit_live_class_rating(
  p_enrollment_id uuid,
  p_rating integer,
  p_review text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.live_class_enrollments%rowtype;
  v_avg numeric(3,2);
  v_count integer;
begin
  if p_rating < 1 or p_rating > 5 then
    raise exception 'Rating must be between 1 and 5';
  end if;

  select * into v_row
  from public.live_class_enrollments
  where id = p_enrollment_id
  for update;

  if not found or v_row.payment_status <> 'PAID' then
    raise exception 'Verified paid enrollment not found';
  end if;

  update public.live_class_enrollments
  set
    student_rating = p_rating,
    student_review = nullif(trim(coalesce(p_review, '')), ''),
    updated_at = now()
  where id = p_enrollment_id;

  select
    coalesce(round(avg(student_rating)::numeric, 2), 0),
    count(*)::integer
  into v_avg, v_count
  from public.live_class_enrollments
  where program_id = v_row.program_id
    and student_rating is not null;

  update public.live_programs
  set
    rating_avg = v_avg,
    rating_count = v_count,
    updated_at = now()
  where id = v_row.program_id;

  return jsonb_build_object('success', true, 'ratingAvg', v_avg, 'ratingCount', v_count);
end;
$$;

revoke all on function public.record_live_class_payment(uuid, text, numeric) from public, anon, authenticated;
revoke all on function public.release_live_enrollment_to_wallet(uuid, uuid) from public, anon, authenticated;
revoke all on function public.submit_live_class_rating(uuid, integer, text) from public, anon, authenticated;

grant execute on function public.record_live_class_payment(uuid, text, numeric) to service_role;
grant execute on function public.release_live_enrollment_to_wallet(uuid, uuid) to service_role;
grant execute on function public.submit_live_class_rating(uuid, integer, text) to service_role;
