-- Sprint 1: Scale to 100k+ Learners, Auth Hardening, Atomic EAT AI Quotas & Shared Answer Cache

-- 1. Profiles: hashed PIN storage & lookup indexes for scale
alter table public.profiles
  add column if not exists recovery_pin_hash text;

create index if not exists idx_profiles_student_id on public.profiles (student_id)
  where student_id is not null;

create index if not exists idx_profiles_phone on public.profiles (phone)
  where phone is not null;

create index if not exists idx_profiles_parent_phone on public.profiles (parent_phone)
  where parent_phone is not null;

-- 2. Collision-free Crockford Base32 student code generator (>1 trillion unique codes per prefix)
create or replace function public.generate_unique_student_code(p_prefix text default 'SOMA')
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_alphabet constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  v_prefix text := upper(regexp_replace(coalesce(nullif(trim(p_prefix), ''), 'SOMA'), '[^A-Za-z0-9]', '', 'g'));
  v_bytes bytea;
  v_chars text;
  v_candidate text;
  v_attempt integer := 0;
  i integer;
begin
  if length(v_prefix) = 0 then
    v_prefix := 'SOMA';
  end if;

  loop
    v_attempt := v_attempt + 1;
    if v_attempt > 25 then
      raise exception 'Could not generate a unique student code after 25 attempts';
    end if;

    v_bytes := extensions.gen_random_bytes(8);
    v_chars := '';
    for i in 0..7 loop
      v_chars := v_chars || substr(v_alphabet, (get_byte(v_bytes, i) % 32) + 1, 1);
    end loop;

    v_candidate := v_prefix || '-' || substr(v_chars, 1, 4) || '-' || substr(v_chars, 5, 4);

    exit when not exists (
      select 1 from public.profiles p where upper(p.student_id) = v_candidate
    );
  end loop;

  return v_candidate;
end;
$$;

revoke all on function public.generate_unique_student_code(text) from public, anon, authenticated;
grant execute on function public.generate_unique_student_code(text) to service_role;

-- 3. Atomic EAT-timezone (Africa/Nairobi) per-feature daily quota counters
create table if not exists public.ai_feature_daily_counters (
  identifier text not null,
  feature text not null,
  usage_date date not null default ((now() at time zone 'Africa/Nairobi')::date),
  usage_count integer not null default 0 check (usage_count >= 0),
  updated_at timestamptz not null default now(),
  primary key (identifier, feature, usage_date)
);

create index if not exists idx_ai_feature_daily_counters_date
  on public.ai_feature_daily_counters (usage_date);

alter table public.ai_feature_daily_counters enable row level security;
revoke all on public.ai_feature_daily_counters from public, anon, authenticated;
grant all on public.ai_feature_daily_counters to service_role;

create or replace function public.consume_ai_feature_quota(
  p_identifier text,
  p_feature text,
  p_limit integer,
  p_amount integer default 1
)
returns table(allowed boolean, usage_count integer, remaining integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Africa/Nairobi')::date;
  v_current integer := 0;
  v_amount integer := greatest(1, coalesce(p_amount, 1));
  v_limit integer := greatest(0, coalesce(p_limit, 0));
  v_next integer;
begin
  if p_identifier is null or length(trim(p_identifier)) = 0 then
    raise exception 'Identifier is required';
  end if;
  if p_feature is null or length(trim(p_feature)) = 0 then
    raise exception 'Feature is required';
  end if;

  insert into public.ai_feature_daily_counters (identifier, feature, usage_date, usage_count)
  values (p_identifier, p_feature, v_today, 0)
  on conflict (identifier, feature, usage_date) do nothing;

  select c.usage_count
    into v_current
  from public.ai_feature_daily_counters c
  where c.identifier = p_identifier
    and c.feature = p_feature
    and c.usage_date = v_today
  for update;

  v_current := coalesce(v_current, 0);

  if v_limit <= 0 or (v_current + v_amount) > v_limit then
    return query select false, v_current, greatest(0, v_limit - v_current);
    return;
  end if;

  v_next := v_current + v_amount;

  update public.ai_feature_daily_counters
  set usage_count = v_next,
      updated_at = now()
  where identifier = p_identifier
    and feature = p_feature
    and usage_date = v_today;

  return query select true, v_next, greatest(0, v_limit - v_next);
end;
$$;

revoke all on function public.consume_ai_feature_quota(text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_ai_feature_quota(text, text, integer, integer) to service_role;

-- 4. Shared cross-isolate AI answer cache (turns repeated KCSE/CBC queries into KES 0)
create table if not exists public.ai_answer_cache (
  cache_key text primary key,
  model text not null,
  feature text not null,
  response_json jsonb not null,
  hit_count integer not null default 0,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_ai_answer_cache_expires_at
  on public.ai_answer_cache (expires_at);

alter table public.ai_answer_cache enable row level security;
revoke all on public.ai_answer_cache from public, anon, authenticated;
grant all on public.ai_answer_cache to service_role;

create or replace function public.get_ai_answer_cache(p_cache_key text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.ai_answer_cache%rowtype;
begin
  if p_cache_key is null or length(trim(p_cache_key)) = 0 then
    return null;
  end if;

  select * into v_row
  from public.ai_answer_cache
  where cache_key = p_cache_key;

  if not found then
    return null;
  end if;

  if v_row.expires_at <= now() then
    delete from public.ai_answer_cache where cache_key = p_cache_key;
    return null;
  end if;

  update public.ai_answer_cache
  set hit_count = hit_count + 1
  where cache_key = p_cache_key;

  return v_row.response_json;
end;
$$;

revoke all on function public.get_ai_answer_cache(text) from public, anon, authenticated;
grant execute on function public.get_ai_answer_cache(text) to service_role;

create or replace function public.set_ai_answer_cache(
  p_cache_key text,
  p_model text,
  p_feature text,
  p_response_json jsonb,
  p_ttl_seconds integer default 86400
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_cache_key is null or length(trim(p_cache_key)) = 0 or p_response_json is null then
    return;
  end if;

  insert into public.ai_answer_cache (cache_key, model, feature, response_json, hit_count, expires_at)
  values (
    p_cache_key,
    coalesce(nullif(trim(p_model), ''), 'unknown'),
    coalesce(nullif(trim(p_feature), ''), 'ai_generation'),
    p_response_json,
    0,
    now() + make_interval(secs => greatest(60, least(604800, coalesce(p_ttl_seconds, 86400))))
  )
  on conflict (cache_key) do update set
    model = excluded.model,
    feature = excluded.feature,
    response_json = excluded.response_json,
    expires_at = excluded.expires_at;
end;
$$;

revoke all on function public.set_ai_answer_cache(text, text, text, jsonb, integer) from public, anon, authenticated;
grant execute on function public.set_ai_answer_cache(text, text, text, jsonb, integer) to service_role;

-- 5. Atomic profile daily usage increment (fixes read-modify-write race in usage-limits)
create or replace function public.increment_profile_usage_column(
  p_profile_id uuid,
  p_column text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Africa/Nairobi')::date;
  v_profile public.profiles%rowtype;
  v_learner integer;
  v_revision integer;
  v_download integer;
  v_teacher integer;
begin
  if p_column not in ('usage_learner', 'usage_revision', 'usage_download', 'usage_teacher') then
    raise exception 'Unsupported usage column: %', p_column;
  end if;

  select * into v_profile
  from public.profiles
  where id = p_profile_id
  for update;

  if not found then
    raise exception 'Profile not found';
  end if;

  if v_profile.usage_date is distinct from v_today then
    v_learner := 0;
    v_revision := 0;
    v_download := 0;
    v_teacher := 0;
  else
    v_learner := coalesce(v_profile.usage_learner, 0);
    v_revision := coalesce(v_profile.usage_revision, 0);
    v_download := coalesce(v_profile.usage_download, 0);
    v_teacher := coalesce(v_profile.usage_teacher, 0);
  end if;

  case p_column
    when 'usage_learner' then v_learner := v_learner + 1;
    when 'usage_revision' then v_revision := v_revision + 1;
    when 'usage_download' then v_download := v_download + 1;
    when 'usage_teacher' then v_teacher := v_teacher + 1;
  end case;

  update public.profiles
  set usage_date = v_today,
      usage_learner = v_learner,
      usage_revision = v_revision,
      usage_download = v_download,
      usage_teacher = v_teacher
  where id = p_profile_id;

  return jsonb_build_object(
    'usage_learner', v_learner,
    'usage_revision', v_revision,
    'usage_download', v_download,
    'usage_teacher', v_teacher
  );
end;
$$;

revoke all on function public.increment_profile_usage_column(uuid, text) from public, anon, authenticated;
grant execute on function public.increment_profile_usage_column(uuid, text) to service_role;
