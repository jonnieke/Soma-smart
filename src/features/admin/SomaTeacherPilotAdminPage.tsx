import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Lock, School, Users, ClipboardCheck } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { somaTeacherPilotService as api } from '../../services/somaTeacherPilotService';
import { DEVELOPMENT_MODULES, CHALLENGE_CATEGORIES } from '../teacher/somaTeacherDevelopmentCurriculum';
import { isUuid, PILOT_MIN_GROUP, type PilotCohort, type PilotOverview } from '../../../supabase/functions/_shared/somaTeacherPilot';

const section='rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900 p-5 shadow-sm';
const heading='font-bold text-slate-900 dark:text-white';
const muted='text-sm text-slate-600 dark:text-slate-300';
const input='w-full rounded-xl border border-slate-300 bg-white dark:bg-slate-800 dark:border-slate-600 px-3 py-2.5 text-sm';
const btn='inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2.5 text-sm font-semibold disabled:opacity-50';
const primary=btn+' bg-emerald-700 border-emerald-700 text-white';
const danger=btn+' text-rose-700 dark:text-rose-300';
const fmt=(v:number|null,suffix='')=>v===null?'Suppressed':String(v)+suffix;

export function formatPilotEvidence(overview:PilotOverview):string {
  const s=overview.summary;
  return [
    'SOMA TEACHER — Grade 10 implementation pilot evidence',
    'Prepared '+new Date().toISOString().slice(0,10),
    'Cohort-level summary; school name, account identifiers and individual scores omitted.',
    'Cohort status: '+overview.cohort.status,
    '',
    'Participation',
    'Invitation records: '+overview.members.length,
    'Currently invited: '+s.invited+' | Consented: '+s.active+' | Withdrawn: '+s.withdrawn+' | Revoked: '+s.revoked,
    'Consenting teachers who shared a snapshot: '+s.shared,
    'Paired baseline and follow-up snapshots: '+s.pairedCount,
    '',
    'Paired readiness check results (same accounts, six scenarios each)',
    'Baseline mean: '+fmt(s.baselinePercent,'%'),
    'Follow-up mean: '+fmt(s.followUpPercent,'%'),
    'Different scenario sets; descriptive self-directed practice results, not evidence of causal impact.',
    '',
    'Professional learning — completed module checks',
    'All six checks completed: '+fmt(s.completedAll),
    ...s.modules.map(m=>(DEVELOPMENT_MODULES.find(x=>x.id===m.id)?.title||m.id)+': '+fmt(m.count)),
    '',
    'Implementation challenges — teachers selecting each category',
    ...s.challenges.map(c=>(CHALLENGE_CATEGORIES.find(x=>x.id===c.id)?.label||c.id)+': '+fmt(c.count)),
    '',
    'Interpretation and privacy',
    'One latest voluntary snapshot per enrolled account in this cohort. Excludes withdrawn and revoked members. Scores are device-reported and not independently verified.',
    'Paired means require at least '+PILOT_MIN_GROUP+' paired snapshots. Module and challenge counts are suppressed if fewer than five shared snapshots, or either the count or its complement is below three.',
    'A small, invitation-only pilot is not representative of national implementation. No individual learner data, official accreditation, KICD endorsement, measured productivity improvement, or proof of classroom competence is implied.',
    'Suggested discussion: which teacher-support areas should be prioritised, which authorised curriculum references are needed, and how could preparation time and classroom implementation be measured in a future evaluation?',
    'Review this draft and the pilot agreement before sharing externally; exported reports cannot be recalled.',
  ].join('\n');
}
function downloadEvidence(overview:PilotOverview) {
  const url=URL.createObjectURL(new Blob([formatPilotEvidence(overview)],{type:'text/plain;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download='soma-teacher-pilot-evidence.txt';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}

export function CoordinatorWorkspace({account}:{account:string}) {
  const [cohorts,setCohorts]=useState<PilotCohort[]>([]);
  const [overview,setOverview]=useState<PilotOverview|null>(null);
  const [enabled,setEnabled]=useState(false);
  const [loaded,setLoaded]=useState(false);
  const [hasMore,setHasMore]=useState(false);
  const [pending,setPending]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [title,setTitle]=useState('');
  const [institution,setInstitution]=useState('');
  const [teacherId,setTeacherId]=useState('');
  const [confirm,setConfirm]=useState<{action:'close'|'purge'|'revoke';teacherId?:string}|null>(null);
  useEffect(()=>{if(confirm)document.getElementById('pilot-action-confirmation')?.scrollIntoView?.({block:'center',behavior:'smooth'});},[confirm]);
  async function list() {
    const result=await api.list(account);setCohorts(result.cohorts);setEnabled(result.enabled);setHasMore(result.hasMore);setLoaded(true);
  }
  async function select(id:string) {
    const result=await api.overview(account,id);setOverview(result.overview);setConfirm(null);
  }
  async function run(task:()=>Promise<void>,success?:string) {
    setPending(true);setError('');setNotice('');
    try {await task();if(success)setNotice(success);}
    catch(e){setError(e instanceof Error?e.message:'Unable to complete action.');}
    finally{setPending(false);}
  }
  const cohort=overview?.cohort;
  const summary=overview?.summary;
  return <main className="mx-auto max-w-7xl px-4 py-7 sm:px-6 space-y-6">
    <Link to="/admin" className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">← Admin dashboard</Link>
    <header className="rounded-3xl bg-gradient-to-br from-emerald-950 to-emerald-800 p-7 text-white">
      <div className="flex items-center gap-2 text-emerald-200 text-sm font-bold"><School className="h-5 w-5"/> Soma Teacher</div>
      <h1 className="text-3xl font-bold mt-3">Institutional pilot management</h1>
      <p className="mt-2 max-w-3xl text-emerald-50">Coordinate participating schools, invite teacher accounts, and review voluntary professional-learning evidence. This workspace is for the authorised Soma pilot coordinator, not a KICD approval dashboard.</p>
    </header>
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" className={primary} disabled={pending} onClick={()=>void run(async()=>{await list();if(cohort)await select(cohort.id);})}>{loaded?'Refresh pilot data':'Load pilot cohorts'}</button>
      {loaded&&<span className={muted}>{enabled?'New participation enabled':'Collection disabled — review and withdrawal remain available'}</span>}
      {pending&&<span role="status" className={muted}>Working…</span>}
    </div>
    {error&&<p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800 dark:bg-rose-950 dark:text-rose-200">{error}</p>}
    {notice&&<p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">{notice}</p>}
    {loaded&&<div className="grid gap-5 lg:grid-cols-[minmax(260px,1fr)_minmax(0,2fr)] items-start">
      <aside className="space-y-5">
        <section className={section+' space-y-3'}>
          <h2 className={heading+' text-lg'}>Pilot cohorts</h2>
          {cohorts.length===0&&<p className={muted}>No cohorts created yet.</p>}
          {hasMore&&<p role="status" className={muted}>Showing the latest 100 cohorts. Review closed cohorts and their retention schedule before purging to make room for additional records.</p>}
          {cohorts.map(c=><button key={c.id} type="button" disabled={pending} aria-pressed={cohort?.id===c.id} onClick={()=>void run(async()=>{setOverview(null);await select(c.id);})} className={'w-full rounded-xl border p-3 text-left '+(cohort?.id===c.id?'border-emerald-500 bg-emerald-50 dark:bg-emerald-950':'border-slate-200 dark:border-slate-700')}>
            <span className={heading+' text-sm block'}>{c.title}</span><span className={muted+' block'}>{c.institution} · {c.status}</span>
          </button>)}
        </section>
        <form className={section+' space-y-3'} onSubmit={e=>{e.preventDefault();void run(async()=>{const r=await api.create(account,title.trim(),institution.trim());setTitle('');setInstitution('');await list();await select(r.cohort.id);},'Cohort created. Invite eligible teachers after institutional agreement.');}}>
          <h2 className={heading+' text-lg'}>Create a cohort</h2>
          <label className="block text-sm font-medium">Cohort title<input className={input+' mt-1'} required maxLength={100} value={title} onChange={e=>setTitle(e.target.value)} placeholder="Grade 10 readiness pilot"/></label>
          <label className="block text-sm font-medium">School / institution<input className={input+' mt-1'} required maxLength={120} value={institution} onChange={e=>setInstitution(e.target.value)} placeholder="Participating institution"/></label>
          <p className={muted}>Use the institution name only, not staff or learner details. Confirm participation with the school first.</p>
          <button type="submit" className={primary} disabled={!enabled||pending||cohorts.length>=100||!title.trim()||!institution.trim()}>Create cohort</button>
        </form>
      </aside>
      {overview&&cohort&&summary?<div className="space-y-5 min-w-0">
        <section className={section+' space-y-3'}>
          <div className="flex flex-wrap justify-between gap-3"><div><h2 className={heading+' text-xl'}>{cohort.title}</h2><p className={muted}>{cohort.institution} · {cohort.status}</p></div><button type="button" className={btn} disabled={pending} onClick={()=>void run(async()=>{const latest=await api.overview(account,cohort.id);setOverview(latest.overview);downloadEvidence(latest.overview);},'Evidence draft exported using the latest server snapshot.')}><Download className="h-4 w-4"/> Export evidence draft</button></div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[['Invitation records',overview.members.length],['Consented',summary.active],['Shared snapshot',summary.shared],['Paired checks',summary.pairedCount]].map(([label,value])=><div key={label} className="rounded-xl bg-slate-50 dark:bg-slate-800 p-3"><p className={muted}>{label}</p><strong className={heading+' text-2xl'}>{value}</strong></div>)}
          </div>
          <p className={muted}>Awaiting invitation response: {summary.invited} · Withdrawn: {summary.withdrawn} · Revoked: {summary.revoked}</p>
        </section>
        <section className={section+' space-y-3'}>
          <h2 className={heading+' text-lg flex items-center gap-2'}><Users className="h-5 w-5 text-emerald-600"/> Teacher enrolment</h2>
          {cohort.status==='open'&&<form className="space-y-2" onSubmit={e=>{e.preventDefault();void run(async()=>{await api.invite(account,cohort.id,teacherId.trim());setTeacherId('');await select(cohort.id);},'Invitation recorded. The teacher must consent in their own professional-development workspace.');}}>
            <label className="block text-sm font-medium">Teacher account ID<input className={input+' mt-1'} value={teacherId} onChange={e=>setTeacherId(e.target.value)} placeholder="Teacher account UUID"/></label>
            <p className={muted}>The teacher can find their account ID in Professional development → Pilot insights. Invite only an agreed participant. No email is sent by this action.</p>
            <button type="submit" className={primary} disabled={pending||!enabled||!isUuid(teacherId.trim())}>Invite teacher</button>
          </form>}
          {overview.members.length===0?<p className={muted}>No teachers invited.</p>:<div className="divide-y divide-slate-200 dark:divide-slate-700">
            {overview.members.map(m=><div key={m.teacher_id} className="flex flex-wrap items-center justify-between gap-2 py-3"><div className="min-w-0"><code className="text-xs break-all">{m.teacher_id}</code><p className={muted+' capitalize'}>{m.status}</p></div>{(m.status==='invited'||m.status==='active')&&<button type="button" className={danger} disabled={pending} onClick={()=>setConfirm({action:'revoke',teacherId:m.teacher_id})}>Revoke access</button>}</div>)}
          </div>}
          <p className={muted}>Coordinator access is limited to participant IDs and membership status here; individual results are not shown.</p>
        </section>
        <section className={section+' space-y-4'}>
          <h2 className={heading+' text-lg flex items-center gap-2'}><ClipboardCheck className="h-5 w-5 text-emerald-600"/> Readiness and implementation evidence</h2>
          <p className={muted}>One latest voluntary snapshot per consenting account. Paired diagnostic averages use only accounts with both checks, and are suppressed for fewer than {PILOT_MIN_GROUP} pairs. Scores are not independent competency measures.</p>
          <div className="grid grid-cols-2 gap-3">
            {[['Baseline mean',summary.baselinePercent],['Follow-up mean',summary.followUpPercent]].map(([label,value])=><div key={String(label)} className="rounded-xl bg-emerald-50 dark:bg-emerald-950 p-4"><p className={muted}>{label}</p><p className={heading+' text-xl'}>{fmt(value as number|null,'%')}</p></div>)}
          </div>
          <h3 className={heading}>Module checks completed</h3><p className={muted}>All six completed: {fmt(summary.completedAll)}</p>
          <ul className="space-y-2">{summary.modules.map(m=><li key={m.id} className="flex justify-between gap-3 text-sm"><span>{DEVELOPMENT_MODULES.find(x=>x.id===m.id)?.title||m.id}</span><strong>{fmt(m.count)}</strong></li>)}</ul>
          <h3 className={heading}>Implementation challenges</h3>
          <ul className="space-y-2">{summary.challenges.map(c=><li key={c.id} className="flex justify-between gap-3 text-sm"><span>{CHALLENGE_CATEGORIES.find(x=>x.id===c.id)?.label||c.id}</span><strong>{fmt(c.count)}</strong></li>)}</ul>
          <p className={muted}>Small groups and rare counts (including small complements) are suppressed to reduce disclosure. These descriptive results do not measure time saved, classroom outcomes, or national readiness.</p>
        </section>
        <section className={section+' space-y-3'}>
          <h2 className={heading+' flex items-center gap-2'}><Lock className="h-4 w-4"/> Close and retain data responsibly</h2>
          <p className={muted}>Close a cohort to stop joining and sharing. Teachers can still withdraw. Purge a closed cohort at the end of the agreed retention period; this removes its server-side enrolment and reporting records. Previously exported files are not recalled.</p>
          {cohort.status==='open'?<button type="button" className={danger} disabled={pending} onClick={()=>setConfirm({action:'close'})}>Close cohort</button>:<button type="button" className={danger} disabled={pending} onClick={()=>setConfirm({action:'purge'})}>Purge closed cohort</button>}
          {confirm&&<div id="pilot-action-confirmation" role="group" aria-label="Confirm pilot action" className="rounded-xl border border-rose-200 p-4 space-y-3"><p className={muted}>{confirm.action==='revoke'?'Revoke this account’s participation and clear its snapshot?':confirm.action==='close'?'Close this cohort permanently to new submissions?':'Permanently delete the cohort and its enrolment records from the active database?'}</p><div className="flex gap-2"><button type="button" className={btn} disabled={pending} onClick={()=>setConfirm(null)}>Cancel</button><button type="button" className={danger} disabled={pending} onClick={()=>{const action=confirm;void run(async()=>{if(action.action==='revoke'&&action.teacherId)await api.revoke(account,cohort.id,action.teacherId);else if(action.action==='close')await api.close(account,cohort.id);else if(action.action==='purge'){await api.purge(account,cohort.id);setOverview(null);setConfirm(null);await list();return;}await list();await select(cohort.id);},'Pilot record updated.');}}>Confirm {confirm.action}</button></div></div>}
        </section>
      </div>:<section className={section}><p className={muted}>Select a cohort to manage participation and view its aggregate evidence.</p></section>}
    </div>}
  </main>;
}

export default function SomaTeacherPilotAdminPage() {
  const [account,setAccount]=useState<string|null>(null);
  useEffect(()=>{
    let mounted=true;
    const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,session)=>{if(mounted)setAccount(session?.user.id||null);});
    void supabase.auth.getSession().then(({data})=>{if(mounted)setAccount(data.session?.user.id||null);});
    return()=>{mounted=false;subscription.unsubscribe();};
  },[]);
  return account?<CoordinatorWorkspace key={account} account={account}/>:<main className="p-6"><p>Sign in with an authorised coordinator account.</p><Link to="/admin" className="text-emerald-700">Return to admin</Link></main>;
}
