\set ON_ERROR_STOP on
do $$
declare c uuid; t uuid := '00000000-0000-4000-8000-000000000001'; other_t uuid := '00000000-0000-4000-8000-000000000002'; r text;
begin
  insert into auth.users(id) values(t),(other_t);
  insert into public.soma_teacher_pilot_cohorts(title,institution) values('Test pilot','Test school') returning id into c;
  if has_table_privilege('authenticated','public.soma_teacher_pilot_members','SELECT')
    or has_table_privilege('anon','public.soma_teacher_pilot_members','INSERT')
    or has_table_privilege('authenticated','public.soma_teacher_pilot_cohorts','SELECT')
    or has_table_privilege('anon','public.soma_teacher_pilot_cohorts','SELECT')
    or not (select relrowsecurity from pg_class where oid='public.soma_teacher_pilot_members'::regclass)
    or not (select relrowsecurity from pg_class where oid='public.soma_teacher_pilot_cohorts'::regclass)
    or has_function_privilege('authenticated','public.soma_teacher_pilot_transition(uuid,uuid,text,integer,jsonb)','EXECUTE')
    or has_function_privilege('anon','public.soma_teacher_pilot_transition(uuid,uuid,text,integer,jsonb)','EXECUTE')
    or not has_function_privilege('service_role','public.soma_teacher_pilot_transition(uuid,uuid,text,integer,jsonb)','EXECUTE')
    then raise exception 'privilege isolation failed'; end if;
  if public.soma_teacher_pilot_transition(c,t,'invite') <> 'ok' then raise exception 'invite'; end if;
  if public.soma_teacher_pilot_transition(c,t,'invite') <> 'already_invited' then raise exception 'duplicate'; end if;
  if public.soma_teacher_pilot_transition(c,other_t,'consent') <> 'not_found' then raise exception 'not invited'; end if;
  if public.soma_teacher_pilot_transition(c,t,'share',0,'{}') <> 'not_permitted' then raise exception 'pre-consent share'; end if;
  if public.soma_teacher_pilot_transition(c,t,'consent') <> 'ok' then raise exception 'consent'; end if;
  if public.soma_teacher_pilot_transition(c,t,'share',0,'{}') <> 'stale' then raise exception 'stale'; end if;
  if public.soma_teacher_pilot_transition(c,t,'share',1,'{"version":1}') <> 'ok' then raise exception 'share'; end if;
  if public.soma_teacher_pilot_transition(c,t,'close') <> 'ok' then raise exception 'close'; end if;
  if public.soma_teacher_pilot_transition(c,t,'share',2,'{}') <> 'closed' then raise exception 'closed share'; end if;
  if public.soma_teacher_pilot_transition(c,t,'withdraw') <> 'ok' then raise exception 'withdraw'; end if;
  if exists(select 1 from public.soma_teacher_pilot_members where cohort_id=c and (snapshot is not null or consent_at is not null or shared_at is not null)) then raise exception 'withdraw data retained'; end if;
  if public.soma_teacher_pilot_transition(c,t,'purge') <> 'ok' then raise exception 'purge'; end if;
  if exists(select 1 from public.soma_teacher_pilot_members where cohort_id=c) then raise exception 'purge retained membership'; end if;
end $$;

-- Exercise the privileges actually used by the Edge Function, not just postgres.
set role service_role;
do $$
declare c uuid; t uuid := '00000000-0000-4000-8000-000000000001';
begin
  insert into public.soma_teacher_pilot_cohorts(title,institution) values('Service pilot','Test school') returning id into c;
  if public.soma_teacher_pilot_transition(c,t,'invite') <> 'ok' then raise exception 'service-role invitation denied'; end if;
  if public.soma_teacher_pilot_transition(c,t,'consent') <> 'ok' then raise exception 'service-role consent denied'; end if;
  if public.soma_teacher_pilot_transition(c,t,'revoke') <> 'ok' then raise exception 'service-role revoke denied'; end if;
  if public.soma_teacher_pilot_transition(c,t,'consent') <> 'not_permitted' then raise exception 'revoked consent restored'; end if;
  if public.soma_teacher_pilot_transition(c,t,'close') <> 'ok' then raise exception 'close failed'; end if;
  if public.soma_teacher_pilot_transition(c,t,'purge') <> 'ok' then raise exception 'purge failed'; end if;
end $$;
reset role;
