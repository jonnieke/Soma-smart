import React, { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { somaTeacherPilotService as api } from '../../services/somaTeacherPilotService';
import { buildPilotReport, type DevelopmentState } from './somaTeacherDevelopment';
import { CHALLENGE_CATEGORIES } from './somaTeacherDevelopmentCurriculum';
import { parsePilotSnapshot, PILOT_CONSENT_VERSION, type PilotMembership, type PilotSnapshot } from '../../../supabase/functions/_shared/somaTeacherPilot';

const card='rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900';
const btn='rounded-xl px-4 py-2.5 text-sm font-semibold border border-slate-300 dark:border-slate-600 disabled:opacity-50';
const primary=btn+' border-emerald-700 bg-emerald-700 text-white';
const heading='font-bold text-slate-900 dark:text-white';
const muted='text-sm text-slate-600 dark:text-slate-300';

export function snapshotFromDevelopment(state:DevelopmentState):PilotSnapshot|null {
  const report=buildPilotReport(state);
  return parsePilotSnapshot({
    version:1, baselineCorrect:report.baselineCorrect, followUpCorrect:report.followUpCorrect,
    completedModules:report.completedModules, challenges:report.challenges,
  });
}
export function SomaTeacherPilotPanel({account,state}:{account:string;state:DevelopmentState}) {
  const [memberships,setMemberships]=useState<PilotMembership[]|null>(null);
  const [enabled,setEnabled]=useState(false);
  const [pending,setPending]=useState(false);
  const [notice,setNotice]=useState('');
  const [error,setError]=useState('');
  const [consent,setConsent]=useState<Record<string,boolean>>({});
  const [withdraw,setWithdraw]=useState<string|null>(null);
  const snapshot=snapshotFromDevelopment(state);
  const load=async()=>{
    const result=await api.memberships(account);
    setMemberships(result.memberships);setEnabled(result.enabled);
  };
  async function run(task:()=>Promise<unknown>,success?:string) {
    setPending(true);setError('');setNotice('');
    try {
      await task();
      if(success) {setNotice(success);setWithdraw(null);await load();}
    } catch(e) {setError(e instanceof Error?e.message:'Unable to complete action.');}
    finally {setPending(false);}
  }
  return <section className={card+' space-y-4'} aria-labelledby="institutional-pilot">
    <div><h2 id="institutional-pilot" className={heading+' text-xl flex items-center gap-2'}><ShieldCheck className="h-5 w-5 text-emerald-600"/> Institutional pilot</h2>
      <p className={muted+' mt-1'}>If your school is taking part, check for an invitation from the Soma Teacher coordinator. Joining is voluntary and does not affect your access to professional learning.</p></div>
    <div className="rounded-xl bg-slate-50 dark:bg-slate-800 p-3"><p className={muted}>Your account ID — share privately with the coordinator only if you want to be invited.</p><code className="block mt-1 text-xs break-all select-all">{account}</code></div>
    <button type="button" onClick={()=>void run(load)} disabled={pending} className={btn}>{memberships===null?'Check my pilot invitations':'Refresh my pilot invitations'}</button>
    {error&&<p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error}</p>}
    {notice&&<p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">{notice}</p>}
    {pending&&<p role="status" className={muted}>Working…</p>}
    {memberships!==null&&<div className="space-y-4">
      {!enabled&&<p className={muted}>New enrolment and progress sharing are currently disabled. Existing members can still withdraw.</p>}
      {memberships.length===0&&<p className={muted}>No invitation found for this account.</p>}
      {memberships.map(m=><article key={m.cohort_id} className="border border-slate-200 dark:border-slate-700 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className={heading}>{m.cohort.title}</h3><p className={muted}>{m.cohort.institution}</p></div><span className="rounded-full bg-slate-100 dark:bg-slate-800 px-3 py-1 text-xs font-semibold capitalize">{m.status} · {m.cohort.status}</span></div>
        {m.status==='invited'&&m.cohort.status==='open'&&enabled&&<>
          <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950 p-3 text-sm text-slate-800 dark:text-slate-100 leading-relaxed">
            <h4 className="font-bold">What joining means</h4>
            <p className="mt-1">Soma stores your account ID, cohort, consent and any snapshot you explicitly share. A coordinator can manage membership and review aggregate readiness results and challenge categories. There are no learner records, raw quiz answers, or automatic uploads. Practice scores are self-reported, not certification. Coordinators may share aggregate reports with KICD for discussion; such reports already exported cannot be recalled. You can withdraw, which removes your stored snapshot from future reports, even after a cohort closes. Ask the coordinator about the pilot retention schedule before joining.</p>
          </div>
          <label className="flex gap-2 items-start text-sm"><input type="checkbox" className="mt-1" checked={!!consent[m.cohort_id]} onChange={e=>setConsent(p=>({...p,[m.cohort_id]:e.target.checked}))}/>I understand and voluntarily agree to join this pilot.</label>
          <button type="button" disabled={pending||!consent[m.cohort_id]} className={primary} onClick={()=>void run(()=>api.consent(account,m.cohort_id,PILOT_CONSENT_VERSION),'You joined the pilot. Nothing has been shared yet.')}>Join pilot</button>
        </>}
        {m.status==='active'&&<>
          <p className={muted}>{m.shared_at?'Last snapshot shared: '+new Date(m.shared_at).toLocaleString():'You have not shared a progress snapshot.'} Your learning records remain on this device; changes are not automatically uploaded.</p>
          {m.snapshot&&<p className={muted}>Last shared: baseline {m.snapshot.baselineCorrect??'not taken'}/6 · {m.snapshot.completedModules.length}/6 modules · follow-up {m.snapshot.followUpCorrect??'not taken'}/6.</p>}
          {m.cohort.status==='open'&&enabled&&<>
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800 p-3 text-sm">
              <h4 className={heading}>Current snapshot to share</h4>
              {snapshot?<><p className="mt-1">Baseline: {snapshot.baselineCorrect===null?'not taken':snapshot.baselineCorrect+'/6'} · Completed modules: {snapshot.completedModules.length}/6 · Follow-up: {snapshot.followUpCorrect===null?'not taken':snapshot.followUpCorrect+'/6'}</p>
              <p className={muted+' mt-1'}>Challenges: {CHALLENGE_CATEGORIES.filter(c=>snapshot.challenges.includes(c.id)).map(c=>c.label).join(', ')||'None selected'}</p></>:<p className={muted}>Complete your baseline or choose a challenge to prepare a snapshot.</p>}
              <p className={muted+' mt-2'}>Sharing replaces your previous pilot snapshot with the progress shown here. Review it if you switched devices or reset your learning journey.</p>
            </div>
            <button type="button" disabled={pending||!snapshot} className={primary} onClick={()=>snapshot&&void run(()=>api.share(account,m.cohort_id,m.revision,snapshot),'Progress snapshot shared successfully.')}>Share this progress snapshot</button>
          </>}
        </>}
        {(m.status==='active'||m.status==='invited')&&(withdraw===m.cohort_id?<div className="flex flex-wrap gap-2 items-center"><p className={muted}>Remove your stored pilot snapshot and end participation?</p><button type="button" disabled={pending} className={btn} onClick={()=>setWithdraw(null)}>Cancel</button><button type="button" disabled={pending} className={btn+' text-rose-700 dark:text-rose-300'} onClick={()=>void run(()=>api.withdraw(account,m.cohort_id),'You withdrew. Your stored pilot snapshot has been cleared.')}>Confirm withdrawal</button></div>:<button type="button" disabled={pending} className={btn+' text-rose-700 dark:text-rose-300'} onClick={()=>setWithdraw(m.cohort_id)}>{m.status==='invited'?'Decline invitation':'Withdraw from pilot'}</button>)}
        {(m.status==='withdrawn'||m.status==='revoked')&&<p className={muted}>Participation ended. No further snapshot sharing is allowed for this membership.</p>}
      </article>)}
    </div>}
  </section>;
}
