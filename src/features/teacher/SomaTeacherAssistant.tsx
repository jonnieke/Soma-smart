import React, { useState } from 'react';
import { BookOpenCheck, ExternalLink, ShieldCheck, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { assertPlanLimit, recordPlanUsage } from '../../services/planLimitService';

type Mode = 'practice' | 'grounded';
type Task = 'understand' | 'prepare' | 'adapt' | 'reflect';
interface Evidence {
  id: string; subjectId: string; strand: string; subStrand: string; summary: string; documentUrl: string; edition: string; page: number;
}
interface Answer {
  answer: { sourceId: string; overview: string; actions: string[]; checks: string[] };
  evidence: Evidence | null;
  mode: Mode;
}
const tasks: { id: Task; label: string }[] = [
  { id: 'understand', label: 'Understand learning outcomes' },
  { id: 'prepare', label: 'Prepare practical learning experiences' },
  { id: 'adapt', label: 'Adapt for limited resources and inclusion' },
  { id: 'reflect', label: 'Reflect on learner understanding' },
];
const button = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500';
const input = 'mt-2 w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm text-slate-900 focus:ring-2 focus:ring-emerald-500';

async function requestTeacher<T>(payload: object): Promise<T> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error('Please sign in to Soma AI with your teacher account.');
  const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/gemini-proxy`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify({ somaTeacher: payload }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = typeof data.error === 'string' ? data.error : typeof data.error?.message === 'string' ? data.error.message : 'Soma Teacher is temporarily unavailable.';
    throw new Error(message);
  }
  return data as T;
}

export function SomaTeacherAssistant({ subjectId, subjectName }: { subjectId: string; subjectName: string }) {
  const [mode, setMode] = useState<Mode>('practice');
  const [task, setTask] = useState<Task>('understand');
  const [context, setContext] = useState('');
  const [sources, setSources] = useState<Evidence[]>([]);
  const [outcomeId, setOutcomeId] = useState('');
  const [sourcesLoaded, setSourcesLoaded] = useState(false);
  const [busy, setBusy] = useState<'sources' | 'answer' | null>(null);
  const [error, setError] = useState('');
  const [result, setResult] = useState<Answer | null>(null);
  const selected = sources.find(s => s.id === outcomeId);

  async function loadSources() {
    setBusy('sources'); setError(''); setResult(null); setSources([]); setOutcomeId(''); setSourcesLoaded(false);
    try {
      const data = await requestTeacher<{ sources: Evidence[]; status: string }>({ action: 'sources', subjectId });
      if (!Array.isArray(data.sources)) throw new Error('Curriculum source list is not available. Contact your administrator.');
      setSources(data.sources.filter(source => source.subjectId === subjectId));
      setSourcesLoaded(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to check curriculum sources.');
    } finally { setBusy(null); }
  }

  async function generate() {
    setBusy('answer'); setError(''); setResult(null);
    try {
      assertPlanLimit('teacher_ai');
      const data = await requestTeacher<Answer>({ action: 'ask', mode, subjectId, task, outcomeId, context });
      if (!data.answer || data.mode !== mode || !Array.isArray(data.answer.actions) || !Array.isArray(data.answer.checks) ||
          (mode === 'grounded' && (data.evidence?.id !== outcomeId || data.evidence?.subjectId !== subjectId || data.answer.sourceId !== outcomeId)) ||
          (mode === 'practice' && (data.evidence !== null || data.answer.sourceId !== 'practice'))) {
        throw new Error('The assistant response could not be validated.');
      }
      recordPlanUsage('teacher_ai');
      setResult(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to prepare guidance.');
    } finally { setBusy(null); }
  }

  return <section className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm sm:p-6" aria-labelledby="teacher-assistant-heading">
    <div className="flex items-start gap-3">
      <div className="rounded-xl bg-emerald-100 p-3 text-emerald-800"><Sparkles className="h-6 w-6" /></div>
      <div>
        <h2 id="teacher-assistant-heading" className="text-xl font-bold text-slate-900">Soma Teacher AI assistant</h2>
        <p className="mt-1 text-sm leading-relaxed text-slate-600">Prepare for teaching {subjectName} with guidance that distinguishes teaching suggestions from verified curriculum information.</p>
      </div>
    </div>
    <fieldset disabled={busy !== null} className="mt-5">
      <legend className="text-sm font-bold text-slate-800">Choose assistance mode</legend>
      <div className="mt-2 grid gap-3 sm:grid-cols-2">
        {([
          { id: 'practice', name: 'General teaching practice', detail: 'Practical pedagogy without claims about official curriculum requirements.' },
          { id: 'grounded', name: 'Verified curriculum guidance', detail: 'Explain an independently reviewed outcome from an authorised source, where available to your pilot account.' },
        ] as const).map(option => <label key={option.id} className={'flex cursor-pointer items-start gap-3 rounded-xl border p-4 ' + (mode === option.id ? 'border-emerald-500 bg-emerald-50' : 'border-slate-200')}>
          <input type="radio" name={`soma-teacher-mode-${subjectId}`} checked={mode === option.id} onChange={() => { setMode(option.id); setResult(null); setError(''); }} className="mt-1 h-4 w-4 accent-emerald-700" />
          <span><span className="block text-sm font-bold text-slate-900">{option.name}</span><span className="mt-1 block text-sm leading-relaxed text-slate-600">{option.detail}</span></span>
        </label>)}
      </div>
    </fieldset>

    {mode === 'grounded' && <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
      <button type="button" onClick={loadSources} disabled={busy !== null} className={button + ' border border-slate-300 bg-white text-slate-800 hover:bg-slate-100'}><BookOpenCheck className="h-4 w-4" /> {busy === 'sources' ? 'Checking…' : sourcesLoaded ? 'Refresh reviewed outcomes' : 'Check reviewed outcomes'}</button>
      {sourcesLoaded && !sources.length && <div role="status" className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
        No authorised, independently verified outcomes are available for this subject and pilot account. Use general teaching practice or visit <Link to="/teacher/curriculum-review" className="font-bold underline">curriculum review</Link>.
      </div>}
      {sources.length > 0 && <>
        <label className="mt-3 block text-sm font-semibold text-slate-700">Reviewed learning outcome
          <select disabled={busy !== null} value={outcomeId} onChange={event => { setOutcomeId(event.target.value); setResult(null); }} className={input}>
            <option value="">Select one reviewed outcome</option>
            {sources.map(source => <option key={source.id} value={source.id}>{source.subStrand}: {source.summary.slice(0, 100)} (p. {source.page})</option>)}
          </select>
        </label>
        {selected && <p className="mt-2 text-sm leading-relaxed text-slate-700">{selected.summary} <span className="font-semibold">({selected.edition}, p. {selected.page})</span></p>}
      </>}
    </div>}

    <div className="mt-4 grid gap-4 sm:grid-cols-2">
      <label className="block text-sm font-semibold text-slate-700">What would you like help with?
        <select disabled={busy !== null} value={task} onChange={event => { setTask(event.target.value as Task); setResult(null); }} className={input}>
          {tasks.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
      </label>
      <label className="block text-sm font-semibold text-slate-700">Teaching context (optional)
        <textarea disabled={busy !== null} maxLength={600} rows={3} value={context} onChange={event => { setContext(event.target.value); setResult(null); }} className={input} placeholder="e.g. Limited equipment or a large class. Do not enter learner names or personal information." />
      </label>
    </div>
    <p className="mt-3 text-xs leading-relaxed text-slate-500">Your question and the selected authorised outcome summary, where applicable, are sent to the existing AI service. Do not paste restricted documents or personal learner data. Guidance is a draft for teacher review.</p>
    <button type="button" onClick={generate} disabled={busy !== null || (mode === 'grounded' && !selected)} className={button + ' mt-4 bg-emerald-700 text-white hover:bg-emerald-800'}><Sparkles className="h-4 w-4" /> {busy === 'answer' ? 'Preparing guidance…' : 'Prepare guidance'}</button>
    {error && <p role="alert" className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{error}</p>}
    {result && <article className="mt-5 space-y-4 rounded-xl border border-slate-200 p-4" aria-live="polite">
      <div className="flex items-center gap-2 text-sm font-bold text-emerald-800"><ShieldCheck className="h-5 w-5" /> {result.evidence ? 'Source-grounded AI draft' : 'General teaching practice — not curriculum-specific'}</div>
      {result.evidence && <div className="rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
        <p className="font-bold">Reviewed source summary — {result.evidence.strand} / {result.evidence.subStrand}</p>
        <p className="mt-1">{result.evidence.summary}</p>
        <a href={result.evidence.documentUrl} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 font-bold text-emerald-800 underline">{result.evidence.edition}, page {result.evidence.page} <ExternalLink className="h-4 w-4" /></a>
      </div>}
      <div><h3 className="font-bold text-slate-900">Teaching guidance</h3><p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-slate-700">{result.answer.overview}</p></div>
      <div><h3 className="font-bold text-slate-900">Suggested next steps</h3><ul className="mt-1 list-disc space-y-2 pl-5 text-sm leading-relaxed text-slate-700">{result.answer.actions.map((item, i) => <li key={i}>{item}</li>)}</ul></div>
      <div><h3 className="font-bold text-slate-900">Check before teaching</h3><ul className="mt-1 list-disc space-y-2 pl-5 text-sm leading-relaxed text-slate-700">{result.answer.checks.map((item, i) => <li key={i}>{item}</li>)}</ul></div>
      <p className="text-xs text-slate-500">This is AI-generated professional support, not official KICD guidance, an assessment, or a learner-ready resource. Confirm against the original design and the requirements of your school.</p>
    </article>}
  </section>;
}
