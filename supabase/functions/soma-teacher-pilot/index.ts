import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.90.1';
import { isUuid, isRevision, parsePilotSnapshot, PILOT_CONSENT_VERSION, summarisePilot, type PilotStatus } from '../_shared/somaTeacherPilot.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
};
const response = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const fail = (message: string, status = 400) => response({ error: message }, status);
const cohortFields = 'id,title,institution,status,created_at';
const cleanLabel = (v: unknown, max: number) => typeof v === 'string' && v.trim().length >= 1 && v.trim().length <= max && !/[\u0000-\u001f\u007f]/.test(v) ? v.trim() : null;

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return fail('Method not allowed.', 405);
  try {
    const token = req.headers.get('Authorization')?.match(/^Bearer\s+(\S+)$/i)?.[1];
    if (!token) return fail('Sign in to continue.',401);
    const url = Deno.env.get('SUPABASE_URL');
    const secret = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!url || !secret) return fail('Pilot service is not configured.',503);
    const db = createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}});
    const { data:{user},error:authError } = await db.auth.getUser(token);
    if (authError || !user || user.is_anonymous) return fail('Sign in with a registered account.',401);
    const allowed = (Deno.env.get('ADMIN_EMAILS') || '').split(',').map(s=>s.trim().toLowerCase()).filter(Boolean);
    const admin = Boolean(user.email_confirmed_at && user.email && allowed.includes(user.email.toLowerCase()));
    const enabled = Deno.env.get('SOMA_TEACHER_PILOT_ENABLED') === 'true';
    if (Number(req.headers.get('content-length') || 0)>16000) return fail('Request is too large.',413);
    const raw = await req.text();
    if (raw.length>16000) return fail('Request is too large.',413);
    let body: Record<string,unknown>;
    try { body = JSON.parse(raw); } catch { return fail('Invalid JSON.'); }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return fail('Invalid request.');
    const action = body.action;
    if (typeof action !== 'string') return fail('Action required.');
    const adminActions = ['admin-list','create','overview','invite','close','revoke','purge'];
    const teacherActions = ['my-memberships','consent','share','withdraw'];
    if (!adminActions.includes(action) && !teacherActions.includes(action)) return fail('Unknown action.');
    if (adminActions.includes(action) && !admin) return fail('Coordinator access required.',403);
    if (['create','invite','consent','share'].includes(action) && !enabled) return fail('Pilot collection is disabled.',503);

    // No admin privileges derive from browser state, profile metadata, or input.
    // Former teachers may still inspect/withdraw their own previous membership.
    if (action === 'consent' || action === 'share') {
      const {data:profile,error} = await db.from('profiles').select('role').eq('id',user.id).maybeSingle();
      if (error) throw error;
      if (profile?.role!=='TEACHER') return fail('A teacher account is required.',403);
    }
    if (action === 'my-memberships') {
      const {data,error} = await db.from('soma_teacher_pilot_members')
        .select('cohort_id,status,consent_at,shared_at,revision,snapshot,cohort:soma_teacher_pilot_cohorts('+cohortFields+')')
        .eq('teacher_id',user.id).order('cohort_id').limit(101);
      if(error) throw error;
      if(data.length>100) return fail('Contact the coordinator to retrieve your memberships.',409);
      return response({enabled,memberships:data});
    }
    if (action === 'admin-list') {
      const {data,error} = await db.from('soma_teacher_pilot_cohorts').select(cohortFields).order('created_at',{ascending:false}).limit(101);
      if(error) throw error;
      return response({enabled,cohorts:data.slice(0,100),hasMore:data.length>100});
    }
    if (action === 'create') {
      const { count, error: countError } = await db.from('soma_teacher_pilot_cohorts').select('id',{count:'exact',head:true});
      if(countError) throw countError;
      if(count===null || count>=100) return fail('Pilot cohort capacity reached. Purge closed cohorts after the agreed retention period.',409);
      const title=cleanLabel(body.title,100),institution=cleanLabel(body.institution,120);
      if(!title || !institution) return fail('Enter a cohort title and institution name.');
      const {data,error} = await db.from('soma_teacher_pilot_cohorts').insert({title,institution}).select(cohortFields).single();
      if(error) throw error;
      return response({cohort:data});
    }
    if(!isUuid(body.cohortId)) return fail('Valid cohort required.');
    const cohortId=body.cohortId;
    if(action==='overview') {
      const {data:cohort,error:ce}=await db.from('soma_teacher_pilot_cohorts').select(cohortFields).eq('id',cohortId).maybeSingle();
      if(ce) throw ce;
      if(!cohort) return fail('Cohort not found.',404);
      const {data:members,error}=await db.from('soma_teacher_pilot_members').select('teacher_id,status,snapshot').eq('cohort_id',cohortId).order('teacher_id').limit(101);
      if(error) throw error;
      if(members.length>100) return fail('Cohort exceeds the supported pilot size.',409);
      const rows=members as {teacher_id:string;status:PilotStatus;snapshot:unknown}[];
      return response({overview:{cohort,members:rows.map(({teacher_id,status})=>({teacher_id,status})),summary:summarisePilot(rows)}});
    }

    // Teacher identity is always the verified JWT's user ID; no supplied ID is used.
    let teacherId:string|null=user.id;
    if(action==='invite' || action==='revoke') {
      if(!isUuid(body.teacherId)) return fail('Enter the teacher account UUID.');
      teacherId=body.teacherId;
      if(action==='invite') {
        const {data:p,error}=await db.from('profiles').select('role').eq('id',teacherId).maybeSingle();
        if(error) throw error;
        if(p?.role!=='TEACHER') return fail('No eligible teacher account matches that UUID.',404);
      }
    } else if (action==='close' || action==='purge') teacherId=null;
    if (action==='consent' && body.consentVersion!==PILOT_CONSENT_VERSION) return fail('Review the current consent notice.');
    const snapshot=action==='share'?parsePilotSnapshot(body.snapshot):null;
    if(action==='share' && (!snapshot || !isRevision(body.revision))) return fail('Invalid progress snapshot or version.');
    const {data:result,error}=await db.rpc('soma_teacher_pilot_transition',{
      p_cohort:cohortId,p_teacher:teacherId,p_action:action,
      p_revision:action==='share'?body.revision:null,p_snapshot:snapshot
    });
    if(error) throw error;
    if(result==='ok') return response({ok:true});
    if(result==='not_found') return fail('Membership or cohort not found.',404);
    const messages:Record<string,string> = {
      stale:'Progress changed. Refresh your membership before sharing again.',
      closed:'This cohort is closed.', closed_required:'Close the cohort before purging it.',
      already_invited:'This account already has a membership record.',capacity:'This cohort has reached 100 memberships.',
      not_permitted:'This action is not permitted for your membership status.',invalid:'Invalid snapshot.',
    };
    return fail(messages[String(result)] || 'Action could not be completed.',409);
  } catch {
    // Never log raw request bodies, snapshots, tokens or teacher identifiers.
    return fail('Pilot service unavailable. Contact the pilot coordinator.',503);
  }
});
