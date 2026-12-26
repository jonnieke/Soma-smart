import React, { useState } from 'react';
import { ArrowRight, BookOpenCheck, CheckCircle2, ClipboardList, Download, ExternalLink, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { grade10CurriculumStaging, type Grade10PathwayId, type Grade10SubjectRecord } from '../../data/grade10CurriculumStaging';
import { READINESS_STEPS, createReadinessPlan, emptyReadinessDraft, type ReadinessDraft } from './somaTeacherReadiness';
import { SomaTeacherAssistant } from './SomaTeacherAssistant';

const pathways = grade10CurriculumStaging.pathways;
const subjects = grade10CurriculumStaging.subjects;
const panel = 'rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6';
const field = 'mt-2 w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm text-slate-900 focus:ring-2 focus:ring-emerald-500';
const action = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500';

function safeSource(url: string): string | undefined {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' ? parsed.href : undefined;
  } catch {
    return undefined;
  }
}

function SourceLinks({ subject }: { subject: Grade10SubjectRecord }) {
  const catalogue = safeSource(subject.official_source.catalogue_url);
  const document = subject.official_source.document_grade_matched
    ? safeSource(subject.official_source.document_url) : undefined;

  return <section className={panel} aria-labelledby="source-heading">
    <div className="flex items-start gap-3">
      <div className="rounded-xl bg-emerald-50 p-3 text-emerald-700"><BookOpenCheck className="h-5 w-5" /></div>
      <div>
        <h2 id="source-heading" className="text-lg font-bold text-slate-900">Start with the official design</h2>
        <p className="mt-1 text-sm leading-relaxed text-slate-600">
          {subject.name} · Grade 10 · {subject.role === 'core' ? 'Core' : subject.role === 'elective' ? 'Elective' : 'Cross-pathway support'}
        </p>
      </div>
    </div>
    {subject.official_source.document_grade_matched ? (
      <p className="mt-4 rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
        The catalogue record has a matching document title in the staging dataset. Confirm the grade, edition, and relevant pages in the original source. This is not proof that the complete design is verified.
      </p>
    ) : (
      <p role="alert" className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
        The staged document has a grade mismatch. Do not rely on it for Grade 10. Find the correct design through KICD and raise the mismatch through curriculum review.
      </p>
    )}
    <div className="mt-4 flex flex-wrap gap-2">
      {catalogue && <a href={catalogue} target="_blank" rel="noreferrer" className={action + ' border border-slate-300 text-slate-800 hover:bg-slate-50'}>KICD catalogue <ExternalLink className="h-4 w-4" /></a>}
      {document && <a href={document} target="_blank" rel="noreferrer" className={action + ' bg-emerald-700 text-white hover:bg-emerald-800'}>Open original design <ExternalLink className="h-4 w-4" /></a>}
      <Link to="/teacher/curriculum-review" className={action + ' text-indigo-700 hover:bg-indigo-50'}>Curriculum review <ArrowRight className="h-4 w-4" /></Link>
    </div>
  </section>;
}

export default function SomaTeacherReadinessPage() {
  const [pathway, setPathway] = useState<Grade10PathwayId | 'all'>('all');
  const [subjectId, setSubjectId] = useState('');
  const [drafts, setDrafts] = useState<Record<string, ReadinessDraft>>({});
  const filtered = subjects.filter(subject => pathway === 'all' || subject.pathways.includes(pathway));
  const subject = filtered.find(item => item.id === subjectId);
  const draft = subject ? drafts[subject.id] || emptyReadinessDraft() : emptyReadinessDraft();
  const completed = READINESS_STEPS.filter(step => draft.completed.includes(step.id)).length;

  const update = (patch: Partial<ReadinessDraft>) => {
    if (!subject) return;
    setDrafts(previous => ({
      ...previous,
      [subject.id]: { ...(previous[subject.id] || emptyReadinessDraft()), ...patch },
    }));
  };

  const download = () => {
    if (!subject) return;
    const text = createReadinessPlan(subject.name, pathway === 'all' ? 'Not specified' : pathways.find(p => p.id === pathway)?.name || pathway, draft, subject.official_source.document_grade_matched);
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'soma-teacher-grade10-readiness-' + subject.id + '.txt';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-10">
    <section className="rounded-3xl bg-gradient-to-br from-emerald-950 to-emerald-800 p-6 text-white sm:p-9">
      <div className="flex items-center gap-2 text-sm font-semibold text-emerald-200"><ShieldCheck className="h-5 w-5" /> Soma Teacher</div>
      <h1 className="mt-3 max-w-3xl text-3xl font-bold tracking-tight sm:text-4xl">Grade 10 readiness and implementation</h1>
      <p className="mt-3 max-w-2xl text-base leading-relaxed text-emerald-50">Understand the curriculum design, prepare for classroom delivery, and identify the support you need. The official KICD design remains the reference.</p>
    </section>

    <section className={panel} aria-labelledby="context-heading">
      <h2 id="context-heading" className="text-xl font-bold text-slate-900">Choose your teaching context</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-semibold text-slate-700">Pathway
          <select className={field} value={pathway} onChange={event => { setPathway(event.target.value as Grade10PathwayId | 'all'); setSubjectId(''); }}>
            <option value="all">All pathways</option>
            {pathways.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label className="block text-sm font-semibold text-slate-700">Subject
          <select className={field} value={subjectId} onChange={event => setSubjectId(event.target.value)}>
            <option value="">Select a subject</option>
            {filtered.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
      </div>
      <p className="mt-3 text-xs text-slate-500">Choose the subject assigned by your school. This catalogue is not an elective eligibility or placement decision.</p>
    </section>

    {subject ? <>
      <SourceLinks subject={subject} />
      <SomaTeacherAssistant key={subject.id} subjectId={subject.id} subjectName={subject.name} />
      <div className="grid items-start gap-6 lg:grid-cols-[1.2fr_1fr]">
        <section className={panel} aria-labelledby="readiness-heading">
          <div className="flex items-center gap-3">
            <ClipboardList className="h-6 w-6 text-emerald-700" />
            <h2 id="readiness-heading" className="text-xl font-bold text-slate-900">My teaching readiness</h2>
          </div>
          <div className="mt-4 flex items-center justify-between text-sm font-semibold text-slate-700">
            <span>Self-assessed progress</span><span aria-live="polite">{completed} / {READINESS_STEPS.length}</span>
          </div>
          <div role="progressbar" aria-label="Self-assessed readiness" aria-valuenow={completed} aria-valuemin={0} aria-valuemax={READINESS_STEPS.length} className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-emerald-600 transition-all" style={{ width: (completed / READINESS_STEPS.length * 100) + '%' }} />
          </div>
          <div className="mt-5 space-y-3">
            {READINESS_STEPS.map(step => {
              const checked = draft.completed.includes(step.id);
              return <label key={step.id} className={'flex cursor-pointer items-start gap-3 rounded-xl border p-4 ' + (checked ? 'border-emerald-200 bg-emerald-50' : 'border-slate-200 hover:bg-slate-50')}>
                <input type="checkbox" checked={checked} className="mt-1 h-5 w-5 shrink-0 accent-emerald-700" onChange={event => update({ completed: event.target.checked ? [...draft.completed, step.id] : draft.completed.filter(id => id !== step.id) })} />
                <span className="min-w-0"><span className="block text-sm font-bold text-slate-900">{step.title}</span><span className="mt-1 block text-sm leading-relaxed text-slate-600">{step.description}</span></span>
              </label>;
            })}
          </div>
          <p className="mt-4 text-xs leading-relaxed text-slate-500">Checklist completion is a personal reflection, not KICD approval or verification of curriculum content. It never changes publishing or assessment-generation permissions.</p>
        </section>
        <section className={panel} aria-labelledby="plan-heading">
          <div className="flex items-center gap-3"><CheckCircle2 className="h-6 w-6 text-emerald-700" /><h2 id="plan-heading" className="text-xl font-bold text-slate-900">My implementation plan</h2></div>
          <p className="mt-2 text-sm text-slate-600">Write your own planning notes after reading the authorised design. Use brief references, not copies of curriculum documents or learner information.</p>
          <label className="mt-4 block text-sm font-semibold text-slate-700">Source edition and page / section
            <input className={field} value={draft.sourceReference} maxLength={240} onChange={event => update({ sourceReference: event.target.value })} placeholder="Edition, strand or page reference" />
          </label>
          <label className="mt-4 block text-sm font-semibold text-slate-700">What I need to prepare
            <textarea className={field} rows={4} maxLength={2000} value={draft.preparation} onChange={event => update({ preparation: event.target.value })} placeholder="Learning activities, resources, assessment approach…" />
          </label>
          <label className="mt-4 block text-sm font-semibold text-slate-700">Questions for my department or trainer
            <textarea className={field} rows={4} maxLength={2000} value={draft.questions} onChange={event => update({ questions: event.target.value })} placeholder="Unclear outcomes, resource constraints, support needed…" />
          </label>
          <button type="button" onClick={download} className={action + ' mt-5 w-full bg-emerald-700 text-white hover:bg-emerald-800'}><Download className="h-4 w-4" /> Download readiness plan</button>
          <p className="mt-3 text-xs text-slate-500">Notes stay in this page session only. Download before leaving. The file is a teacher planning draft, not a syllabus or approved teaching material.</p>
        </section>
      </div>
    </> : <div className={panel + ' text-center'}><BookOpenCheck className="mx-auto h-9 w-9 text-emerald-700" /><p className="mt-3 font-semibold text-slate-800">Select your subject to begin.</p><p className="mt-1 text-sm text-slate-600">You can review source information and create a personal preparation plan.</p></div>}

    <section className={panel} aria-labelledby="tools-heading">
      <h2 id="tools-heading" className="text-lg font-bold text-slate-900">Continue in Soma AI</h2>
      <p className="mt-1 text-sm text-slate-600">Use your school-approved curriculum and existing verification controls before preparing or sharing learning materials.</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Link to="/teacher/development" className={action + ' justify-between border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'}>Professional learning and readiness checks <ArrowRight className="h-4 w-4" /></Link>
        <Link to="/teacher/curriculum-review" className={action + ' justify-between border border-slate-200 text-slate-800 hover:bg-slate-50'}>Review curriculum mappings <ArrowRight className="h-4 w-4" /></Link>
        <Link to="/teacher/syllabus" className={action + ' justify-between border border-slate-200 text-slate-800 hover:bg-slate-50'}>Track syllabus coverage <ArrowRight className="h-4 w-4" /></Link>
      </div>
    </section>
  </main>;
}
