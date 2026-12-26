import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FileWarning,
  Lock,
  Search,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
  GRADE10_TOP10_PRIORITY_IDS,
  isGrade10PrioritySubject,
  type Grade10OfficialStrandRecord,
  type Grade10PathwayId,
  type Grade10SubjectRecord,
  type Grade10SubjectRole,
} from '../data/grade10CurriculumStaging';
import {
  grade10CurriculumService,
  type Grade10LiveSubjectStatus,
} from '../services/grade10CurriculumService';

interface Grade10CurriculumStagingPanelProps {
  mode: 'admin' | 'teacher';
}

const ROLE_LABELS: Record<Grade10SubjectRole, string> = {
  core: 'Core',
  elective: 'Elective',
  cross_pathway_support: 'Cross-Pathway Support',
};

const PATHWAY_LABELS: Record<Grade10PathwayId, string> = {
  stem: 'STEM',
  social_sciences: 'Social Sciences',
  arts_sports_science: 'Arts & Sports Science',
};

export const Grade10CurriculumStagingPanel: React.FC<Grade10CurriculumStagingPanelProps> = ({
  mode,
}) => {
  const release = grade10CurriculumService.getRelease();
  const mismatchedStatic = grade10CurriculumService.getMismatchedSources();

  const [pathwayFilter, setPathwayFilter] = useState<Grade10PathwayId | 'all'>('all');
  const [roleFilter, setRoleFilter] = useState<Grade10SubjectRole | 'all'>('all');
  const [search, setSearch] = useState('');
  const [mismatchedOnly, setMismatchedOnly] = useState(false);
  const [priorityOnly, setPriorityOnly] = useState(false);

  const [liveStatuses, setLiveStatuses] = useState<Record<string, Grade10LiveSubjectStatus>>({});
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(
    release.subjects[0]?.id || ''
  );
  const [officialStrands, setOfficialStrands] = useState<Grade10OfficialStrandRecord[]>([]);
  const [loadingStrands, setLoadingStrands] = useState(false);
  const [showDraftForm, setShowDraftForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Official strand draft form state
  const [officialCode, setOfficialCode] = useState('');
  const [strandTitle, setStrandTitle] = useState('');
  const [sourceEdition, setSourceEdition] = useState('July 2025');
  const [sourcePage, setSourcePage] = useState('1');
  const [subStrandCode, setSubStrandCode] = useState('');
  const [subStrandTitle, setSubStrandTitle] = useState('');
  const [suggestedLessons, setSuggestedLessons] = useState('');
  const [outcomesText, setOutcomesText] = useState('');

  useEffect(() => {
    let active = true;
    void grade10CurriculumService.fetchLiveSubjectStatuses().then((statuses) => {
      if (active) setLiveStatuses(statuses);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedSubjectId) return;
    let active = true;
    setLoadingStrands(true);
    setOfficialStrands([]);
    void grade10CurriculumService
      .fetchOfficialStrands(selectedSubjectId)
      .then((rows) => {
        if (active) setOfficialStrands(rows);
      })
      .catch(() => {
        if (active) setOfficialStrands([]);
      })
      .finally(() => {
        if (active) setLoadingStrands(false);
      });
    return () => {
      active = false;
    };
  }, [selectedSubjectId]);

  const filteredSubjects = useMemo(
    () =>
      grade10CurriculumService
        .listSubjects({
          pathway: pathwayFilter,
          role: roleFilter,
          search,
          mismatchedOnly,
        })
        .filter((s) => !priorityOnly || isGrade10PrioritySubject(s.id)),
    [pathwayFilter, roleFilter, search, mismatchedOnly, priorityOnly]
  );

  const priorityApprovedCount = GRADE10_TOP10_PRIORITY_IDS.filter(
    (id) => liveStatuses[id]?.learner_publish_allowed
  ).length;

  const selectedSubject: Grade10SubjectRecord | undefined = useMemo(
    () =>
      grade10CurriculumService.getSubjectById(selectedSubjectId) || filteredSubjects[0],
    [selectedSubjectId, filteredSubjects]
  );

  const selectedStatus = selectedSubject ? liveStatuses[selectedSubject.id] : undefined;
  const selectedGate = selectedSubject
    ? grade10CurriculumService.checkAiGate(selectedSubject.id, selectedStatus)
    : null;

  const isSelectedGradeMatched = selectedStatus
    ? selectedStatus.document_grade_matched
    : selectedSubject?.official_source.document_grade_matched ?? false;

  const publishedCount = Object.values(liveStatuses).filter(
    (s) => s.learner_publish_allowed
  ).length;
  const totalApprovedOutcomes = Object.values(liveStatuses).reduce(
    (acc, s) => acc + (s.approved_outcomes_count || 0),
    0
  );
  const mismatchCount = Object.keys(liveStatuses).length
    ? Object.values(liveStatuses).filter((s) => !s.document_grade_matched).length
    : mismatchedStatic.length;
  const gradeMatchedCount = release.subjects.length - mismatchCount;

  const activeProgramme =
    pathwayFilter !== 'all'
      ? grade10CurriculumService.getPathwayProgramme(pathwayFilter)
      : null;

  const handleSubmitStrand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSubject) return;
    setBusy(true);
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      await grade10CurriculumService.submitOfficialStrandDraft(
        {
          subjectId: selectedSubject.id,
          officialCode,
          title: strandTitle,
          sourceDocumentUrl: selectedSubject.official_source.document_url,
          sourceEdition,
          sourcePage: Number.parseInt(sourcePage, 10),
          subStrandCode,
          subStrandTitle,
          suggestedLessons: suggestedLessons.trim() ? Number.parseInt(suggestedLessons, 10) : null,
          outcomeSummaries: outcomesText.split('\n'),
        },
        selectedStatus
      );
      setStatusMessage(
        'Official source-cited strand saved as draft for independent teacher review. It is not published to learners yet.'
      );
      setOfficialCode('');
      setStrandTitle('');
      setSubStrandCode('');
      setSubStrandTitle('');
      setSuggestedLessons('');
      setOutcomesText('');
      setShowDraftForm(false);
      const refreshed = await grade10CurriculumService.fetchOfficialStrands(selectedSubject.id);
      setOfficialStrands(refreshed);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not submit strand draft.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      aria-label="Grade 10 Senior School CBE Curriculum Staging"
      className="rounded-2xl border border-indigo-200 bg-white dark:bg-slate-900 dark:border-indigo-900/60 p-5 sm:p-6 space-y-5 shadow-sm text-slate-900 dark:text-slate-100"
    >
      {/* Staging & Rights Guardrail Banner */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/40 dark:border-amber-800 p-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
            <span className="text-xs font-black uppercase tracking-wider text-amber-900 dark:text-amber-200">
              Staging Index Only — Draft topics are not official KICD curriculum
            </span>
            <span className="rounded-full bg-amber-200/80 dark:bg-amber-900 px-2.5 py-0.5 text-[11px] font-bold text-amber-950 dark:text-amber-100">
              Release {release.data_version}
            </span>
          </div>
          <p className="text-xs text-amber-900/85 dark:text-amber-200/85 leading-relaxed">
            {mode === 'admin'
              ? 'Admin coverage & source audit view.'
              : 'Teacher verification view.'}{' '}
            All Grade 10 candidate topics remain private staging aids until an authenticated KICD
            Grade 10 PDF is verified, paraphrased outcomes are approved by an independent reviewer,
            and learner publishing is unlocked.
          </p>
        </div>
        <div className="shrink-0 flex items-center gap-2 rounded-lg bg-white/80 dark:bg-slate-900/80 border border-amber-200 dark:border-amber-800 px-3 py-2 text-xs font-bold">
          <Lock className="w-3.5 h-3.5 text-amber-700" />
          <span>
            {publishedCount}/{release.subjects.length} published to learners
          </span>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-3">
          <p className="text-[11px] font-bold text-slate-500 uppercase">Catalogue Entries</p>
          <p className="text-xl font-black mt-0.5">{release.coverage.official_catalogue_entries}</p>
        </div>
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 p-3">
          <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 uppercase">
            Grade-Matched
          </p>
          <p className="text-xl font-black mt-0.5 text-emerald-900 dark:text-emerald-100">
            {gradeMatchedCount}/{release.subjects.length}
          </p>
        </div>
        <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 p-3">
          <p className="text-[11px] font-bold text-red-700 dark:text-red-300 uppercase">
            Source Mismatches
          </p>
          <p className="text-xl font-black mt-0.5 text-red-900 dark:text-red-100">
            {mismatchCount}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-3">
          <p className="text-[11px] font-bold text-slate-500 uppercase">Draft Groups</p>
          <p className="text-xl font-black mt-0.5">{release.coverage.draft_topic_groups}</p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-3">
          <p className="text-[11px] font-bold text-slate-500 uppercase">Candidate Topics</p>
          <p className="text-xl font-black mt-0.5">{release.coverage.draft_topics}</p>
        </div>
        <div className="rounded-xl border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/70 dark:bg-indigo-950/30 p-3">
          <p className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300 uppercase">
            Verified Outcomes
          </p>
          <p className="text-xl font-black mt-0.5 text-indigo-900 dark:text-indigo-100">
            {totalApprovedOutcomes}
          </p>
        </div>
      </div>

      {/* Source Mismatch Alert Box */}
      {mismatchCount > 0 && (
        <div
          role="alert"
          className="rounded-xl border border-red-300 bg-red-50 dark:bg-red-950/30 dark:border-red-900 p-4 space-y-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-black text-red-900 dark:text-red-200 flex items-center gap-2">
              <FileWarning className="w-4 h-4 shrink-0" />
              Source mismatch flagged: {mismatchedStatic[0]?.name}
            </h3>
            <button
              type="button"
              onClick={() => {
                setMismatchedOnly(true);
                setPathwayFilter('all');
                setRoleFilter('all');
                setSearch('');
                if (mismatchedStatic[0]) setSelectedSubjectId(mismatchedStatic[0].id);
              }}
              className="rounded-lg border border-red-300 bg-white dark:bg-slate-900 px-3 py-1 text-xs font-bold text-red-800 dark:text-red-200 hover:bg-red-100"
            >
              Inspect flagged record
            </button>
          </div>
          {mismatchedStatic.map((s) => (
            <div key={s.id} className="text-xs text-red-900/90 dark:text-red-200/90 space-y-1.5">
              <p>
                Official KICD catalogue link returned{' '}
                <strong>“{s.official_source.document_title_as_returned}”</strong> instead of Grade
                10. Approval and official strand entry are blocked until replaced with an
                authenticated Grade 10 KICD design.
              </p>
              {s.review.notes.map((n, i) => (
                <p key={i} className="italic">
                  Note: {n}
                </p>
              ))}
              <div className="flex flex-wrap gap-3 pt-1">
                {s.secondary_sources.map((alt) => (
                  <a
                    key={alt.url}
                    href={alt.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 underline font-semibold text-red-800 dark:text-red-300"
                  >
                    {alt.kind.replaceAll('_', ' ')} <ExternalLink className="w-3 h-3" />
                  </a>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Pathway & Senior School Filter Bar */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30 p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <label className="block text-xs font-bold">
            Pathway
            <select
              aria-label="Filter by Grade 10 pathway"
              value={pathwayFilter}
              onChange={(e) => setPathwayFilter(e.target.value as Grade10PathwayId | 'all')}
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium"
            >
              <option value="all">All Pathways</option>
              {release.pathways.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>

          <label className="block text-xs font-bold">
            Role
            <select
              aria-label="Filter by subject role"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as Grade10SubjectRole | 'all')}
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium"
            >
              <option value="all">All Roles</option>
              <option value="core">Core</option>
              <option value="elective">Elective</option>
              <option value="cross_pathway_support">Cross-Pathway Support</option>
            </select>
          </label>

          <label className="block text-xs font-bold md:col-span-2">
            Search subjects or provisional topics
            <div className="relative mt-1">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="e.g. Core Mathematics, Agriculture, Marine..."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-xs font-medium"
              />
            </div>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={priorityOnly}
                onChange={(e) => setPriorityOnly(e.target.checked)}
                className="rounded border-indigo-300"
              />
              Top 10 Launch Priority only ({priorityApprovedCount}/10 approved)
            </label>
            <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={mismatchedOnly}
                onChange={(e) => setMismatchedOnly(e.target.checked)}
                className="rounded border-slate-300"
              />
              Show mismatched sources only
            </label>
          </div>
          <p className="text-slate-600 dark:text-slate-400">
            Senior School structure: {release.senior_school_structure.weekly_lessons} weekly
            lessons × {release.senior_school_structure.lesson_duration_minutes} min ·{' '}
            {release.senior_school_structure.core_learning_areas} core (incl. pathway maths) ·{' '}
            {release.senior_school_structure.elective_learning_areas} school-offered electives · PE
            &amp; ICT support.
          </p>
        </div>

        {activeProgramme && (
          <div className="rounded-lg border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/70 dark:bg-indigo-950/30 p-3 text-xs space-y-1">
            <p className="font-bold text-indigo-900 dark:text-indigo-200">
              {activeProgramme.pathway.name} programme rule:
            </p>
            <p className="text-indigo-800/90 dark:text-indigo-300">
              Core math: <strong>{activeProgramme.mathematicsSubject.name}</strong> · Other core:{' '}
              {activeProgramme.coreSubjects.map((s) => s.name).join(', ')} · Support:{' '}
              {activeProgramme.supportSubjects.map((s) => s.name).join(', ')} · Pathway electives
              available: {activeProgramme.electiveSubjects.length} (subject to school offerings).
            </p>
          </div>
        )}
      </div>

      {/* Main Split View: Subject List + Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 space-y-2 max-h-[560px] overflow-y-auto pr-1">
          <p className="text-xs font-bold text-slate-500 px-1">
            Showing {filteredSubjects.length} of {release.subjects.length} subjects
          </p>
          {filteredSubjects.map((subject) => {
            const status = liveStatuses[subject.id];
            const gradeMatched = status
              ? status.document_grade_matched
              : subject.official_source.document_grade_matched;
            const publishable = status
              ? status.learner_publish_allowed
              : subject.review.learner_publish_allowed;
            const topicTotal = subject.draft_topic_map.groups.reduce(
              (acc, g) => acc + g.topics.length,
              0
            );
            const active = selectedSubject?.id === subject.id;

            return (
              <button
                key={subject.id}
                type="button"
                onClick={() => {
                  setSelectedSubjectId(subject.id);
                  setShowDraftForm(false);
                  setStatusMessage(null);
                  setErrorMessage(null);
                }}
                className={`w-full text-left rounded-xl border p-3 transition space-y-1.5 ${
                  active
                    ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40 ring-1 ring-indigo-500'
                    : 'border-slate-200 dark:border-slate-800 hover:border-indigo-300 bg-white dark:bg-slate-900'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-bold text-sm leading-tight flex flex-wrap items-center gap-1.5">
                    {subject.name}
                    {isGrade10PrioritySubject(subject.id) && (
                      <span className="rounded-full bg-indigo-100 text-indigo-800 dark:bg-indigo-900/60 dark:text-indigo-200 px-1.5 py-0.5 text-[9px] font-black uppercase">
                        Priority
                      </span>
                    )}
                  </span>
                  {!gradeMatched ? (
                    <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-200 px-2 py-0.5 text-[10px] font-black uppercase">
                      <AlertTriangle className="w-3 h-3" /> Mismatch
                    </span>
                  ) : publishable ? (
                    <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 px-2 py-0.5 text-[10px] font-black uppercase">
                      <CheckCircle2 className="w-3 h-3" /> Approved
                    </span>
                  ) : (
                    <span className="shrink-0 rounded-full bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200 px-2 py-0.5 text-[10px] font-bold uppercase">
                      Pending PDF
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    {ROLE_LABELS[subject.role]}
                  </span>
                  <span>·</span>
                  <span>{subject.pathways.map((p) => PATHWAY_LABELS[p]).join(', ')}</span>
                  <span>·</span>
                  <span>
                    {subject.draft_topic_map.groups.length} groups / {topicTotal} draft topics
                  </span>
                </div>
              </button>
            );
          })}
          {!filteredSubjects.length && (
            <p className="text-xs text-slate-500 p-4 border border-dashed rounded-xl text-center">
              No Grade 10 subjects match the current filters.
            </p>
          )}
        </div>

        {/* Selected Subject Inspector */}
        <div className="lg:col-span-7">
          {selectedSubject ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                <div>
                  <h3 className="text-lg font-black flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-indigo-600" />
                    {selectedSubject.name}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    ID: <code>{selectedSubject.id}</code> ·{' '}
                    {selectedSubject.category.replaceAll('_', ' ')} ·{' '}
                    {ROLE_LABELS[selectedSubject.role]} ·{' '}
                    {selectedSubject.weekly_lessons ?? '—'} lessons/week
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-[11px] font-bold">
                    {selectedGate?.learnerPublishAllowed ? 'Publishable' : 'Publish Blocked'}
                  </span>
                  <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-[11px] font-bold">
                    {selectedGate?.assessmentGenerationAllowed
                      ? 'AI Generation Allowed'
                      : 'AI Blocked Until Reviewed'}
                  </span>
                </div>
              </div>

              {/* Source & Gate Status */}
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-3 space-y-2 text-xs">
                <p>
                  <strong>KICD title returned:</strong>{' '}
                  {selectedSubject.official_source.document_title_as_returned}
                </p>
                <p className="text-slate-600 dark:text-slate-300">
                  <strong>Publish gate:</strong> {selectedGate?.reason}
                </p>
                <div className="flex flex-wrap gap-4 pt-1">
                  <a
                    href={selectedSubject.official_source.document_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-bold text-indigo-700 dark:text-indigo-300 underline"
                  >
                    Open KICD document preview <ExternalLink className="w-3 h-3" />
                  </a>
                  <a
                    href={selectedSubject.official_source.catalogue_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-bold text-indigo-700 dark:text-indigo-300 underline"
                  >
                    KICD Senior School catalogue <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>

              {!isSelectedGradeMatched && (
                <div className="rounded-lg border border-red-300 bg-red-50 dark:bg-red-950/40 p-3 text-xs text-red-900 dark:text-red-200 space-y-1">
                  <p className="font-black flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5" /> Grade 11 title mismatch — official
                    strand submission blocked
                  </p>
                  <p>
                    Do not import curriculum content from the mismatched link. Replace with an
                    authenticated Grade 10 KICD design first.
                  </p>
                </div>
              )}

              {/* Official Source-Cited Strands */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4" /> Official Source-Cited Strands (
                    {officialStrands.length})
                  </h4>
                  <button
                    type="button"
                    disabled={!isSelectedGradeMatched}
                    onClick={() => setShowDraftForm((prev) => !prev)}
                    className="inline-flex items-center gap-1 rounded-lg border border-indigo-300 px-3 py-1.5 text-xs font-bold text-indigo-800 dark:text-indigo-200 disabled:opacity-45 disabled:cursor-not-allowed hover:bg-indigo-50 dark:hover:bg-indigo-950/40"
                  >
                    {showDraftForm ? (
                      <ChevronDown className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5" />
                    )}
                    Submit Official Source-Cited Strand
                  </button>
                </div>

                {statusMessage && (
                  <p
                    role="status"
                    className="rounded-lg bg-emerald-50 border border-emerald-200 p-2.5 text-xs font-semibold text-emerald-900"
                  >
                    {statusMessage}
                  </p>
                )}
                {errorMessage && (
                  <p
                    role="alert"
                    className="rounded-lg bg-red-50 border border-red-200 p-2.5 text-xs font-semibold text-red-900"
                  >
                    {errorMessage}
                  </p>
                )}

                {showDraftForm && isSelectedGradeMatched && (
                  <form
                    onSubmit={handleSubmitStrand}
                    className="rounded-xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50/40 dark:bg-indigo-950/20 p-4 space-y-3 text-xs"
                  >
                    <p className="font-semibold text-indigo-900 dark:text-indigo-200">
                      Enter paraphrased summaries from the verified KICD Grade 10 PDF. Do not copy
                      copyrighted designs verbatim.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <label className="block font-bold">
                        Strand code
                        <input
                          required
                          value={officialCode}
                          onChange={(e) => setOfficialCode(e.target.value)}
                          placeholder="e.g. 1.0"
                          className="mt-1 w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
                        />
                      </label>
                      <label className="block font-bold sm:col-span-2">
                        Official strand title
                        <input
                          required
                          value={strandTitle}
                          onChange={(e) => setStrandTitle(e.target.value)}
                          placeholder="Strand title from PDF"
                          className="mt-1 w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
                        />
                      </label>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <label className="block font-bold">
                        Edition
                        <input
                          required
                          value={sourceEdition}
                          onChange={(e) => setSourceEdition(e.target.value)}
                          className="mt-1 w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
                        />
                      </label>
                      <label className="block font-bold">
                        PDF page
                        <input
                          required
                          type="number"
                          min={1}
                          value={sourcePage}
                          onChange={(e) => setSourcePage(e.target.value)}
                          className="mt-1 w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
                        />
                      </label>
                      <label className="block font-bold">
                        Suggested lessons
                        <input
                          type="number"
                          min={1}
                          value={suggestedLessons}
                          onChange={(e) => setSuggestedLessons(e.target.value)}
                          placeholder="Optional"
                          className="mt-1 w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
                        />
                      </label>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <label className="block font-bold">
                        Sub-strand code
                        <input
                          required
                          value={subStrandCode}
                          onChange={(e) => setSubStrandCode(e.target.value)}
                          placeholder="e.g. 1.1"
                          className="mt-1 w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
                        />
                      </label>
                      <label className="block font-bold sm:col-span-2">
                        Sub-strand title
                        <input
                          required
                          value={subStrandTitle}
                          onChange={(e) => setSubStrandTitle(e.target.value)}
                          placeholder="Sub-strand title from PDF"
                          className="mt-1 w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
                        />
                      </label>
                    </div>
                    <label className="block font-bold">
                      Paraphrased specific learning outcomes (one per line)
                      <textarea
                        required
                        rows={3}
                        value={outcomesText}
                        onChange={(e) => setOutcomesText(e.target.value)}
                        placeholder="Summarize each outcome accurately in your own words..."
                        className="mt-1 w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-2"
                      />
                    </label>
                    <button
                      type="submit"
                      disabled={busy}
                      className="rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 text-xs font-bold disabled:opacity-50"
                    >
                      {busy ? 'Saving draft…' : 'Save Official Strand Draft'}
                    </button>
                  </form>
                )}

                {loadingStrands ? (
                  <p className="text-xs text-slate-500">Loading verified strands…</p>
                ) : officialStrands.length === 0 ? (
                  <p className="text-xs text-slate-500 rounded-lg border border-dashed border-slate-200 dark:border-slate-700 p-3">
                    No official source-cited strands submitted yet for {selectedSubject.name}.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {officialStrands.map((strand) => (
                      <div
                        key={strand.id}
                        className="rounded-lg border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/40 dark:bg-emerald-950/20 p-3 text-xs space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold">
                            {strand.official_code} · {strand.title}
                          </span>
                          <span className="rounded-full bg-white dark:bg-slate-900 border px-2 py-0.5 text-[10px] font-bold uppercase">
                            {strand.review_status.replaceAll('_', ' ')} · p.{strand.source_page}
                          </span>
                        </div>
                        {strand.sub_strands.map((ss) => (
                          <div key={ss.id} className="pl-3 border-l-2 border-emerald-300 space-y-1">
                            <p className="font-semibold">
                              {ss.official_code} {ss.title}
                            </p>
                            <ul className="list-disc pl-4 space-y-0.5 text-slate-700 dark:text-slate-300">
                              {ss.specific_learning_outcomes.map((o) => (
                                <li key={o.id}>{o.summary}</li>
                              ))}
                            </ul>
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Provisional Draft Topic Map */}
              <div className="space-y-2 border-t border-slate-100 dark:border-slate-800 pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Provisional Topic Map ({selectedSubject.draft_topic_map.groups.length} groups)
                  </h4>
                  <span className="rounded-full bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-200 px-2.5 py-0.5 text-[10px] font-black uppercase">
                    DRAFT — NOT OFFICIAL
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  {selectedSubject.draft_topic_map.description}
                </p>
                <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
                  {selectedSubject.draft_topic_map.groups.map((group) => (
                    <div
                      key={group.id}
                      className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 p-3 text-xs space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold">{group.label}</span>
                        <span className="text-[10px] text-slate-400">
                          code: unassigned · page: unassigned
                        </span>
                      </div>
                      <ul className="flex flex-wrap gap-1.5">
                        {group.topics.map((topic) => (
                          <li
                            key={topic.id}
                            className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-0.5 text-[11px]"
                          >
                            {topic.label}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500">
              Select a Grade 10 subject to inspect its KICD catalogue reference and provisional
              draft topic map.
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
