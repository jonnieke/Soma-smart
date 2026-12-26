-- Phase 4 schema candidate. Use the Supabase CLI to generate the migration
-- filename; validate in an isolated environment before applying anywhere.
begin;
create table public.soma_teacher_pilot_cohorts (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 100),
  institution text not null check (char_length(btrim(institution)) between 1 and 120),
  status text not null default 'open' check (status in ('open','closed')),
  created_at timestamptz not null default now()
);
create table public.soma_teacher_pilot_members (
  cohort_id uuid not null references public.soma_teacher_pilot_cohorts(id) on delete cascade,
  teacher_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'invited' check (status in ('invited','active','withdrawn','revoked')),
  consent_at timestamptz,
  consent_version integer,
  snapshot jsonb,
  shared_at timestamptz,
  revision integer not null default 0 check (revision >= 0),
  primary key (cohort_id, teacher_id),
  check ((status = 'active' and consent_at is not null and consent_version = 1)
    or (status <> 'active' and consent_at is null and consent_version is null and snapshot is null and shared_at is null)),
  check ((snapshot is null and shared_at is null) or
    (snapshot is not null and jsonb_typeof(snapshot) = 'object' and shared_at is not null))
);
create index soma_teacher_pilot_members_teacher_idx on public.soma_teacher_pilot_members(teacher_id);
alter table public.soma_teacher_pilot_cohorts enable row level security;
alter table public.soma_teacher_pilot_members enable row level security;
revoke all on public.soma_teacher_pilot_cohorts, public.soma_teacher_pilot_members from public, anon, authenticated;
grant select, insert, update, delete on public.soma_teacher_pilot_cohorts, public.soma_teacher_pilot_members to service_role;

-- Only the server's authenticated, allowlisted handler may call this RPC.
-- Serialize all writes within a cohort so closing a cohort, withdrawal,
-- revision checking and snapshot sharing cannot race past each other.
create function public.soma_teacher_pilot_transition(
  p_cohort uuid, p_teacher uuid, p_action text, p_revision integer default null,
  p_snapshot jsonb default null
) returns text
language plpgsql security invoker set search_path = '' as $$
declare
  c_status text;
  m public.soma_teacher_pilot_members%rowtype;
begin
  select status into c_status from public.soma_teacher_pilot_cohorts where id=p_cohort for update;
  if not found then return 'not_found'; end if;
  if p_action = 'close' then
    update public.soma_teacher_pilot_cohorts set status='closed' where id=p_cohort;
    return 'ok';
  elsif p_action = 'purge' then
    if c_status <> 'closed' then return 'closed_required'; end if;
    delete from public.soma_teacher_pilot_cohorts where id=p_cohort;
    return 'ok';
  end if;
  if p_action = 'invite' then
    if c_status <> 'open' then return 'closed'; end if;
    if (select count(*) from public.soma_teacher_pilot_members where cohort_id=p_cohort) >= 100 then return 'capacity'; end if;
    insert into public.soma_teacher_pilot_members(cohort_id, teacher_id) values(p_cohort,p_teacher)
      on conflict do nothing;
    if not found then return 'already_invited'; end if;
    return 'ok';
  end if;
  select * into m from public.soma_teacher_pilot_members where cohort_id=p_cohort and teacher_id=p_teacher for update;
  if not found then return 'not_found'; end if;
  if p_action in ('withdraw','revoke') then
    -- Withdrawal is allowed even after closing. Revocation never restores consent.
    if m.status in ('withdrawn','revoked') then return 'ok'; end if;
    update public.soma_teacher_pilot_members set
      status=case when p_action='withdraw' then 'withdrawn' else 'revoked' end,
      consent_at=null, consent_version=null, snapshot=null, shared_at=null, revision=revision+1
      where cohort_id=p_cohort and teacher_id=p_teacher;
    return 'ok';
  end if;
  if c_status <> 'open' then return 'closed'; end if;
  if p_action = 'consent' and m.status = 'invited' then
    update public.soma_teacher_pilot_members set status='active', consent_at=now(), consent_version=1, revision=revision+1
      where cohort_id=p_cohort and teacher_id=p_teacher;
    return 'ok';
  elsif p_action = 'share' and m.status = 'active' then
    if p_revision is distinct from m.revision then return 'stale'; end if;
    if p_snapshot is null or jsonb_typeof(p_snapshot) <> 'object' then return 'invalid'; end if;
    update public.soma_teacher_pilot_members set snapshot=p_snapshot, shared_at=now(), revision=revision+1
      where cohort_id=p_cohort and teacher_id=p_teacher;
    return 'ok';
  end if;
  return 'not_permitted';
end; $$;
revoke all on function public.soma_teacher_pilot_transition(uuid,uuid,text,integer,jsonb) from public, anon, authenticated;
grant execute on function public.soma_teacher_pilot_transition(uuid,uuid,text,integer,jsonb) to service_role;
commit;
