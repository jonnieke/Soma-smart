import React, { useState, useEffect } from 'react';
import {
  HelpCircle, X, Send, MessageSquare, User, Bot, CheckCircle2,
  Sparkles, Clock, AlertCircle, ChevronRight, Plus
} from 'lucide-react';
import { TeacherMaterial } from '../features/teacher/TeacherMaterialUploadView';
import { materialDoubtService, MaterialDoubt } from '../services/materialDoubtService';
import { teacherCompensationService } from '../services/teacherCompensationService';

interface MaterialDoubtThreadModalProps {
  material: TeacherMaterial;
  onClose: () => void;
}

export const MaterialDoubtThreadModal: React.FC<MaterialDoubtThreadModalProps> = ({ material, onClose }) => {
  const [doubts, setDoubts] = useState<MaterialDoubt[]>([]);
  const [activeDoubtId, setActiveDoubtId] = useState<string | null>(null);
  const [questionInput, setQuestionInput] = useState('');
  const [replyInput, setReplyInput] = useState('');
  const [isPostingNew, setIsPostingNew] = useState(false);

  const loadDoubts = () => {
    const list = materialDoubtService.getDoubtsForMaterial(material.id);
    setDoubts(list);
    if (list.length > 0 && !activeDoubtId) {
      setActiveDoubtId(list[0].id);
    }
  };

  useEffect(() => {
    loadDoubts();
  }, [material.id]);

  const handlePostNewDoubt = () => {
    if (!questionInput.trim()) return;

    const created = materialDoubtService.postDoubt(
      material.id,
      material.title,
      material.teacherId,
      'candidate_user',
      'Candidate Learner',
      material.grade || 'Form 4',
      questionInput,
      material.tags?.[0] || 'Curriculum Concept'
    );

    // Track usage points for educator engagement
    teacherCompensationService.recordUsageEvent(
      material.id,
      material.teacherId,
      'candidate_user',
      'DOC_CHAT',
      10
    );

    setQuestionInput('');
    setIsPostingNew(false);
    loadDoubts();
    setActiveDoubtId(created.id);
  };

  const handleAddReply = () => {
    if (!replyInput.trim() || !activeDoubtId) return;

    materialDoubtService.addReply(
      activeDoubtId,
      'candidate_user',
      'Candidate Learner',
      'STUDENT',
      replyInput
    );

    setReplyInput('');
    loadDoubts();
  };

  const activeDoubt = doubts.find(d => d.id === activeDoubtId);

  return (
    <div className="fixed inset-0 z-[100] bg-slate-950/80 flex items-center justify-center p-4 backdrop-blur-sm overflow-hidden">
      <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl w-full max-w-3xl h-[85vh] max-h-[750px] overflow-hidden flex flex-col border border-slate-200 dark:border-slate-800 animate-in fade-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-800/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-600 flex items-center justify-center text-white shadow-md shadow-indigo-200 dark:shadow-none">
              <MessageSquare className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-black text-slate-900 dark:text-white">Student Doubt &amp; Discussion Thread</h3>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300">
                  {doubts.length} Question{doubts.length !== 1 ? 's' : ''}
                </span>
              </div>
              <p className="text-xs text-slate-500 truncate max-w-sm mt-0.5">
                {material.title} (Teacher: {material.teacherName})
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

        {/* Content Layout */}
        <div className="flex-1 overflow-hidden grid grid-cols-1 md:grid-cols-[280px_1fr]">
          
          {/* Left Column: Questions List */}
          <div className="border-r border-slate-100 dark:border-slate-800 flex flex-col bg-slate-50/40 dark:bg-slate-900/50 overflow-hidden">
            <div className="p-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Questions</span>
              <button
                onClick={() => setIsPostingNew(true)}
                className="px-2.5 py-1 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold flex items-center gap-1 shadow-sm"
              >
                <Plus className="w-3 h-3" /> Ask Question
              </button>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 p-2 space-y-1">
              {doubts.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400">
                  No questions asked yet. Be the first to ask!
                </div>
              ) : (
                doubts.map((d) => {
                  const isSelected = d.id === activeDoubtId && !isPostingNew;
                  return (
                    <button
                      key={d.id}
                      onClick={() => {
                        setActiveDoubtId(d.id);
                        setIsPostingNew(false);
                      }}
                      className={`w-full text-left p-3 rounded-2xl transition-all ${
                        isSelected
                          ? 'bg-white dark:bg-slate-800 shadow-sm border border-slate-200 dark:border-slate-700'
                          : 'hover:bg-slate-100 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <span className="text-[10px] font-bold text-slate-400 truncate">{d.studentName}</span>
                        <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${
                          d.status === 'ANSWERED'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                        }`}>
                          {d.status}
                        </span>
                      </div>
                      <p className="text-xs font-bold text-slate-900 dark:text-white line-clamp-2 leading-snug">
                        {d.question}
                      </p>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Column: Active Thread / Post Form */}
          <div className="flex flex-col h-full overflow-hidden bg-white dark:bg-slate-900">
            {isPostingNew ? (
              <div className="p-6 space-y-4 flex-1 overflow-y-auto">
                <h4 className="text-sm font-black text-slate-900 dark:text-white">
                  Ask a Doubt on &ldquo;{material.title}&rdquo;
                </h4>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Your question will be visible to {material.teacherName} and peer candidates revising this material.
                </p>

                <textarea
                  rows={6}
                  value={questionInput}
                  onChange={(e) => setQuestionInput(e.target.value)}
                  placeholder="Describe your question or where you got stuck in the notes/past paper..."
                  className="w-full p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
                />

                <div className="flex items-center gap-3">
                  <button
                    onClick={handlePostNewDoubt}
                    disabled={!questionInput.trim()}
                    className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-black shadow-md shadow-indigo-200 dark:shadow-none"
                  >
                    Post Question
                  </button>
                  <button
                    onClick={() => setIsPostingNew(false)}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : activeDoubt ? (
              <div className="flex-1 flex flex-col h-full overflow-hidden">
                {/* Question Details Header */}
                <div className="p-6 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-slate-200 dark:bg-slate-700 flex items-center justify-center text-[10px] font-black text-slate-700 dark:text-slate-200">
                      {activeDoubt.studentName.charAt(0)}
                    </span>
                    <span className="text-xs font-bold text-slate-900 dark:text-white">{activeDoubt.studentName}</span>
                    <span className="text-[10px] text-slate-400">· {new Date(activeDoubt.createdAt).toLocaleDateString()}</span>
                  </div>
                  <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white leading-relaxed">
                    {activeDoubt.question}
                  </p>
                </div>

                {/* Reply Stream */}
                <div className="flex-1 overflow-y-auto p-6 space-y-4">
                  {activeDoubt.replies.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-400">
                      Awaiting teacher response. Teachers and candidates can reply below.
                    </div>
                  ) : (
                    activeDoubt.replies.map((r) => {
                      const isTeacher = r.senderRole === 'TEACHER';
                      return (
                        <div
                          key={r.id}
                          className={`p-4 rounded-2xl space-y-1.5 text-xs ${
                            isTeacher
                              ? 'bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-100'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-black flex items-center gap-1.5">
                              {isTeacher ? '👨‍🏫 ' : '👤 '}{r.senderName}
                            </span>
                            <span className="text-[10px] opacity-60">{new Date(r.createdAt).toLocaleTimeString()}</span>
                          </div>
                          <p className="leading-relaxed whitespace-pre-line">{r.text}</p>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Reply Input */}
                <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2">
                  <input
                    type="text"
                    value={replyInput}
                    onChange={(e) => setReplyInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleAddReply()}
                    placeholder="Write a helpful answer or followup..."
                    className="flex-1 px-4 py-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <button
                    onClick={handleAddReply}
                    disabled={!replyInput.trim()}
                    className="px-4 py-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-black transition-colors"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-12 text-center text-slate-400 text-xs my-auto">
                Select a doubt from the left or click &ldquo;Ask Question&rdquo; to start a discussion.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
