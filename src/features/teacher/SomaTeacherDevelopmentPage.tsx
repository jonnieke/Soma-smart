import React, { useState } from 'react';
import { ArrowRight, BookOpen, CheckCircle2, ClipboardList, Download, GraduationCap, ShieldCheck, Sparkles, Upload } from 'lucide-react';
import { Link } from 'react-router-dom';
import { SomaTeacherPilotPanel } from './SomaTeacherPilotPanel';
import { useApp } from '../../context/AppContext';
import { UserRole } from '../../types';
import { CHALLENGE_CATEGORIES, DEVELOPMENT_MODULES, type DevelopmentModule, type DevelopmentQuestion } from './somaTeacherDevelopmentCurriculum';
import { aggregatePilotReports, buildPilotReport, canTakeFollowUp, completedModules, diagnosticScore, emptyDevelopmentState,
  mergePilotReports, MODULE_COUNT, parsePilotReport, recommendedModules, restoreDevelopmentState, submitDiagnostic,
  submitModuleAttempt, toggleChallenge, type Answers, type DevelopmentState, type DiagnosticStage, type PilotReport } from './somaTeacherDevelopment';

const panel = 'rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6';
const btn = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 disabled:cursor-not-allowed disabled:opacity-50';
const primary = btn + ' bg-emerald-700 text-white hover:bg-emerald-800';
const secondary = btn + ' border border-slate-300 text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-800';
const muted = 'text-sm leading-relaxed text-slate-600 dark:text-slate-300';
const title = 'font-bold text-slate-900 dark:text-white';
const newReportId = () => globalThis.crypto?.randomUUID?.() || `report-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
type StorageMode = 'device' | 'session';
function getInitialState(storageKey?: string): { state: DevelopmentState; mode: StorageMode } {
  const id = newReportId();
  if (!storageKey) return { state: emptyDevelopmentState(id), mode: 'session' };
  try {
    const raw = window.localStorage.getItem(storageKey);
    return { state: raw ? restoreDevelopmentState(JSON.parse(raw), id) : emptyDevelopmentState(id), mode: 'device' };
  } catch { return { state: emptyDevelopmentState(id), mode: 'session' }; }
}
function downloadText(filename: string, text: string, type = 'text/plain;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const anchor = document.createElement('a');
  anchor.href = url; anchor.download = filename;
  document.body.appendChild(anchor); anchor.click(); anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function Question({ question, name, answer, onAnswer, submitted }: {
  question: DevelopmentQuestion; name: string; answer: number | undefined; onAnswer: (value: number) => void; submitted: boolean;
}) {
  return <fieldset className="space-y-2 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
    <legend className={title + ' max-w-full px-1 text-sm leading-relaxed'}>{question.prompt}</legend>
    {question.options.map((option, index) => {
      const correct = submitted && index === question.correct;
      const incorrect = submitted && index === answer && !correct;
      const selected = answer === index;
      return <label key={index} className={'flex items-start gap-3 rounded-lg border p-3 text-sm leading-relaxed ' +
        (correct ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100' :
          incorrect ? 'border-amber-300 bg-amber-50 text-amber-900 dark:bg-amber-950 dark:text-amber-100' :
          selected ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950 dark:text-emerald-100' : 'border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-200')}>
        <input type="radio" name={name} checked={selected} onChange={() => onAnswer(index)} disabled={submitted} className="mt-1 h-4 w-4 shrink-0 accent-emerald-700" />
        <span>{option}{correct && <span className="block text-xs font-bold">Recommended response</span>}</span>
      </label>;
    })}
    {submitted && <p className={muted + ' pt-1'}>{question.explanation}</p>}
  </fieldset>;
}

function Diagnostic({ stage, state, onChange, onContinue }: {
  stage: DiagnosticStage; state: DevelopmentState; onChange: (state: DevelopmentState) => void; onContinue: () => void;
}) {
  const [draft, setDraft] = useState<Answers>({});
  const submitted = state[stage];
  const score = diagnosticScore(submitted, stage);
  const ready = DEVELOPMENT_MODULES.every(m => draft[m.id] !== undefined);
  const locked = stage === 'followUp' && !canTakeFollowUp(state);
  if (locked) return <section className={panel}><h2 className={title + ' text-xl'}>Follow-up readiness check</h2>
    <p className={muted + ' mt-2'}>Complete the baseline and pass all six module checks to unlock the follow-up. The checks measure responses to practice scenarios, not formal professional competence.</p>
    <button type="button" className={primary + ' mt-4'} onClick={onContinue}>Back to learning path <ArrowRight className="h-4 w-4" /></button>
  </section>;
  return <section className={panel + ' space-y-4'}>
    <div>
      <h2 className={title + ' text-xl'}>{stage === 'baseline' ? 'Baseline readiness check' : 'Follow-up readiness check'}</h2>
      <p className={muted + ' mt-1'}>{stage === 'baseline' ? 'Answer six teaching scenarios before starting the modules. Your responses will guide your recommended learning path.' : 'Try six different teaching scenarios after completing the learning path. Compare these with your baseline responses.'}</p>
      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">This is a self-directed practice check, not a formal examination or certification. Each stage is recorded once per learning journey. Unsubmitted answers are not saved.</p>
    </div>
    {submitted && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100">
      <p className="text-lg font-bold">{score} of {MODULE_COUNT} recommended responses</p>
      <p className="mt-1 text-sm">Review the explanations below. {stage === 'baseline' ? 'Start with the recommended modules.' : 'Revisit any areas where your responses differed.'}</p>
      <button type="button" onClick={onContinue} className={primary + ' mt-3'}>Continue learning <ArrowRight className="h-4 w-4" /></button>
    </div>}
    {DEVELOPMENT_MODULES.map(m => <Question key={m.id} question={m[stage]} name={stage + '-' + m.id} answer={submitted ? submitted[m.id] : draft[m.id]} onAnswer={value => setDraft(previous => ({ ...previous, [m.id]: value }))} submitted={Boolean(submitted)} />)}
    {!submitted && <div className="flex flex-wrap items-center justify-between gap-3">
      <span className={muted}>{Object.keys(draft).length} of {MODULE_COUNT} answered</span>
      <button type="button" disabled={!ready} onClick={() => onChange(submitDiagnostic(state, stage, draft))} className={primary}>Submit readiness check</button>
    </div>}
  </section>;
}

function ModuleLesson({ module, state, onChange, onBaseline }: {
  module: DevelopmentModule; state: DevelopmentState; onChange: (state: DevelopmentState) => void; onBaseline: () => void;
}) {
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [practice, setPractice] = useState(false);
  const [submitted, setSubmitted] = useState<number[] | null>(null);
  const previous = state.results[module.id];
  const score = submitted ? module.checks.filter((q, i) => submitted[i] === q.correct).length : null;
  const ready = Boolean(state.baseline) && practice && module.checks.every((_, i) => answers[i] !== undefined);
  return <section className={panel + ' space-y-5'} aria-labelledby="module-lesson-heading">
    <div className="border-b border-slate-200 pb-4 dark:border-slate-700">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">Estimated {module.minutes} min</p>
        {previous?.bestScore === module.checks.length && <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-300"><CheckCircle2 className="h-4 w-4" /> Module check completed</span>}
      </div>
      <h2 id="module-lesson-heading" className={title + ' mt-2 text-xl sm:text-2xl'}>{module.title}</h2>
      <p className={muted + ' mt-2'}>{module.objective}</p>
    </div>
    {module.lesson.map(item => <div key={item.title}><h3 className={title + ' text-base'}>{item.title}</h3><p className={muted + ' mt-1'}>{item.text}</p></div>)}
    <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-900 dark:bg-emerald-950">
      <h3 className="font-bold text-emerald-900 dark:text-emerald-100">Try this in your own preparation</h3>
      <p className="mt-1 text-sm leading-relaxed text-emerald-900 dark:text-emerald-100">{module.practice}</p>
      <label className="mt-3 flex items-start gap-2 text-sm font-semibold text-emerald-900 dark:text-emerald-100">
        <input type="checkbox" checked={practice} onChange={e => setPractice(e.target.checked)} disabled={Boolean(submitted)} className="mt-0.5 h-5 w-5 shrink-0 accent-emerald-700" />
        I have tried or reflected on the practice activity.
      </label>
    </div>
    <div>
      <h3 className={title + ' text-lg'}>Knowledge check</h3>
      <p className={muted + ' mt-1'}>Choose the recommended responses to both scenarios to complete the module. Retry as needed.</p>
      {!state.baseline && <div className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">Read the module now, but record your baseline before submitting knowledge checks.
        <button type="button" className={secondary + ' mt-2 w-full sm:w-auto'} onClick={onBaseline}>Take baseline readiness check</button>
      </div>}
    </div>
    {module.checks.map((question, i) => <Question key={i} question={question} name={module.id + '-check-' + i} answer={submitted ? submitted[i] : answers[i]} onAnswer={value => setAnswers(prev => ({ ...prev, [i]: value }))} submitted={Boolean(submitted)} />)}
    {submitted ? <div role="status" className="rounded-xl bg-slate-50 p-4 dark:bg-slate-800">
      <p className={title}>{score} of {module.checks.length} recommended responses</p>
      <p className={muted + ' mt-1'}>{score === module.checks.length ? 'Module check completed. You can review or move to the next module.' : 'Review the explanations and try again. Your best score is retained.'}</p>
      <button type="button" onClick={() => { setSubmitted(null); setAnswers({}); setPractice(false); }} className={secondary + ' mt-3'}>Try again</button>
    </div> : <button type="button" disabled={!ready} onClick={() => {
      const values = module.checks.map((_, i) => answers[i]);
      onChange(submitModuleAttempt(state, module.id, values, practice)); setSubmitted(values);
    }} className={primary}>Submit module check</button>}
    <Link to="/teacher/grade10-readiness" className={secondary + ' w-full sm:w-auto'}><Sparkles className="h-4 w-4" /> Get AI coaching and prepare a plan <ArrowRight className="h-4 w-4" /></Link>
  </section>;
}

function PilotInsights({ state, onChange }: { state: DevelopmentState; onChange: (state: DevelopmentState) => void }) {
  const [reports, setReports] = useState<PilotReport[]>([]);
  const [importStatus, setImportStatus] = useState('');
  const [importing, setImporting] = useState(false);
  const summary = aggregatePilotReports(reports);
  async function importFiles(files: File[]) {
    if (importing || !files.length) return;
    setImporting(true);
    try {
      const batch = files.slice(0, 50);
      const valid: PilotReport[] = [];
      let invalid = files.length - batch.length;
      for (const file of batch) {
        try {
          if (file.size > 10000) { invalid++; continue; }
          const report = parsePilotReport(JSON.parse(await file.text()));
          if (report) valid.push(report); else invalid++;
        } catch { invalid++; }
      }
      setReports(previous => mergePilotReports(previous, valid));
      setImportStatus(`Read ${valid.length} valid report(s); ${invalid} invalid or over-limit file(s) skipped. Duplicate report IDs keep the highest revision.`);
    } finally { setImporting(false); }
  }
  const exportSummary = () => downloadText('soma-teacher-pilot-summary.txt', [
    'SOMA TEACHER — PILOT LEARNING AND IMPLEMENTATION INSIGHTS',
    'Self-reported, imported device-based records; not verified participant counts or national statistics.',
    `Distinct report IDs: ${summary.count}`, `All modules completed: ${summary.completedAll}`,
    `Paired baseline and follow-up records: ${summary.pairedCount}`,
    `Average baseline (paired only): ${summary.baselinePercent === null ? 'Not available' : summary.baselinePercent + '%'}`,
    `Average follow-up (paired only): ${summary.followUpPercent === null ? 'Not available' : summary.followUpPercent + '%'}`,
    '', 'TRAINING MODULE CHECKS COMPLETED', ...summary.modules.map(m => `${m.title}: ${m.count}/${summary.count}`),
    '', 'CHALLENGES REPORTED (MULTIPLE SELECTIONS)', ...summary.challenges.map(c => `${c.label}: ${c.count}/${summary.count}`),
    '', 'Pilot feedback only. Scores do not establish teacher competence, accreditation, or causal impact. One teacher can create multiple report IDs on different devices or after a reset.',
  ].join('\n'));
  return <div className="space-y-5">
    <section className={panel}>
      <h2 className={title + ' text-xl'}>My implementation challenges</h2>
      <p className={muted + ' mt-1'}>Select the areas where you would benefit from support. No names, school details, or learner records are requested.</p>
      <div className="mt-4 grid gap-2 sm:grid-cols-2">{CHALLENGE_CATEGORIES.map(category => <label key={category.id} className="flex items-start gap-3 rounded-xl border border-slate-200 p-3 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200">
        <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-emerald-700" checked={state.challenges.includes(category.id)} onChange={() => onChange(toggleChallenge(state, category.id))} /> {category.label}
      </label>)}</div>
      <button type="button" disabled={!state.baseline && !state.challenges.length} onClick={() => downloadText('soma-teacher-pilot-report.json', JSON.stringify(buildPilotReport(state), null, 2), 'application/json')} className={primary + ' mt-4'}>
        <Download className="h-4 w-4" /> Download my pilot report
      </button>
      <p className="mt-3 text-xs leading-relaxed text-slate-500 dark:text-slate-400">Voluntary export only. It contains a random report ID, readiness scores, completed module IDs and selected challenge categories. It is pseudonymous, not a certificate. Nothing is uploaded or sent to KICD.</p>
    </section>
    <section className={panel}>
      <h2 className={title + ' text-xl'}>Local file-based pilot report collector</h2>
      <p className={muted + ' mt-1'}>For a pilot coordinator: import reports that teachers voluntarily share. Only this browser session processes the reports. No cloud database or school-wide sharing is involved.</p>
      <label className="mt-4 block rounded-xl border border-dashed border-slate-300 p-4 dark:border-slate-700">
        <span className="flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-white"><Upload className="h-4 w-4" /> Import Soma Teacher JSON reports (up to 50 per batch)</span>
        <input type="file" multiple accept=".json,application/json" disabled={importing} onChange={event => { const files = Array.from(event.target.files || []); event.target.value = ''; void importFiles(files); }} className="mt-3 block w-full text-sm text-slate-700 dark:text-slate-200 file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-50 file:px-3 file:py-2 file:font-semibold file:text-emerald-800" />
      </label>
      {importStatus && <p role="status" className={muted + ' mt-2'}>{importStatus}</p>}
      {summary.count > 0 && <>
        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-800"><p className="text-xs text-slate-500 dark:text-slate-300">Distinct report IDs</p><p className={title + ' mt-1 text-2xl'}>{summary.count}</p></div>
          <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-800"><p className="text-xs text-slate-500 dark:text-slate-300">Six modules completed</p><p className={title + ' mt-1 text-2xl'}>{summary.completedAll}</p></div>
          <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-800"><p className="text-xs text-slate-500 dark:text-slate-300">Paired baseline/follow-up</p><p className={title + ' mt-1 text-2xl'}>{summary.pairedCount}</p></div>
        </div>
        {summary.pairedCount > 0 && <div className="mt-4 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
          <p className={title}>Average recommended responses — paired reports only</p>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <div><p className={muted}>Baseline</p><p className={title + ' text-2xl'}>{summary.baselinePercent}%</p></div>
            <div><p className={muted}>Follow-up</p><p className={title + ' text-2xl'}>{summary.followUpPercent}%</p></div>
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Practice scenarios differ between checks; these descriptive results do not establish a causal impact.</p>
        </div>}
        <div className="mt-5 space-y-3">
          <h3 className={title}>Frequently selected challenges</h3>
          {summary.challenges.map(item => <div key={item.id}>
            <div className="flex justify-between gap-2 text-sm text-slate-700 dark:text-slate-200"><span>{item.label}</span><span className="shrink-0 font-semibold">{item.count}/{summary.count}</span></div>
            <div className="mt-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800" role="progressbar" aria-label={item.label} aria-valuemin={0} aria-valuemax={summary.count} aria-valuenow={item.count}>
              <div className="h-full rounded-full bg-emerald-600" style={{ width: `${item.count / summary.count * 100}%` }} />
            </div>
          </div>)}
        </div>
        <div className="mt-5 space-y-2 border-t border-slate-200 pt-4 dark:border-slate-700">
          <h3 className={title}>Training completion by module</h3>
          {summary.modules.map(m => <div key={m.id} className="flex justify-between gap-3 text-sm text-slate-700 dark:text-slate-200"><span>{m.title}</span><span className="shrink-0 font-semibold">{m.count}/{summary.count}</span></div>)}
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          <button type="button" onClick={exportSummary} className={primary}><Download className="h-4 w-4" /> Download aggregate summary</button>
          <button type="button" onClick={() => { setReports([]); setImportStatus('Imported reports cleared.'); }} className={secondary}>Clear imported reports</button>
        </div>
      </>}
      <p className="mt-4 text-xs leading-relaxed text-slate-500 dark:text-slate-400">Imported report IDs are not verified teacher counts. Duplicate IDs are counted once, but one teacher can produce different IDs on another device or after resetting progress. Reports are self-reported, and aggregated results are not proof of national readiness or professional competence.</p>
    </section>
  </div>;
}

type Tab = 'path' | 'diagnostic' | 'insights';
export function DevelopmentWorkspace({ storageKey, pilotAccount }: { storageKey?: string; pilotAccount?: string }) {
  const [initial] = useState(() => getInitialState(storageKey));
  const [state, setState] = useState(initial.state);
  const [storageMode, setStorageMode] = useState<StorageMode>(initial.mode);
  const [tab, setTab] = useState<Tab>('path');
  const [diagnosticStage, setDiagnosticStage] = useState<DiagnosticStage>('baseline');
  const [moduleId, setModuleId] = useState(DEVELOPMENT_MODULES[0].id);
  const [confirmReset, setConfirmReset] = useState(false);
  const done = completedModules(state);
  const suggestions = recommendedModules(state);
  const module = DEVELOPMENT_MODULES.find(m => m.id === moduleId) || DEVELOPMENT_MODULES[0];
  const order = [...suggestions, ...DEVELOPMENT_MODULES.map(m => m.id).filter(id => !suggestions.includes(id))];
  const baselineScore = diagnosticScore(state.baseline, 'baseline');
  const followUpScore = diagnosticScore(state.followUp, 'followUp');
  const update = (next: DevelopmentState) => {
    setState(next);
    if (storageKey) {
      try { window.localStorage.setItem(storageKey, JSON.stringify(next)); setStorageMode('device'); }
      catch { setStorageMode('session'); }
    }
  };
  const openDiagnostic = (stage: DiagnosticStage = 'baseline') => { setDiagnosticStage(stage); setTab('diagnostic'); };
  const backToPath = () => { setTab('path'); if (suggestions.length) setModuleId(suggestions[0]); };
  const handleComplete = (next: DevelopmentState) => update(next);
  const openModule = (id: string) => { setModuleId(id); document.getElementById('module-lesson-heading')?.scrollIntoView?.({ block: 'start', behavior: 'smooth' }); };
  const tabItems: { id: Tab; title: string; icon: typeof BookOpen }[] = [
    { id: 'path', title: 'Learning path', icon: BookOpen },
    { id: 'diagnostic', title: 'Readiness checks', icon: ClipboardList },
    { id: 'insights', title: 'Pilot insights', icon: ShieldCheck },
  ];
  return <div className="space-y-6">
    <section className="rounded-3xl bg-gradient-to-br from-emerald-950 to-emerald-800 p-6 text-white sm:p-9">
      <div className="flex items-center gap-2 text-sm font-semibold text-emerald-200"><GraduationCap className="h-5 w-5" /> Soma Teacher</div>
      <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">Grade 10 professional development</h1>
      <p className="mt-3 max-w-3xl leading-relaxed text-emerald-50">Build confidence in curriculum interpretation, practical teaching, assessment and responsible AI use through short scenario-based modules.</p>
      <div className="mt-5 flex flex-wrap gap-3">
        <button type="button" className={btn + ' bg-white text-emerald-950 hover:bg-emerald-50'} onClick={() => state.baseline ? backToPath() : openDiagnostic()}>{state.baseline ? 'Continue learning' : 'Start baseline readiness check'} <ArrowRight className="h-4 w-4" /></button>
        <Link to="/teacher/grade10-readiness" className={btn + ' border border-emerald-300 text-white hover:bg-emerald-800'}><Sparkles className="h-4 w-4" /> Open readiness & AI coach</Link>
      </div>
      <p className="mt-4 text-xs text-emerald-100">Original Soma Teacher professional-learning materials. Not accredited KICD or TSC training, and not official curriculum designs.</p>
    </section>

    <div className="grid gap-3 sm:grid-cols-3">
      <div className={panel}><p className={muted}>Baseline check</p><p className={title + ' mt-1 text-2xl'}>{baselineScore === null ? 'Not taken' : baselineScore + '/' + MODULE_COUNT}</p></div>
      <div className={panel}><p className={muted}>Module checks completed</p><p className={title + ' mt-1 text-2xl'}>{done.length}/{MODULE_COUNT}</p><div className="mt-3 h-2 rounded-full bg-slate-100 dark:bg-slate-800" role="progressbar" aria-label="Completed module checks" aria-valuemin={0} aria-valuemax={MODULE_COUNT} aria-valuenow={done.length}><div className="h-full rounded-full bg-emerald-600" style={{ width: `${done.length / MODULE_COUNT * 100}%` }} /></div></div>
      <div className={panel}><p className={muted}>Follow-up check</p><p className={title + ' mt-1 text-2xl'}>{followUpScore === null ? 'Not taken' : followUpScore + '/' + MODULE_COUNT}</p></div>
    </div>
    <nav aria-label="Professional development sections" className="flex flex-wrap gap-2">
      {tabItems.map(item => <button key={item.id} type="button" onClick={() => setTab(item.id)} aria-pressed={tab === item.id} className={btn + (tab === item.id ? ' bg-emerald-700 text-white' : ' bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-200')}><item.icon className="h-4 w-4" /> {item.title}</button>)}
    </nav>
    {tab === 'path' && <>
      {state.baseline && <div className={panel + ' flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center'}>
        <div><h2 className={title}>{suggestions.length ? 'Recommended next module' : 'Learning path completed'}</h2><p className={muted + ' mt-1'}>{suggestions.length ? DEVELOPMENT_MODULES.find(m => m.id === suggestions[0])?.title : followUpScore === null ? 'Complete the follow-up readiness check to reflect on your learning.' : 'Review any module at any time.'}</p></div>
        {suggestions.length ? <button type="button" className={primary} onClick={() => openModule(suggestions[0])}>Open recommended module</button> : followUpScore === null && <button type="button" className={primary} onClick={() => openDiagnostic('followUp')}>Take follow-up check</button>}
      </div>}
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.9fr)]">
        <section className={panel + ' space-y-3'} aria-label="Training modules">
          <h2 className={title + ' text-xl'}>Training modules</h2>
          {order.map(id => {
            const m = DEVELOPMENT_MODULES.find(item => item.id === id)!;
            const complete = done.includes(id);
            return <button type="button" key={id} onClick={() => openModule(id)} aria-pressed={id === moduleId} className={'w-full rounded-xl border p-4 text-left transition focus-visible:ring-2 focus-visible:ring-emerald-500 ' + (id === moduleId ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950' : 'border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800')}>
              <span className="flex items-start justify-between gap-2"><span className={title + ' text-sm leading-relaxed'}>{m.title}</span>{complete && <CheckCircle2 aria-label="Module complete" className="h-5 w-5 shrink-0 text-emerald-700 dark:text-emerald-300" />}</span>
              <span className="mt-1 block text-xs text-slate-500 dark:text-slate-300">{m.minutes} min estimate {complete ? '· Completed' : state.baseline && suggestions[0] === id ? '· Recommended' : ''}</span>
            </button>;
          })}
        </section>
        <ModuleLesson key={state.reportId + '-' + module.id} module={module} state={state} onChange={handleComplete} onBaseline={() => openDiagnostic()} />
      </div>
    </>}
    {tab === 'diagnostic' && <>
      <div className="flex flex-wrap gap-2"><button type="button" onClick={() => setDiagnosticStage('baseline')} aria-pressed={diagnosticStage === 'baseline'} className={diagnosticStage === 'baseline' ? primary : secondary}>Baseline</button><button type="button" onClick={() => setDiagnosticStage('followUp')} aria-pressed={diagnosticStage === 'followUp'} className={diagnosticStage === 'followUp' ? primary : secondary}>Follow-up</button></div>
      <Diagnostic key={diagnosticStage} stage={diagnosticStage} state={state} onChange={update} onContinue={backToPath} />
    </>}
    {tab === 'insights' && pilotAccount && <SomaTeacherPilotPanel account={pilotAccount} state={state} />}
    <div hidden={tab !== 'insights'}><PilotInsights state={state} onChange={update} /></div>
    <section className="flex flex-wrap items-start justify-between gap-3 border-t border-slate-200 pt-4 dark:border-slate-700">
      <div>
        <p className={muted}>{storageMode === 'device' ? 'Progress is stored for this teacher account on this browser only. It is not automatically cloud-synced; institutional pilot sharing is voluntary.' : 'Progress is session-only. Sign in with a teacher account to enable device storage when available.'}</p>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Module checks and readiness results are self-directed practice, not verified classroom proficiency or CPD credit.</p>
      </div>
      {confirmReset ? <div className="flex flex-wrap items-center gap-2"><span className="text-sm text-slate-600">Clear this learning journey?</span><button type="button" className={secondary} onClick={() => setConfirmReset(false)}>Cancel</button><button type="button" className={btn + ' bg-rose-700 text-white'} onClick={() => { update(emptyDevelopmentState(newReportId())); setConfirmReset(false); setTab('path'); setModuleId(DEVELOPMENT_MODULES[0].id); }}>Confirm reset</button></div> : <button type="button" className={secondary} onClick={() => setConfirmReset(true)}>Reset my progress</button>}
    </section>
  </div>;
}

export function SomaTeacherDevelopment() {
  const { role, userId, teacherProfile } = useApp();
  const account = role === UserRole.TEACHER && userId && teacherProfile?.id === userId ? userId : null;
  return <DevelopmentWorkspace key={account || 'preview'} storageKey={account ? 'soma-teacher-development-v1:' + account : undefined} pilotAccount={account || undefined} />;
}
export default function SomaTeacherDevelopmentPage() {
  return <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-10"><SomaTeacherDevelopment /></main>;
}
