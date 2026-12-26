import React, { useState, useEffect } from 'react';
import {
  Sparkles, X, CheckCircle2, XCircle, AlertCircle, Award,
  HelpCircle, ChevronRight, RotateCcw, BarChart3, Check
} from 'lucide-react';
import { TeacherMaterial } from '../features/teacher/TeacherMaterialUploadView';
import { materialAIGeneratorService, MaterialQuiz } from '../services/materialAIGeneratorService';
import { teacherCompensationService } from '../services/teacherCompensationService';
import { useApp } from '../context/AppContext';
import {
  calculateLevel,
  calculateStreak,
  calculateTotalXP,
  getAchievementMessage,
  XP_RULES,
} from '../services/gamificationService';
import { LearnerActivity } from '../types';
import { revisionLeaderboardService } from '../services/revisionLeaderboardService';

interface MaterialAIQuizModalProps {
  material: TeacherMaterial;
  onClose: () => void;
}

export const MaterialAIQuizModal: React.FC<MaterialAIQuizModalProps> = ({ material, onClose }) => {
  const { saveActivity, learnerHistory, studentProfile, userId } = useApp();
  const [quiz, setQuiz] = useState<MaterialQuiz | null>(null);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const [score, setScore] = useState(0);
  const [xpAwarded, setXpAwarded] = useState(0);
  const [achievementBadge, setAchievementBadge] = useState('');
  const [generationError, setGenerationError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setGenerationError(null);
    void materialAIGeneratorService.generateQuiz(material)
      .then(generated => { if (active) setQuiz(generated); })
      .catch(error => { if (active) setGenerationError(error instanceof Error ? error.message : 'Quiz generation failed.'); });

    // Track usage points for the educator
    teacherCompensationService.recordUsageEvent(
      material.id,
      material.teacherId,
      'active_candidate',
      'QUIZ_ATTEMPT'
    );
    return () => { active = false; };
  }, [material]);

  const handleSelect = (qIdx: number, optIdx: number) => {
    if (submitted) return;
    setSelectedAnswers(prev => ({ ...prev, [qIdx]: optIdx }));
  };

  const handleSubmit = () => {
    if (!quiz) return;
    let earned = 0;
    quiz.questions.forEach((q, idx) => {
      if (selectedAnswers[idx] === q.correctIndex) {
        earned += q.marks;
      }
    });
    setScore(earned);
    setSubmitted(true);

    const pct = quiz.totalMarks > 0 ? Math.round((earned / quiz.totalMarks) * 100) : 0;
    const xp = XP_RULES.QUIZ_COMPLETION + (pct >= 100 ? XP_RULES.PERFECT_SCORE_BONUS : 0);
    setXpAwarded(xp);
    setAchievementBadge(getAchievementMessage('QUIZ', pct));

    const activity: LearnerActivity = {
      id: `mat_quiz_${Date.now()}`,
      type: 'QUIZ',
      topic: `${material.subject}: ${material.title}`,
      date: new Date().toISOString(),
      score: pct,
      details: `Teacher Material Quiz (${earned}/${quiz.totalMarks} marks)`,
    };
    void saveActivity(activity);

    revisionLeaderboardService.recordQuizScore({
      learnerId: userId || studentProfile?.id || 'local_candidate',
      learnerName: studentProfile?.name || 'Candidate',
      subject: material.subject,
      materialId: material.id,
      scorePercent: pct,
      xpEarned: xp,
    });

    // Record session completion bonus points
    teacherCompensationService.recordUsageEvent(
      material.id,
      material.teacherId,
      'active_candidate',
      'QUIZ_ATTEMPT'
    );
  };

  const handleRetake = () => {
    setSelectedAnswers({});
    setSubmitted(false);
    setScore(0);
    setXpAwarded(0);
    setAchievementBadge('');
  };

  if (!quiz) return (
    <div className="fixed inset-0 z-[100] bg-slate-950/80 flex items-center justify-center p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-3xl bg-white p-8 text-center shadow-2xl dark:bg-slate-900">
        <Sparkles className="mx-auto mb-4 h-8 w-8 animate-pulse text-indigo-600" />
        <p className="font-black text-slate-900 dark:text-white">{generationError || 'Reading the source and building a grounded quiz…'}</p>
        {generationError && <button onClick={onClose} className="mt-5 rounded-xl bg-slate-900 px-5 py-2 text-xs font-black text-white">Close</button>}
      </div>
    </div>
  );

  const totalQuestions = quiz.questions.length;
  const answeredCount = Object.keys(selectedAnswers).length;
  const percentage = quiz.totalMarks > 0 ? Math.round((score / quiz.totalMarks) * 100) : 0;
  const levelInfo = calculateLevel(calculateTotalXP(learnerHistory));
  const currentStreak = calculateStreak(learnerHistory);

  return (
    <div className="fixed inset-0 z-[100] bg-slate-950/80 flex items-center justify-center p-4 backdrop-blur-sm overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl w-full max-w-3xl max-h-[90vh] overflow-hidden flex flex-col border border-slate-200 dark:border-slate-800 animate-in fade-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-800/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-600 flex items-center justify-center text-white shadow-md shadow-indigo-200 dark:shadow-none">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-black text-slate-900 dark:text-white">AI Revision Quiz</h3>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-300">
                  {material.grade} · {material.subject}
                </span>
              </div>
              <p className="text-xs text-slate-500 truncate max-w-md mt-0.5">
                Generated from &ldquo;{material.title}&rdquo;
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-slate-600 dark:hover:text-white flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content stream */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          
          {/* Result banner if submitted */}
          {submitted && (
            <div className={`p-6 rounded-3xl border flex flex-col sm:flex-row items-center justify-between gap-4 animate-in fade-in ${
              percentage >= 70
                ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800'
                : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800'
            }`}>
              <div className="flex items-center gap-4">
                <div className={`w-14 h-14 rounded-2xl flex items-center justify-center text-white shrink-0 ${
                  percentage >= 70 ? 'bg-emerald-600' : 'bg-amber-600'
                }`}>
                  <Award className="w-7 h-7" />
                </div>
                <div>
                  <h4 className="text-base font-black text-slate-900 dark:text-white">
                    {percentage >= 70 ? '🎉 Outstanding Revision Performance!' : '📖 Good Effort! Review the Explanations Below.'}
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                    You scored <strong>{score}</strong> out of <strong>{quiz.totalMarks}</strong> marks ({percentage}%).
                  </p>
                  {xpAwarded > 0 && (
                    <div className="flex flex-wrap items-center gap-2 mt-2">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-900/40 text-indigo-800 dark:text-indigo-200 text-[11px] font-black">
                        <Sparkles className="w-3 h-3" /> +{xpAwarded} XP
                      </span>
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/80 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-bold border border-slate-200 dark:border-slate-700">
                        Lv {levelInfo.level} · {currentStreak}d Streak
                      </span>
                      {achievementBadge && (
                        <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                          {achievementBadge}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
              <button
                onClick={handleRetake}
                className="px-4 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 flex items-center gap-1.5 shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Retake Quiz
              </button>
            </div>
          )}

          {/* Question List */}
          <div className="space-y-6">
            {quiz.questions.map((q, qIdx) => {
              const isSelected = selectedAnswers[qIdx] !== undefined;
              const userPick = selectedAnswers[qIdx];
              const isCorrect = userPick === q.correctIndex;

              return (
                <div
                  key={q.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-lg bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 text-xs font-black flex items-center justify-center shrink-0">
                        {qIdx + 1}
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                        {q.topic} · {q.difficulty}
                      </span>
                    </div>
                    <span className="text-xs font-bold text-slate-400">
                      {q.marks} mark{q.marks > 1 ? 's' : ''}
                    </span>
                  </div>

                  <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white leading-relaxed">
                    {q.question}
                  </p>

                  {/* Options */}
                  <div className="space-y-2">
                    {q.options.map((opt, optIdx) => {
                      const isOptionSelected = userPick === optIdx;
                      const isOptionCorrect = optIdx === q.correctIndex;

                      let optStyles = "border-slate-200 dark:border-slate-800 hover:border-indigo-300";
                      if (submitted) {
                        if (isOptionCorrect) {
                          optStyles = "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200";
                        } else if (isOptionSelected && !isCorrect) {
                          optStyles = "border-red-500 bg-red-50 dark:bg-red-950/30 text-red-900 dark:text-red-200";
                        } else {
                          optStyles = "opacity-50 border-slate-200 dark:border-slate-800";
                        }
                      } else if (isOptionSelected) {
                        optStyles = "border-indigo-600 bg-indigo-50 dark:bg-indigo-950/30 text-indigo-900 dark:text-indigo-200";
                      }

                      return (
                        <button
                          key={optIdx}
                          disabled={submitted}
                          onClick={() => handleSelect(qIdx, optIdx)}
                          className={`w-full text-left p-3.5 rounded-xl border text-xs font-medium transition-all flex items-start gap-3 ${optStyles}`}
                        >
                          <span className={`w-5 h-5 rounded-lg border text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5 ${
                            isOptionSelected
                              ? 'bg-indigo-600 text-white border-indigo-600'
                              : 'border-slate-300 text-slate-500'
                          }`}>
                            {String.fromCharCode(65 + optIdx)}
                          </span>
                          <span className="flex-1 leading-snug">{opt}</span>
                          {submitted && isOptionCorrect && (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                          )}
                          {submitted && isOptionSelected && !isCorrect && (
                            <XCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Explanation after submission */}
                  {submitted && (
                    <div className="p-3.5 bg-indigo-50/50 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/40 rounded-xl text-xs space-y-1">
                      <p className="font-bold text-indigo-900 dark:text-indigo-300 flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-indigo-600" /> KNEC Marking Scheme Explanation:
                      </p>
                      <p className="text-indigo-800 dark:text-indigo-200 leading-relaxed">
                        {q.explanation}
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer controls */}
        <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between">
          <div className="text-xs text-slate-500 font-medium">
            Answered <strong>{answeredCount}</strong> of <strong>{totalQuestions}</strong> questions
          </div>
          {!submitted ? (
            <button
              onClick={handleSubmit}
              disabled={answeredCount === 0}
              className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-black shadow-md shadow-indigo-200 dark:shadow-none transition-colors flex items-center gap-2"
            >
              <Check className="w-4 h-4" />
              <span>Submit for Grading</span>
            </button>
          ) : (
            <button
              onClick={onClose}
              className="px-6 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-black transition-colors"
            >
              Done Reviewing
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
