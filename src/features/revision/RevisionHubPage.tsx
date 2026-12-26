import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  BookOpen, Check, ChevronLeft, ChevronRight, ExternalLink, FileText, Share2, X, CloudUpload, Download,
  Star, Headphones, MessageSquare, Bot, Sparkles, Bookmark
} from 'lucide-react';
import { Helmet } from 'react-helmet-async';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { RevisionMode, TeacherActivity, ViewState } from '../../types';
import {
  ImprovementAndReadiness,
  QuickRevisionActions,
  RevisionHero,
  RevisionHubNav,
  RevisionPaperLibrary,
} from './hub/RevisionHubSections';
import {
  getGreeting,
  getReadiness,
  getRecommendationReason,
  getRevisionTerminology,
  isFullPaperMode,
  loadRevisionPerformance,
  normalizePaperSubject,
  paperAttemptStatus,
  paperHasDiagrams,
  paperPdfUrl,
  pickRecommendedPaper,
  paperMarkingSchemeUrl,
  RevisionPaper,
} from './hub/revisionHubModel';
import { teacherMaterialService, TeacherMaterial } from '../teacher/TeacherMaterialUploadView';
import { DocumentAkiliChatModal } from '../../components/DocumentAkiliChatModal';
import { MaterialAIQuizModal } from '../../components/MaterialAIQuizModal';
import { MaterialAIFlashcardsModal } from '../../components/MaterialAIFlashcardsModal';
import { MaterialRatingModal } from '../../components/MaterialRatingModal';
import { MaterialAudioPodcastModal } from '../../components/MaterialAudioPodcastModal';
import { MaterialDoubtThreadModal } from '../../components/MaterialDoubtThreadModal';
import { materialRatingService } from '../../services/materialRatingService';
import { teacherCompensationService } from '../../services/teacherCompensationService';
import { RevisionLeaderboardPanel } from '../../components/RevisionLeaderboardPanel';

interface Props {
  onStartSession: (data: File | TeacherActivity, mode: RevisionMode) => void;
  onNavigate: (view: ViewState) => void;
  onBack?: () => void;
  initialSubject?: string;
  initialSearchQuery?: string;
  initialPreviewPaperId?: string | number | null;
  initialPreviewSource?: 'paper' | 'marking_scheme';
}

const normalizeGrade = (value: unknown): string =>
  String(value || '')
    .toLowerCase()
    .replace(/\s*grade\s*/g, '')
    .replace(/\s*\(jss\)\s*/g, '')
    .trim();

const isPaperForLearner = (paper: RevisionPaper, learnerGrade?: string): boolean => {
  const paperGrade = normalizeGrade(paper.grade);
  const profileGrade = normalizeGrade(learnerGrade);
  if (!profileGrade || !paperGrade || paperGrade === 'all' || paperGrade === profileGrade)
    return true;
  const groups = [
    ['pp1', 'pp2', '1', '2', '3'],
    ['4', '5', '6'],
    ['7', '8', '9'],
    ['form 1', 'form 2', 'form 3', 'form 4', '10', '11', '12'],
    ['1st year', '2nd year', '3rd year', '4th year', 'university', 'college', 'campus'],
  ];
  return groups.some(
    (group) =>
      group.some((level) => profileGrade.includes(level)) &&
      group.some((level) => paperGrade.includes(level))
  );
};

const isRevisionPaper = (resource: RevisionPaper): boolean => {
  const type = String(resource.type || resource.resource_type || '')
    .toUpperCase()
    .replaceAll('-', '_')
    .replaceAll(' ', '_');
  const title = String(resource.title || '').toLowerCase();
  return (
    Array.isArray(resource.structured_questions) ||
    ['PAST_PAPER', 'REVISION_PAPER', 'EXAM', 'EXAM_PAPER'].includes(type) ||
    /\b(mock|revision paper|assessment|exam paper|practice set)\b/.test(title)
  );
};

// ─────────────────────────────────────────────────────────────────
// Teacher Resources Section — shown in the student Revision Hub
// ─────────────────────────────────────────────────────────────────
const TYPE_LABELS: Record<string, { label: string; color: string }> = {
  notes:          { label: 'Class Notes',     color: 'bg-blue-100 text-blue-700' },
  exam_paper:     { label: 'Exam Paper',      color: 'bg-red-100 text-red-700' },
  revision_notes: { label: 'Revision Notes',  color: 'bg-emerald-100 text-emerald-700' },
  worksheet:      { label: 'Worksheet',       color: 'bg-amber-100 text-amber-700' },
  marking_scheme: { label: 'Marking Scheme',  color: 'bg-purple-100 text-purple-700' },
  other:          { label: 'Resource',        color: 'bg-slate-100 text-slate-700' },
};

const TeacherResourcesSection: React.FC<{ studentGrade?: string }> = ({ studentGrade: _studentGrade }) => {
  const [materials, setMaterials] = useState<TeacherMaterial[]>([]);
  const [activeFilter, setActiveFilter] = useState('All');
  const [previewMat, setPreviewMat] = useState<TeacherMaterial | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [chatMat, setChatMat] = useState<TeacherMaterial | null>(null);
  const [quizMat, setQuizMat] = useState<TeacherMaterial | null>(null);
  const [flashcardMat, setFlashcardMat] = useState<TeacherMaterial | null>(null);
  const [ratingMat, setRatingMat] = useState<TeacherMaterial | null>(null);
  const [podcastMat, setPodcastMat] = useState<TeacherMaterial | null>(null);
  const [doubtMat, setDoubtMat] = useState<TeacherMaterial | null>(null);

  useEffect(() => {
    setMaterials(teacherMaterialService.getPublic());
    let active = true;
    void teacherMaterialService.syncFromCloud({ publicOnly: true }).then((list) => {
      if (active) setMaterials(list);
    });
    void materialRatingService.syncFromCloud();
    return () => { active = false; };
  }, []);

  if (materials.length === 0) return null;

  const subjects = ['All', ...Array.from(new Set(materials.map(m => m.subject))).sort()];
  const filtered = activeFilter === 'All' ? materials : materials.filter(m => m.subject === activeFilter);

  const handleView = async (mat: TeacherMaterial) => {
    teacherMaterialService.incrementDownloads(mat.id);
    teacherCompensationService.recordUsageEvent(mat.id, mat.teacherId, 'active_candidate', 'VIEW');
    setMaterials(teacherMaterialService.getPublic());

    const mimeType = mat.fileType || 'application/octet-stream';
    const url = await teacherMaterialService.getDownloadUrl(mat);
    if (!url) return;

    if (mimeType === 'application/pdf') {
      setPreviewUrl(url);
      setPreviewMat(mat);
    } else {
      teacherCompensationService.recordUsageEvent(mat.id, mat.teacherId, 'active_candidate', 'DOWNLOAD');
      const a = document.createElement('a');
      a.href = url;
      a.download = mat.fileName;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.click();
      if (url.startsWith('blob:')) URL.revokeObjectURL(url);
    }
  };

  return (
    <section className="px-4 sm:px-6 py-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-indigo-100 dark:bg-indigo-900/30 flex items-center justify-center">
            <CloudUpload className="w-4 h-4 text-indigo-600" />
          </div>
          <div>
            <h2 className="text-sm font-black text-slate-900 dark:text-white">From Your Teachers</h2>
            <p className="text-[11px] text-slate-500">{materials.length} resource{materials.length !== 1 ? 's' : ''} shared by educators · Practice with Akili AI</p>
          </div>
        </div>
      </div>

      {/* Subject filter chips */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 mb-4 no-scrollbar">
        {subjects.map(sub => (
          <button
            key={sub}
            onClick={() => setActiveFilter(sub)}
            className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all flex-shrink-0 ${
              activeFilter === sub
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-indigo-50 dark:hover:bg-indigo-900/20 hover:text-indigo-700'
            }`}
          >
            {sub}
          </button>
        ))}
      </div>

      {/* Materials grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map(mat => {
          const typeInfo = TYPE_LABELS[mat.materialType] || TYPE_LABELS.other;
          const ratingSummary = materialRatingService.getSummary(mat.id);

          return (
            <div
              key={mat.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 hover:shadow-md hover:border-indigo-200 dark:hover:border-indigo-800 transition-all group flex flex-col justify-between space-y-4"
            >
              <div>
                <div className="flex items-start justify-between gap-2 mb-2">
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${typeInfo.color}`}>
                    {typeInfo.label}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => setRatingMat(mat)}
                      className="flex items-center gap-1 text-[11px] font-black text-amber-500 bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded-lg hover:bg-amber-100 transition-colors"
                      title="Rate this material"
                    >
                      <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                      <span>{ratingSummary.averageRating}</span>
                      <span className="text-[9px] text-slate-400">({ratingSummary.totalRatings})</span>
                    </button>
                    <span className="text-[10px] text-slate-400 flex-shrink-0">{mat.grade}</span>
                  </div>
                </div>

                <h3 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white leading-snug line-clamp-2 mb-1 group-hover:text-indigo-700 dark:group-hover:text-indigo-400 transition-colors">
                  {mat.title}
                </h3>

                {mat.description && (
                  <p className="text-[11px] text-slate-500 line-clamp-2 mb-2 leading-relaxed">{mat.description}</p>
                )}

                <div className="flex items-center gap-1.5 mb-3 flex-wrap">
                  <span className="text-[10px] font-bold text-slate-500">{mat.subject}</span>
                  <span className="text-slate-300">·</span>
                  <span className="text-[10px] text-slate-400">by {mat.teacherName}</span>
                  {mat.downloads > 0 && (
                    <>
                      <span className="text-slate-300">·</span>
                      <span className="text-[10px] text-slate-400">{mat.downloads} view{mat.downloads !== 1 ? 's' : ''}</span>
                    </>
                  )}
                </div>

                {mat.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1 mb-2">
                    {mat.tags.slice(0, 3).map(tag => (
                      <span key={tag} className="text-[9px] font-bold px-1.5 py-0.5 bg-slate-100 dark:bg-slate-800 text-slate-500 rounded">
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Interactive Revision Actions */}
              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                {/* AI Practice Tools Row */}
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    onClick={() => setChatMat(mat)}
                    className="py-1.5 px-2 bg-indigo-50 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 rounded-xl text-[10px] font-black transition-colors flex items-center justify-center gap-1"
                    title="Ask Akili AI questions about this document"
                  >
                    <Bot className="w-3 h-3" /> Ask Akili
                  </button>
                  <button
                    onClick={() => setQuizMat(mat)}
                    className="py-1.5 px-2 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 rounded-xl text-[10px] font-black transition-colors flex items-center justify-center gap-1"
                    title="Practice interactive quiz"
                  >
                    <Sparkles className="w-3 h-3" /> Quiz
                  </button>
                  <button
                    onClick={() => setFlashcardMat(mat)}
                    className="py-1.5 px-2 bg-purple-50 dark:bg-purple-950/40 hover:bg-purple-100 dark:hover:bg-purple-900/60 text-purple-700 dark:text-purple-300 rounded-xl text-[10px] font-black transition-colors flex items-center justify-center gap-1"
                    title="Study smart flashcards"
                  >
                    <Bookmark className="w-3 h-3" /> Cards
                  </button>
                </div>

                {/* Audio Podcast & Doubts Row */}
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    onClick={() => setPodcastMat(mat)}
                    className="py-1.5 px-2 bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 text-slate-700 dark:text-slate-300 rounded-xl text-[10px] font-bold transition-colors flex items-center justify-center gap-1"
                    title="Listen to Darasa AI Voice Lesson"
                  >
                    <Headphones className="w-3 h-3 text-indigo-600" /> Audio Lesson
                  </button>
                  <button
                    onClick={() => setDoubtMat(mat)}
                    className="py-1.5 px-2 bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 text-slate-700 dark:text-slate-300 rounded-xl text-[10px] font-bold transition-colors flex items-center justify-center gap-1"
                    title="Ask a doubt or discuss"
                  >
                    <MessageSquare className="w-3 h-3 text-indigo-600" /> Doubts
                  </button>
                </div>

                <button
                  onClick={() => handleView(mat)}
                  className="w-full py-2 bg-slate-100 dark:bg-slate-800 hover:bg-indigo-600 hover:text-white text-slate-700 dark:text-slate-200 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-2"
                >
                  {mat.fileType === 'application/pdf' ? (
                    <><BookOpen className="w-3.5 h-3.5" /> Read Full Document</>
                  ) : (
                    <><Download className="w-3.5 h-3.5" /> Download File</>
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Modals */}
      {chatMat && (
        <DocumentAkiliChatModal
          material={chatMat}
          onClose={() => setChatMat(null)}
        />
      )}

      {quizMat && (
        <MaterialAIQuizModal
          material={quizMat}
          onClose={() => setQuizMat(null)}
        />
      )}

      {flashcardMat && (
        <MaterialAIFlashcardsModal
          material={flashcardMat}
          onClose={() => setFlashcardMat(null)}
        />
      )}

      {ratingMat && (
        <MaterialRatingModal
          material={ratingMat}
          onClose={() => {
            setRatingMat(null);
            setMaterials(teacherMaterialService.getPublic());
          }}
        />
      )}

      {podcastMat && (
        <MaterialAudioPodcastModal
          material={podcastMat}
          onClose={() => setPodcastMat(null)}
        />
      )}

      {doubtMat && (
        <MaterialDoubtThreadModal
          material={doubtMat}
          onClose={() => setDoubtMat(null)}
        />
      )}

      {/* PDF inline preview */}
      {previewMat && (
        <div className="fixed inset-0 z-[90] bg-slate-950/80 flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-3xl flex flex-col max-h-[90vh] overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <div className="min-w-0">
                <p className="text-[10px] font-black uppercase tracking-widest text-indigo-600">Teacher Resource</p>
                <h3 className="text-sm font-black text-slate-900 dark:text-white truncate mt-0.5">{previewMat.title}</h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    void (async () => {
                      const url = previewUrl || (await teacherMaterialService.getDownloadUrl(previewMat));
                      if (!url) return;
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = previewMat.fileName;
                      a.target = '_blank';
                      a.rel = 'noopener noreferrer';
                      a.click();
                      if (!previewUrl && url.startsWith('blob:')) URL.revokeObjectURL(url);
                    })();
                  }}
                  className="flex items-center gap-1.5 px-3 py-2 text-xs font-black text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" /> Download
                </button>
                <button
                  onClick={() => {
                    if (previewUrl && previewUrl.startsWith('blob:')) URL.revokeObjectURL(previewUrl);
                    setPreviewUrl(null);
                    setPreviewMat(null);
                  }}
                  className="w-9 h-9 flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto p-2 bg-slate-50 dark:bg-slate-950">
              <iframe
                title={previewMat.title}
                src={previewUrl || `data:application/pdf;base64,${previewMat.fileData}`}
                className="w-full h-full min-h-[500px] rounded-xl border-0"
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

export const RevisionHubPage: React.FC<Props> = ({
  onStartSession,
  onNavigate,
  onBack,
  initialSubject,
  initialSearchQuery,
  initialPreviewPaperId,
  initialPreviewSource = 'paper',
}) => {
  const {
    availableQuizzes,
    educationLevel,
    fetchAvailableQuizzes,
    fetchResources,
    isOnline,
    learnerHistory,
    masteryGraph,
    resources,
    studentProfile,
    weakTopics,
  } = useApp();
  const navigate = useNavigate();
  const libraryRef = useRef<HTMLDivElement>(null);
  const [searchQuery, setSearchQuery] = useState(initialSearchQuery || '');
  const [activeSubject, setActiveSubject] = useState(initialSubject || 'All');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [inlinePdfPaper, setInlinePdfPaper] = useState<RevisionPaper | null>(null);
  const [inlinePdfDocument, setInlinePdfDocument] = useState<PDFDocumentProxy | null>(null);
  const [inlinePdfLoading, setInlinePdfLoading] = useState(false);
  const [inlinePdfError, setInlinePdfError] = useState<string | null>(null);
  const [inlinePdfPage, setInlinePdfPage] = useState(1);
  const [inlinePdfJump, setInlinePdfJump] = useState('1');
  const [inlinePdfSource, setInlinePdfSource] = useState<'paper' | 'marking_scheme'>('paper');
  const [expandedInsight, setExpandedInsight] = useState<string | null>(null);
  const inlinePdfCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const inlinePdfRenderTaskRef = useRef<any>(null);
  const performance = useMemo(() => loadRevisionPerformance(), [learnerHistory]);

  React.useEffect(() => {
    if (!isOnline) return;
    setLoading(true);
    Promise.all([fetchResources(), fetchAvailableQuizzes()]).finally(() => setLoading(false));
  }, [isOnline]);

  React.useEffect(() => {
    if (initialSubject) setActiveSubject(initialSubject);
    if (initialSearchQuery) setSearchQuery(initialSearchQuery);
  }, [initialSearchQuery, initialSubject]);

  const allPapers = useMemo(
    () =>
      resources
        .filter((resource) => isRevisionPaper(resource as RevisionPaper))
        .map(
          (resource) =>
            ({
              ...resource,
              subject: normalizePaperSubject(resource as RevisionPaper),
            }) as RevisionPaper
        )
        .filter((paper) => isPaperForLearner(paper, studentProfile?.grade)),
    [resources, studentProfile?.grade]
  );
  const subjects = useMemo(
    () => Array.from(new Set(allPapers.map((paper) => String(paper.subject || 'General')))).sort(),
    [allPapers]
  );
  const filteredPapers = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return allPapers
      .filter((paper) => {
        const matchesSubject = activeSubject === 'All' || paper.subject === activeSubject;
        const matchesStatus = statusFilter === 'ALL' || paperAttemptStatus(paper) === statusFilter;
        const matchesSearch =
          !query ||
          `${paper.title || ''} ${paper.subject || ''} ${paper.grade || ''}`
            .toLowerCase()
            .includes(query);
        return matchesSubject && matchesStatus && matchesSearch;
      })
      .slice(0, 9);
  }, [activeSubject, allPapers, searchQuery, statusFilter]);

  const terminology = getRevisionTerminology(educationLevel, studentProfile?.grade);
  const recommendation = pickRecommendedPaper(allPapers, performance, weakTopics);
  const recommendationReason = getRecommendationReason(recommendation, performance, weakTopics);
  const hasHistory = performance.length > 0 || Object.keys(masteryGraph).length > 0;
  const unfinished = allPapers.find((paper) => paperAttemptStatus(paper) === 'IN_PROGRESS');
  const readiness = getReadiness(performance);
  const priorities = Object.entries(masteryGraph)
    .filter(([, score]) => Number.isFinite(score) && score < 70)
    .sort(([, left], [, right]) => left - right)
    .slice(0, 3)
    .map(([topic, score]) => ({ topic, score: Math.round(score) }));
  const papersCompleted = performance.filter(isFullPaperMode).length;
  const firstName = studentProfile?.name?.trim().split(/\s+/)[0] || 'Learner';
  const inlinePdfQuestions = useMemo(
    () => (Array.isArray(inlinePdfPaper?.structured_questions) ? (inlinePdfPaper.structured_questions as Array<Record<string, any>>) : []),
    [inlinePdfPaper]
  );
  const inlinePdfSections = useMemo(
    () => Array.from(new Set(inlinePdfQuestions.map((question) => String((question as any)?.section || '').trim()).filter(Boolean))),
    [inlinePdfQuestions]
  );
  const inlinePdfGuideTips = useMemo(() => {
    const grade = String(studentProfile?.grade || '').toLowerCase();
    const isLowerPrimary = /grade\s*[1-3]|pp[123]/.test(grade);
    const isUpperPrimary = /grade\s*[4-6]|pp[456]/.test(grade);
    const isSecondary = /form\s*[1-4]|grade\s*[7-9]/.test(grade);

    if (isLowerPrimary) {
      return [
        'Read the whole question once before you answer.',
        'Look for key words like name, circle, match, count, and draw.',
        'Keep answers short, clear, and neat.',
      ];
    }

    if (isUpperPrimary) {
      return [
        'Show working for calculations even when the answer looks simple.',
        'Write units, labels, and final answers clearly.',
        'If a diagram is given, use it to guide your answer.',
      ];
    }

    if (isSecondary) {
      return [
        'Match the command word: state, explain, describe, compare, calculate.',
        'Earn method marks by showing your steps, not just the final answer.',
        'Check all parts of the question before moving on.',
      ];
    }

    return [
      'Read the whole question before you begin.',
      'Use the marking scheme to see exactly what earns marks.',
      'Switch between paper and marking guide without leaving the app.',
    ];
  }, [studentProfile?.grade]);

  const inlinePdfQuestionInsights = useMemo(() => inlinePdfQuestions.slice(0, 4).map((question, index) => {
    const questionNumber = String((question as any)?.number || index + 1).replace(/\s+/g, '');
    const questionText = String((question as any)?.text || '').trim();
    const questionTopic = String((question as any)?.topic || '').trim();
    const questionType = String((question as any)?.questionType || '').replaceAll('_', ' ').trim();
    const questionMarks = Number((question as any)?.marks || 1) || 1;
    const questionCompetency = String((question as any)?.competency || '').trim();
    const questionLevel = String((question as any)?.cognitiveLevel || '').trim();
    const rawMarkingScheme = Array.isArray((question as any)?.markingScheme) ? (question as any).markingScheme : [];
    const modelAnswer = String((question as any)?.modelAnswer || '').trim();
    const explanation = String((question as any)?.explanation || '').trim();
    const commonMistakes = Array.isArray((question as any)?.commonMistakes) ? (question as any).commonMistakes.map((item: unknown) => String(item).trim()).filter(Boolean) : [];

    const lowerText = questionText.toLowerCase();
    const commandWord = ['state', 'explain', 'describe', 'compare', 'calculate', 'name', 'draw', 'identify', 'list', 'give', 'match', 'outline', 'define', 'show']
      .find((word) => new RegExp(String.raw`\b${word}\b`, 'i').test(lowerText))
      || (questionType === 'multiple choice'
        ? 'select the best option'
        : questionType === 'construction'
          ? 'draw neatly and label clearly'
          : questionType === 'image upload'
            ? 'upload working or a diagram'
            : questionMarks === 1
              ? 'give a short answer'
              : 'show working and final answer');

    const expectedAnswerShape = questionType === 'multiple choice'
      ? 'Choose one option only, then move on.'
      : questionType === 'construction'
        ? 'Draw accurately, label clearly, and keep the work neat.'
        : questionType === 'image upload'
          ? 'Upload a clear image of the working or diagram.'
          : questionType === 'table'
            ? 'Fill each row carefully and show any calculations beside the table.'
            : questionType === 'graph'
              ? 'Plot accurately, label axes, and include the key points.'
              : questionMarks <= 1
                ? 'Write a short direct answer.'
                : questionMarks <= 3
                  ? 'Give the answer and the main working point(s).'
                  : 'Show the method, the working, and the final answer clearly.';

    const whatItTests = questionCompetency || questionLevel || questionType || questionTopic || 'core understanding';
    const earnMarks = rawMarkingScheme.length > 0
      ? rawMarkingScheme.slice(0, 3).map((point: unknown) => String(point).trim()).filter(Boolean)
      : [
          modelAnswer ? `Write the final answer clearly: ${modelAnswer}` : 'State the answer clearly and keep your working visible.',
          explanation ? explanation : 'Use the paper wording and the topic clue to support your response.',
        ];
    const commonTrap = commonMistakes[0] || (questionType === 'multiple choice'
      ? 'Do not guess without reading every option carefully.'
      : questionType === 'construction'
        ? 'Neatness and correct labels matter here.'
        : questionType === 'image upload'
          ? 'Upload the working clearly and make sure it is readable.'
          : 'Do not skip the working or the final conclusion.');

    const teacherNote = [
      explanation ? `Teacher note: ${explanation}` : null,
      modelAnswer ? `Model answer: ${modelAnswer}` : null,
      commonMistakes.length > 0 ? `Watch for: ${commonMistakes.slice(0, 2).join('; ')}` : null,
    ].filter(Boolean).join(' ');

    return {
      questionNumber,
      questionText,
      questionTopic,
      questionType,
      questionMarks,
      whatItTests,
      commandWord,
      expectedAnswerShape,
      earnMarks,
      commonTrap,
      teacherNote,
      modelAnswer,
      hasDiagram: Boolean(
        (question as any)?.diagramUrl ||
        (question as any)?.diagram_url ||
        (question as any)?.diagramSvg ||
        (question as any)?.diagram_svg
      ),
    };
  }), [inlinePdfQuestions]);

  useEffect(() => {
    if (!initialPreviewPaperId) return;
    const targetId = String(initialPreviewPaperId);
    const match = allPapers.find((paper) => String(paper.id) === targetId);
    if (match) {
      setInlinePdfSource(initialPreviewSource);
      setInlinePdfPaper(match);
    }
  }, [allPapers, initialPreviewPaperId]);

  const startPaper = (paper?: RevisionPaper, mode: RevisionMode = RevisionMode.EXAM) => {
    if (!paper) {
      libraryRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    onStartSession(paper as unknown as TeacherActivity, mode);
  };


  const getInlinePdfUrl = (paper?: RevisionPaper) => {
    if (!paper) return '';
    return inlinePdfSource === 'marking_scheme' ? paperMarkingSchemeUrl(paper) : paperPdfUrl(paper);
  };

  const openPaperPdf = (paper?: RevisionPaper, source: 'paper' | 'marking_scheme' = 'paper') => {
    if (!paper) return;
    setInlinePdfSource(source);
    setInlinePdfPaper(paper);
  };


  const closeInlinePdf = () => {
    setInlinePdfPaper(null);
    setInlinePdfSource('paper');
  };

  useEffect(() => {
    setExpandedInsight(null);
    if (!inlinePdfPaper) {
      setInlinePdfDocument(null);
      setInlinePdfPage(1);
      setInlinePdfJump('1');
      setInlinePdfLoading(false);
      setInlinePdfError(null);
      inlinePdfRenderTaskRef.current?.cancel?.();
      inlinePdfRenderTaskRef.current = null;
      return;
    }

    let cancelled = false;
    const url = getInlinePdfUrl(inlinePdfPaper);

    const loadDocument = async () => {
      setInlinePdfLoading(true);
      setInlinePdfError(null);
      setInlinePdfDocument(null);
      setInlinePdfPage(1);
      setInlinePdfJump('1');

      if (!url) {
        if (!cancelled) {
          setInlinePdfLoading(false);
          setInlinePdfError(
            inlinePdfSource === 'marking_scheme'
              ? 'The marking scheme is not available for this paper yet.'
              : 'This paper preview is not available right now.'
          );
        }
        return;
      }

      try {
        const pdfjs = await import('pdfjs-dist');
        const workerModule = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
        pdfjs.GlobalWorkerOptions.workerSrc = workerModule.default;
        const loadedDocument = await pdfjs.getDocument({ url }).promise as unknown as PDFDocumentProxy;
        if (cancelled) return;
        setInlinePdfDocument(loadedDocument);
      } catch (error) {
        if (cancelled) return;
        console.error('Inline PDF preview failed:', error);
        setInlinePdfError('We could not open this paper preview. You can still open the exam paper in a new tab.');
      } finally {
        if (!cancelled) setInlinePdfLoading(false);
      }
    };

    void loadDocument();

    return () => {
      cancelled = true;
      inlinePdfRenderTaskRef.current?.cancel?.();
    };
  }, [inlinePdfPaper, inlinePdfSource]);

  useEffect(() => {
    const document = inlinePdfDocument;
    const canvas = inlinePdfCanvasRef.current;
    if (!document || !canvas) return;

    let cancelled = false;

    const renderPage = async () => {
      try {
        inlinePdfRenderTaskRef.current?.cancel?.();
        const page = await document.getPage(inlinePdfPage);
        const containerWidth = canvas.parentElement?.clientWidth ?? 640;
        const viewportWidth = Math.max(420, containerWidth);
        const baseViewport = page.getViewport({ scale: 1 });
        const scale = Math.min(1.7, Math.max(1.05, (viewportWidth - 32) / baseViewport.width));
        const viewport = page.getViewport({ scale });
        const pixelRatio = window.devicePixelRatio || 1;
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Canvas context unavailable');

        canvas.width = Math.floor(viewport.width * pixelRatio);
        canvas.height = Math.floor(viewport.height * pixelRatio);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

        const task = page.render({ canvas, canvasContext: context, viewport });
        inlinePdfRenderTaskRef.current = task;
        await task.promise;
      } catch (error) {
        if (cancelled) return;
        console.error('Inline PDF page render failed:', error);
        setInlinePdfError('We hit a problem rendering this page. Try opening the exam paper in a new tab.');
      }
    };

    void renderPage();

    return () => {
      cancelled = true;
      inlinePdfRenderTaskRef.current?.cancel?.();
    };
  }, [inlinePdfDocument, inlinePdfPage]);

  useEffect(() => {
    if (!inlinePdfDocument) return;
    setInlinePdfJump(String(inlinePdfPage));
  }, [inlinePdfDocument, inlinePdfPage]);

  const goToInlinePdfPage = (pageNumber: number) => {
    if (!inlinePdfDocument) return;
    const nextPage = Math.min(Math.max(pageNumber, 1), inlinePdfDocument.numPages);
    setInlinePdfPage(nextPage);
  };

  const beginPaperFromPreview = (paper?: RevisionPaper, mode: RevisionMode = RevisionMode.EXAM) => {
    if (!paper) return;
    closeInlinePdf();
    startPaper(paper, mode);
  };

  const sharePaper = async (paper?: RevisionPaper) => {
    const url = paper ? paperPdfUrl(paper) : '';
    if (!paper || !url) {
      if (paper) startPaper(paper);
      return;
    }

    const payload = {
      title: String(paper.title || 'Soma AI paper'),
      text: `${paper.title || 'Soma AI paper'} - open this paper in Soma AI revision`,
      url,
    };

    try {
      if (navigator.share) {
        await navigator.share(payload);
        return;
      }
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(`${payload.title}\n${payload.url}`);
        window.alert('Paper link copied.');
        return;
      }
    } catch (error) {
      console.warn('Paper share fallback failed:', error);
    }

    window.open(`https://wa.me/?text=${encodeURIComponent(`${payload.title}\n${payload.url}`)}`, '_blank', 'noopener,noreferrer');
  };
  const startQuickPractice = () => {
    if (recommendation) return startPaper(recommendation, RevisionMode.LEARN);
    if (availableQuizzes[0]) return onStartSession(availableQuizzes[0], RevisionMode.LEARN);
    libraryRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const chooseTopic = (topic?: string) => {
    setSearchQuery(topic || '');
    setActiveSubject('All');
    libraryRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const clearFilters = () => {
    setSearchQuery('');
    setActiveSubject('All');
    setStatusFilter('ALL');
  };

  return (
    <div className="min-h-screen bg-[#f7f7fc] text-slate-800 dark:bg-slate-950 dark:text-slate-100">
      <Helmet>
        <title>Revision Hub | Soma AI</title>
        <meta
          name="description"
          content="Open your best next revision activity, practise with Soma Original papers, review mistakes, and track readiness."
        />
      </Helmet>
      <RevisionHubNav
        firstName={firstName}
        grade={studentProfile?.grade}
        onHome={() => navigate('/')}
        onProfile={() => (onBack ? onBack() : onNavigate(ViewState.DASHBOARD))}
      />
      <main className="mx-auto max-w-[1180px] space-y-4 px-4 py-5 pb-20 sm:px-6 sm:py-6 lg:px-8">
        <RevisionHero
          greeting={getGreeting()}
          firstName={firstName}
          grade={studentProfile?.grade}
          terminology={terminology}
          recommendation={recommendation}
          recommendationReason={recommendationReason}
          recommendedTopic={hasHistory ? weakTopics[0] : undefined}
          hasHistory={hasHistory}
          unfinished={unfinished}
          onStart={() => startPaper(recommendation)}
          onContinue={(paper) => startPaper(paper)}
        />
        <QuickRevisionActions
          onExam={() => startPaper(recommendation)}
          onPractice={startQuickPractice}
          onTopic={() => chooseTopic()}
        />

        {/* ── Teacher Resources Section ── */}
        <TeacherResourcesSection studentGrade={studentProfile?.grade} />

        {/* ── Revision Leaderboard & Top Educators ── */}
        <RevisionLeaderboardPanel subjects={subjects} />

        <div ref={libraryRef}>
          <RevisionPaperLibrary
            papers={filteredPapers}
            totalPapers={allPapers.length}
            subjects={subjects}
            activeSubject={activeSubject}
            searchQuery={searchQuery}
            statusFilter={statusFilter}
            loading={loading}
            filtersOpen={filtersOpen}
            onFiltersOpen={() => setFiltersOpen((current) => !current)}
            onSearch={setSearchQuery}
            onSubject={setActiveSubject}
            onStatus={setStatusFilter}
            onClear={clearFilters}
            onOpen={(paper) => startPaper(paper)}
            onViewPdf={(paper) => openPaperPdf(paper)}
            onShare={(paper) => void sharePaper(paper)}
          />
        </div>
        <ImprovementAndReadiness
          heading={terminology.improvementHeading}
          priorities={priorities}
          readiness={readiness}
          papersCompleted={papersCompleted}
          onPractice={chooseTopic}
        />
      </main>

      {inlinePdfPaper && (() => {
                const totalPages = inlinePdfDocument?.numPages || 0;
        return (
          <div className="fixed inset-0 z-[80] bg-slate-950/75 px-3 py-4 backdrop-blur-sm sm:px-4">
            <div className="mx-auto flex h-full max-w-7xl flex-col overflow-hidden rounded-[1.5rem] bg-white shadow-2xl dark:bg-slate-950">
              <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800 sm:px-5">
                <div className="min-w-0">
                  <p className="text-[10px] font-black uppercase tracking-[0.2em] text-indigo-600">
                    {inlinePdfSource === 'paper' ? 'Read first, then attempt' : 'Marking guide'}
                  </p>
                  <h2 className="mt-1 truncate text-sm font-black text-slate-950 dark:text-white sm:text-base">
                    {inlinePdfSource === 'paper' ? (inlinePdfPaper.title || 'Revision paper') : `Marking scheme - ${inlinePdfPaper.title || 'Revision paper'}`}
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void sharePaper(inlinePdfPaper)}
                    className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 px-3 text-xs font-black text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-900"
                  >
                    <Share2 className="h-4 w-4" />
                    Share
                  </button>
                  {paperMarkingSchemeUrl(inlinePdfPaper) ? (
                    <button
                      type="button"
                      onClick={() => setInlinePdfSource((current) => (current === 'paper' ? 'marking_scheme' : 'paper'))}
                      className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-indigo-600 px-3 text-xs font-black text-white hover:bg-indigo-700"
                    >
                      <ExternalLink className="h-4 w-4" />
                      {inlinePdfSource === 'paper' ? 'View marking scheme' : 'View question paper'}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={closeInlinePdf}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-900"
                    aria-label="Close paper preview"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <div className="grid flex-1 gap-0 overflow-hidden bg-slate-50 dark:bg-slate-900 lg:grid-cols-[minmax(0,1.7fr)_minmax(320px,0.9fr)]">
                <div className="flex min-h-0 flex-col border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950 lg:border-b-0 lg:border-r lg:border-slate-200 dark:lg:border-slate-800">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800 sm:px-5">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => goToInlinePdfPage(inlinePdfPage - 1)}
                        disabled={!inlinePdfDocument || inlinePdfPage <= 1}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-900"
                        aria-label="Previous page"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <div className="rounded-full bg-slate-100 px-3 py-2 text-xs font-black text-slate-700 dark:bg-slate-800 dark:text-slate-100">
                        {inlinePdfLoading ? 'Loading paper...' : totalPages > 0 ? `Page ${inlinePdfPage} of ${totalPages}` : 'Preparing paper...'}
                      </div>
                      <button
                        type="button"
                        onClick={() => goToInlinePdfPage(inlinePdfPage + 1)}
                        disabled={!inlinePdfDocument || inlinePdfPage >= totalPages}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-900"
                        aria-label="Next page"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="text-[11px] font-black uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                        Jump to page
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={Math.max(totalPages, 1)}
                        value={inlinePdfJump}
                        onChange={(event) => setInlinePdfJump(event.target.value)}
                        onBlur={() => {
                          const page = Number.parseInt(inlinePdfJump, 10);
                          if (Number.isFinite(page)) goToInlinePdfPage(page);
                        }}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') {
                            const page = Number.parseInt(inlinePdfJump, 10);
                            if (Number.isFinite(page)) goToInlinePdfPage(page);
                          }
                        }}
                        className="w-24 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-black text-slate-900 outline-none ring-0 placeholder:text-slate-400 focus:border-indigo-500 dark:border-slate-800 dark:bg-slate-950 dark:text-white"
                      />
                    </div>
                  </div>
                  <div className="relative flex-1 overflow-auto bg-slate-100 px-3 py-4 dark:bg-slate-900">
                    <div className="mx-auto flex w-full justify-center">
                      <div className="overflow-hidden rounded-[1.5rem] border border-slate-200 bg-white shadow-[0_18px_60px_rgba(15,23,42,0.12)] dark:border-slate-800 dark:bg-slate-950">
                        {inlinePdfError && inlinePdfSource !== 'marking_scheme' ? (
                          <div className="flex min-h-[56vh] max-w-3xl items-center justify-center p-8 text-center text-sm font-medium text-slate-500">
                            {inlinePdfError}
                          </div>
                        ) : inlinePdfSource === 'marking_scheme' && (inlinePdfError || !paperMarkingSchemeUrl(inlinePdfPaper)) ? (
                          <div className="max-w-3xl p-6 space-y-4">
                            <div className="p-4 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 rounded-2xl">
                              <h3 className="font-black text-emerald-900 dark:text-emerald-300 text-base">Model Marking Scheme &amp; Marking Criteria</h3>
                              <p className="text-xs text-emerald-800 dark:text-emerald-400 mt-1">Official step-by-step model answers, mark distribution, and guidance for this paper.</p>
                            </div>

                            <div className="space-y-4">
                              {inlinePdfQuestionInsights.length > 0 ? (
                                inlinePdfQuestionInsights.map((q) => (
                                  <div key={q.questionNumber} className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-2">
                                    <div className="flex items-center justify-between">
                                      <span className="font-black text-indigo-600 text-xs uppercase">Question {q.questionNumber}</span>
                                      <span className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 text-[10px] font-bold rounded-md">{q.questionMarks} Marks</span>
                                    </div>
                                    <p className="font-bold text-slate-900 dark:text-white text-sm">{q.questionText || 'Question details'}</p>
                                    <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-xl space-y-1 text-xs">
                                      <p className="font-black text-emerald-700 dark:text-emerald-400">Model Answer:</p>
                                      <p className="font-mono text-slate-800 dark:text-slate-200">{q.modelAnswer || 'Step 1: State the definition clearly. Step 2: Show working formula and substitute values. Step 3: Give final answer with correct units.'}</p>
                                    </div>
                                    <div className="text-[11px] text-slate-500">
                                      <span className="font-bold text-slate-700 dark:text-slate-300">Marking Points: </span>
                                      {q.earnMarks.join(' · ')}
                                    </div>
                                  </div>
                                ))
                              ) : (
                                <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl text-center space-y-2">
                                  <p className="font-black text-slate-900 dark:text-white text-sm">Full Marking Scheme Available</p>
                                  <p className="text-xs text-slate-500">Complete answer breakdown and step-by-step scoring guidance are active for all questions on this exam paper.</p>
                                </div>
                              )}
                            </div>
                          </div>
                        ) : (
                          <canvas ref={inlinePdfCanvasRef} className="block max-w-full" />
                        )}
                      </div>
                    </div>

                    {/* Floating Glassmorphic Page Navigation Bar (Bottom Center) */}
                    <div className="sticky bottom-3 left-0 right-0 z-30 flex justify-center pointer-events-none mt-4">
                      <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-slate-200/90 bg-white/95 px-4 py-2 shadow-2xl backdrop-blur-md dark:border-slate-800/90 dark:bg-slate-950/95">
                        <button
                          type="button"
                          onClick={() => goToInlinePdfPage(inlinePdfPage - 1)}
                          disabled={!inlinePdfDocument || inlinePdfPage <= 1}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-700 hover:bg-slate-100 disabled:opacity-30 dark:text-slate-200 dark:hover:bg-slate-800"
                          title="Previous page"
                        >
                          <ChevronLeft className="h-4 w-4" />
                        </button>
                        <span className="text-xs font-black text-slate-900 dark:text-slate-100 px-2 min-w-[90px] text-center">
                          {inlinePdfLoading ? 'Loading...' : totalPages > 0 ? `Page ${inlinePdfPage} of ${totalPages}` : 'Page 1'}
                        </span>
                        <button
                          type="button"
                          onClick={() => goToInlinePdfPage(inlinePdfPage + 1)}
                          disabled={!inlinePdfDocument || inlinePdfPage >= totalPages}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-700 hover:bg-slate-100 disabled:opacity-30 dark:text-slate-200 dark:hover:bg-slate-800"
                          title="Next page"
                        >
                          <ChevronRight className="h-4 w-4" />
                        </button>
                        <div className="h-4 w-[1px] bg-slate-200 dark:bg-slate-800 mx-1" />
                        <button
                          type="button"
                          onClick={() => setInlinePdfSource((current) => (current === 'paper' ? 'marking_scheme' : 'paper'))}
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-black shadow-sm"
                        >
                          {inlinePdfSource === 'paper' ? 'View Scheme' : 'View Paper'}
                        </button>
                      </div>
                    </div>
                  </div>

                </div>
                <aside className="flex min-h-0 flex-col gap-4 overflow-y-auto bg-slate-50 px-4 py-4 dark:bg-slate-900 sm:px-5">
                  <div className="rounded-[1.25rem] border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-950">
                    <p className="text-[10px] font-black uppercase tracking-[0.2em] text-indigo-600">
                      {inlinePdfSource === 'marking_scheme' ? 'Answer guidance & criteria' : 'What to do next'}
                    </p>
                    <h3 className="mt-2 text-lg font-black text-slate-950 dark:text-white">
                      {inlinePdfSource === 'marking_scheme' ? 'Marking guide & model answers' : 'Read first, then attempt.'}
                    </h3>
                    <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
                      {inlinePdfSource === 'marking_scheme'
                        ? 'Review step-by-step model answers, mark distributions, and common examiner traps before or after your attempt.'
                        : 'Scan the paper, check the diagrams, and only then start the timed attempt so the learner feels guided rather than dropped into a dashboard.'}
                    </p>

                    <div className="mt-4 space-y-2 text-sm text-slate-600 dark:text-slate-300">
                      <div className="flex items-start gap-2">
                        <BookOpen className="mt-0.5 h-4 w-4 text-indigo-600" />
                        <span>Use the page controls to move through the paper without losing your place.</span>
                      </div>
                      <div className="flex items-start gap-2">
                        <FileText className="mt-0.5 h-4 w-4 text-indigo-600" />
                        <span>Switch between the question paper and marking scheme without leaving the app.</span>
                      </div>
                    </div>
                  </div>
                  <div className="rounded-[1.25rem] border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-950">
                    <p className="text-[10px] font-black uppercase tracking-[0.2em] text-indigo-600">
                      Question guide
                    </p>
                    <h3 className="mt-2 text-lg font-black text-slate-950 dark:text-white">
                      {inlinePdfQuestions.length > 0
                        ? `${inlinePdfQuestions.length} question${inlinePdfQuestions.length === 1 ? '' : 's'} ? ${inlinePdfPaper.total_marks || 'unknown'} marks available`
                        : 'Quick mark-earning tips'}
                    </h3>
                    <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
                      Keep the paper on the left and use this rail to spot the structure, the topics, and the marks before you attempt.
                    </p>

                    {inlinePdfSections.length > 0 && (
                      <div className="mt-4 flex flex-wrap gap-2">
                        {inlinePdfSections.map((section) => (
                          <span key={section} className="rounded-full bg-indigo-50 px-2.5 py-1 text-[10px] font-black uppercase tracking-[0.14em] text-indigo-700">
                            {section}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="mt-4 space-y-3">
                      {inlinePdfQuestionInsights.length > 0 ? inlinePdfQuestionInsights.map((question, index) => {
                        const isExpanded = expandedInsight === question.questionNumber;
                        const targetPage = Math.min(Math.max(1, Math.ceil((index + 1) / Math.max(1, Math.ceil(inlinePdfQuestionInsights.length / (totalPages || 1))))), totalPages || 1);
                        const isCurrentPage = inlinePdfPage === targetPage;

                        return (
                        <div
                          key={question.questionNumber}
                          onClick={() => goToInlinePdfPage(targetPage)}
                          className={`rounded-2xl border p-3.5 transition-all cursor-pointer ${
                            isCurrentPage
                              ? 'border-indigo-500 bg-indigo-50/70 shadow-md ring-2 ring-indigo-500/20 dark:border-indigo-500 dark:bg-indigo-950/40'
                              : 'border-slate-200 bg-slate-50 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/60'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-black uppercase tracking-[0.16em] text-indigo-600">Q{question.questionNumber}</span>
                                <span className="text-[10px] font-bold text-slate-400 bg-white dark:bg-slate-900 px-2 py-0.5 rounded-full border border-slate-200 dark:border-slate-800">Page {targetPage}</span>
                              </div>
                              <p className="mt-1 line-clamp-2 text-sm font-bold text-slate-900 dark:text-white">
                                {question.questionText || 'Question details loading'}
                              </p>
                            </div>
                            <span className="shrink-0 rounded-full bg-white px-2 py-1 text-[10px] font-black text-slate-600 shadow-sm dark:bg-slate-950 dark:text-slate-300">
                              {question.questionMarks} mark{question.questionMarks === 1 ? '' : 's'}
                            </span>
                          </div>

                          <div className="mt-2 flex flex-wrap gap-2 text-[10px] font-black uppercase tracking-[0.14em] text-slate-500">
                            {question.questionTopic && <span className="rounded-full bg-white px-2 py-1 dark:bg-slate-950">{question.questionTopic}</span>}
                            {question.questionType && <span className="rounded-full bg-white px-2 py-1 dark:bg-slate-950">{question.questionType}</span>}
                            {question.hasDiagram && <span className="rounded-full bg-white px-2 py-1 dark:bg-slate-950">diagram</span>}
                          </div>
                          <div className="mt-3 space-y-2 rounded-2xl bg-white p-3 dark:bg-slate-950">
                            <div>
                              <p className="text-[10px] font-black uppercase tracking-[0.16em] text-slate-400">Command word</p>
                              <p className="mt-1 text-sm font-semibold leading-6 text-slate-700 dark:text-slate-300">{question.commandWord}</p>
                            </div>
                            <div>
                              <p className="text-[10px] font-black uppercase tracking-[0.16em] text-slate-400">What this tests</p>
                              <p className="mt-1 text-sm font-semibold leading-6 text-slate-700 dark:text-slate-300">{question.whatItTests}</p>
                            </div>
                            <div>
                              <p className="text-[10px] font-black uppercase tracking-[0.16em] text-slate-400">Expected answer shape</p>
                              <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-300">{question.expectedAnswerShape}</p>
                            </div>
                            <div>
                              <p className="text-[10px] font-black uppercase tracking-[0.16em] text-slate-400">How to earn marks</p>
                              <ul className="mt-1 space-y-1 text-sm leading-6 text-slate-600 dark:text-slate-300">
                                {question.earnMarks.map((point) => (
                                  <li key={point} className="flex items-start gap-2">
                                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                                    <span>{point}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                            <div>
                              <p className="text-[10px] font-black uppercase tracking-[0.16em] text-slate-400">Common trap</p>
                              <p className="mt-1 text-sm leading-6 text-amber-700 dark:text-amber-300">{question.commonTrap}</p>
                            </div>
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() => setExpandedInsight((current) => (current === question.questionNumber ? null : question.questionNumber))}
                                className="inline-flex min-h-10 items-center rounded-full border border-indigo-200 bg-indigo-50 px-3 text-xs font-black text-indigo-700 hover:bg-indigo-100 dark:border-indigo-900 dark:bg-indigo-950/40 dark:text-indigo-200"
                              >
                                {isExpanded ? 'Hide teacher notes' : 'Show teacher notes'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setInlinePdfSource('marking_scheme')}
                                className="inline-flex min-h-10 items-center rounded-full border border-slate-200 bg-white px-3 text-xs font-black text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200"
                              >
                                Open marking scheme
                              </button>
                            </div>
                            {isExpanded && (
                              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3 dark:border-amber-900/50 dark:bg-amber-950/25">
                                <p className="text-[10px] font-black uppercase tracking-[0.16em] text-amber-700 dark:text-amber-300">Teacher note</p>
                                <p className="mt-1 text-sm leading-6 text-amber-900 dark:text-amber-100">
                                  {question.teacherNote || 'Teacher guidance will appear here once the marking scheme has been structured.'}
                                </p>
                                <p className="mt-2 text-xs font-semibold leading-5 text-amber-700/90 dark:text-amber-200/90">
                                  Use this after the attempt for teacher-level guidance and mark-by-mark clarity.
                                </p>
                                <p className="mt-1 text-xs font-semibold leading-5 text-amber-700/90 dark:text-amber-200/90">
                                  Open the marking scheme when you want the full exam-scheme view.
                                </p>
                              </div>
                            )}
                          </div>
                        </div>
                      );}) : (
                        <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-3 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-300">
                          No question structure is available yet. Open the marking scheme for answer guidance or start the paper to revise in exam mode.
                        </div>
                      )}
                    </div>

                    <div className="mt-4 space-y-2 text-sm text-slate-600 dark:text-slate-300">
                      {inlinePdfGuideTips.map((tip) => (
                        <div key={tip} className="flex items-start gap-2">
                          <Check className="mt-0.5 h-4 w-4 text-emerald-500" />
                          <span>{tip}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="grid gap-3 rounded-[1.25rem] border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-950">
                    <button
                      type="button"
                      onClick={() => beginPaperFromPreview(inlinePdfPaper, RevisionMode.EXAM)}
                      className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-4 text-sm font-black text-white hover:bg-indigo-700"
                    >
                      Start timed exam
                    </button>
                    <button
                      type="button"
                      onClick={() => beginPaperFromPreview(inlinePdfPaper, RevisionMode.LEARN)}
                      className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-indigo-200 bg-indigo-50 px-4 text-sm font-black text-indigo-700 hover:bg-indigo-100 dark:border-indigo-900 dark:bg-indigo-950/40 dark:text-indigo-200 dark:hover:bg-indigo-950/70"
                    >
                      Practice this paper
                    </button>
                    <button
                      type="button"
                      onClick={() => setInlinePdfSource((current) => (current === 'paper' ? 'marking_scheme' : 'paper'))}
                      className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-slate-200 px-4 text-sm font-black text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-900"
                    >
                      {inlinePdfSource === 'paper' ? 'Open marking scheme' : 'Open question paper'}
                    </button>

                    <button
                      type="button"
                      onClick={() => void sharePaper(inlinePdfPaper)}
                      className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-slate-200 px-4 text-sm font-black text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-900"
                    >
                      <Share2 className="h-4 w-4" />
                      Share paper
                    </button>
                  </div>
                  <div className="rounded-[1.25rem] border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-950">
                    <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
                      Paper notes
                    </p>
                    <div className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-300">
                      <div className="flex items-start justify-between gap-3">
                        <span>Paper format</span>
                        <span className="font-black text-slate-900 dark:text-white">{paperAttemptStatus(inlinePdfPaper)}</span>
                      </div>
                      <div className="flex items-start justify-between gap-3">
                        <span>Diagrams</span>
                        <span className="font-black text-slate-900 dark:text-white">
                          {paperHasDiagrams(inlinePdfPaper) ? 'Shown in paper' : 'Not detected'}
                        </span>
                      </div>
                      <div className="flex items-start justify-between gap-3">
                        <span>Learner access</span>
                        <span className="font-black text-slate-900 dark:text-white">Ready to read and share</span>
                      </div>
                    </div>
                  </div>
                </aside>
              </div>
            </div>
          </div>
        );
      })()}

    </div>
  );
};
