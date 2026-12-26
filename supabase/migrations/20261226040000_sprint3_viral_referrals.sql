-- Sprint 3: Viral WhatsApp Referral Engine & Anti-Farming Reward Ledger

alter table public.profiles
  add column if not exists referred_by text,
  add column if not exists referral_code text;

create index if not exists idx_profiles_referred_by
  on public.profiles (referred_by)
  where referred_by is not null;

create unique index if not exists idx_profiles_referral_code
  on public.profiles (upper(referral_code))
  where referral_code is not null;

create table if not exists public.referral_rewards_ledger (
  id uuid primary key default gen_random_uuid(),
  referrer_id uuid not null references auth.users(id) on delete cascade,
  referred_user_id uuid not null unique references auth.users(id) on delete cascade,
  referral_code text not null,
  reward_tier text not null,
  credits_granted integer not null default 0 check (credits_granted >= 0),
  pro_days_granted integer not null default 0 check (pro_days_granted >= 0),
  created_at timestamptz not null default now()
);

create index if not exists idx_referral_rewards_referrer
  on public.referral_rewards_ledger (referrer_id, created_at desc);

alter table public.referral_rewards_ledger enable row level security;
revoke all on public.referral_rewards_ledger from public, anon, authenticated;
grant select on public.referral_rewards_ledger to authenticated;
grant all on public.referral_rewards_ledger to service_role;

drop policy if exists referral_rewards_read_own on public.referral_rewards_ledger;
create policy referral_rewards_read_own on public.referral_rewards_ledger
  for select to authenticated
  using (
    referrer_id = (select auth.uid())
    or referred_user_id = (select auth.uid())
    or (select public.is_soma_admin())
  );

create or replace function public.claim_student_referral(
  p_referred_user_id uuid,
  p_referral_code text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text := upper(trim(coalesce(p_referral_code, '')));
  v_stripped text;
  v_referrer public.profiles%rowtype;
  v_referred public.profiles%rowtype;
  v_count integer := 0;
  v_tier text := 'bonus_credits';
  v_credits integer := 5;
  v_welcome_credits integer := 3;
  v_pro_days integer := 0;
  v_base_expiry timestamptz;
  v_new_tier text;
begin
  if p_referred_user_id is null or length(v_code) < 4 then
    return jsonb_build_object('applied', false, 'reason', 'invalid_input');
  end if;

  select * into v_referred
  from public.profiles
  where id = p_referred_user_id
  for update;

  if not found then
    return jsonb_build_object('applied', false, 'reason', 'referred_profile_not_found');
  end if;

  if v_referred.referred_by is not null or exists (
    select 1 from public.referral_rewards_ledger where referred_user_id = p_referred_user_id
  ) then
    return jsonb_build_object('applied', false, 'reason', 'already_referred');
  end if;

  v_stripped := replace(replace(v_code, 'SOMO-', 'SOMA'), '-', '');

  select * into v_referrer
  from public.profiles p
  where upper(p.referral_code) = v_code
     or upper(replace(coalesce(p.student_id, ''), '-', '')) = v_stripped
  limit 1;

  if not found then
    return jsonb_build_object('applied', false, 'reason', 'referrer_not_found');
  end if;

  if v_referrer.id = p_referred_user_id then
    return jsonb_build_object('applied', false, 'reason', 'self_referral');
  end if;

  -- Check anti-farming lifetime cap (max 25 rewarded referrals per referrer)
  select count(*)::integer into v_count
  from public.referral_rewards_ledger
  where referrer_id = v_referrer.id;

  update public.profiles
  set referred_by = v_code
  where id = p_referred_user_id;

  if v_count >= 25 then
    return jsonb_build_object('applied', false, 'reason', 'referrer_cap_reached');
  end if;

  v_count := v_count + 1;

  if v_count = 1 then
    v_tier := 'tier_1_credits';
    v_credits := 5;
    v_pro_days := 0;
  elsif v_count = 3 then
    v_tier := 'tier_3_weekly_pro';
    v_credits := 0;
    v_pro_days := 7;
  elsif v_count = 5 then
    v_tier := 'tier_5_monthly_pro';
    v_credits := 0;
    v_pro_days := 30;
  else
    v_tier := 'bonus_credits';
    v_credits := 5;
    v_pro_days := 0;
  end if;

  insert into public.referral_rewards_ledger (
    referrer_id,
    referred_user_id,
    referral_code,
    reward_tier,
    credits_granted,
    pro_days_granted
  ) values (
    v_referrer.id,
    p_referred_user_id,
    v_code,
    v_tier,
    v_credits,
    v_pro_days
  );

  -- Grant referrer rewards
  if v_credits > 0 then
    perform public.grant_learning_credits(
      v_referrer.id,
      v_credits,
      now() + interval '7 days'
    );
  end if;

  if v_pro_days > 0 then
    v_base_expiry := greatest(coalesce(v_referrer.subscription_expiry, now()), now());
    v_new_tier := case
      when v_pro_days >= 30 and coalesce(upper(v_referrer.subscription_tier), 'FREE') in ('FREE', 'DAILY', 'WEEKLY') then 'MONTHLY'
      when v_pro_days >= 7 and coalesce(upper(v_referrer.subscription_tier), 'FREE') in ('FREE', 'DAILY') then 'WEEKLY'
      else coalesce(v_referrer.subscription_tier, 'WEEKLY')
    end;

    update public.profiles
    set subscription_tier = v_new_tier,
        subscription_expiry = v_base_expiry + make_interval(days => v_pro_days)
    where id = v_referrer.id;
  end if;

  -- Welcome bonus for the newly referred learner
  perform public.grant_learning_credits(
    p_referred_user_id,
    v_welcome_credits,
    now() + interval '7 days'
  );

  return jsonb_build_object(
    'applied', true,
    'referrer_id', v_referrer.id,
    'referral_count', v_count,
    'reward_tier', v_tier,
    'credits_granted', v_credits,
    'pro_days_granted', v_pro_days,
    'welcome_credits_granted', v_welcome_credits
  );
end;
$$;

revoke all on function public.claim_student_referral(uuid, text) from public, anon, authenticated;
grant execute on function public.claim_student_referral(uuid, text) to service_role;
