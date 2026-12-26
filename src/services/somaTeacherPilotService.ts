import { supabase } from '../lib/supabase';
import type { PilotCohort, PilotMembership, PilotOverview, PilotSnapshot } from '../../supabase/functions/_shared/somaTeacherPilot';

async function request<T>(body: Record<string,unknown>, account?: string): Promise<T> {
  const {data:{session},error:sessionError}=await supabase.auth.getSession();
  if(sessionError || !session || (account && session.user.id!==account)) throw new Error('Sign in with the intended account.');
  const {data,error}=await supabase.functions.invoke<T>('soma-teacher-pilot',{
    body, headers:{Authorization:'Bearer '+session.access_token}
  });
  if(error) {
    let message='Pilot service unavailable. Check with the coordinator or try again.';
    // Supabase FunctionsHttpError exposes the original response; no raw dumps.
    try {
      const context=(error as {context?:Response}).context;
      if(context instanceof Response) {
        const payload=await context.json();
        if(typeof payload?.error==='string' && payload.error.length<=250) message=payload.error;
      }
    } catch { /* Keep the safe fallback. */ }
    throw new Error(message);
  }
  if(!data) throw new Error('Pilot service returned no data.');
  return data;
}

export const somaTeacherPilotService = {
  memberships:(account:string)=>request<{enabled:boolean;memberships:PilotMembership[]}>({action:'my-memberships'},account),
  consent:(account:string,cohortId:string,consentVersion:number)=>request<{ok:true}>({action:'consent',cohortId,consentVersion},account),
  share:(account:string,cohortId:string,revision:number,snapshot:PilotSnapshot)=>request<{ok:true}>({action:'share',cohortId,revision,snapshot},account),
  withdraw:(account:string,cohortId:string)=>request<{ok:true}>({action:'withdraw',cohortId},account),
  list:(account:string)=>request<{enabled:boolean;cohorts:PilotCohort[];hasMore:boolean}>({action:'admin-list'},account),
  create:(account:string,title:string,institution:string)=>request<{cohort:PilotCohort}>({action:'create',title,institution},account),
  overview:(account:string,cohortId:string)=>request<{overview:PilotOverview}>({action:'overview',cohortId},account),
  invite:(account:string,cohortId:string,teacherId:string)=>request<{ok:true}>({action:'invite',cohortId,teacherId},account),
  revoke:(account:string,cohortId:string,teacherId:string)=>request<{ok:true}>({action:'revoke',cohortId,teacherId},account),
  close:(account:string,cohortId:string)=>request<{ok:true}>({action:'close',cohortId},account),
  purge:(account:string,cohortId:string)=>request<{ok:true}>({action:'purge',cohortId},account),
};
