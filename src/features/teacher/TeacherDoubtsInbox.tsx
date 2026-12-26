import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  MessageSquare,
  RefreshCw,
  Send,
  Tag,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { materialDoubtService, MaterialDoubt } from '../../services/materialDoubtService';

type DoubtFilter = 'ALL' | 'OPEN' | 'ANSWERED';

export const TeacherDoubtsInbox: React.FC = () => {
  const { teacherProfile } = useApp();
  const activeTeacherId = teacherProfile?.id || 'teacher_kamau';
  const activeTeacherName = teacherProfile?.name || 'Mwalimu Educator';

  const [doubts, setDoubts] = useState<MaterialDoubt[]>([]);
  const [filter, setFilter] = useState<DoubtFilter>('ALL');
  const [selectedDoubtId, setSelectedDoubtId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);

  const loadLocalDoubts = () => {
    const list = materialDoubtService.getDoubtsForTeacher(activeTeacherId);
    setDoubts(list);
    if (list.length > 0 && !selectedDoubtId) {
      setSelectedDoubtId(list[0].id);
    }
  };

  const refreshDoubts = async () => {
    setSyncing(true);
    try {
      const synced = await materialDoubtService.syncFromCloud({ teacherId: activeTeacherId });
      setDoubts(synced);
      if (synced.length > 0 && !synced.some(d => d.id === selectedDoubtId)) {
        setSelectedDoubtId(synced[0].id);
      }
    } finally {
      setSyncing(false);
    }
  };

  useEffect(() => {
    loadLocalDoubts();
    void refreshDoubts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTeacherId]);

  const counts = useMemo(() => {
    const open = doubts.filter(d => d.status === 'OPEN').length;
    const answered = doubts.filter(d => d.status === 'ANSWERED').length;
    return { total: doubts.length, open, answered };
  }, [doubts]);

  const filteredDoubts = useMemo(() => {
    if (filter === 'ALL') return doubts;
    return doubts.filter(d => d.status === filter);
  }, [doubts, filter]);

  const selectedDoubt = useMemo(
    () => filteredDoubts.find(d => d.id === selectedDoubtId) || filteredDoubts[0] || null,
    [filteredDoubts, selectedDoubtId]
  );

  const handleSendReply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDoubt || !replyText.trim()) return;

    const updated = materialDoubtService.addReply(
      selectedDoubt.id,
      activeTeacherId,
      `${activeTeacherName} (Teacher)`,
      'TEACHER',
      replyText.trim()
    );
    if (!updated) return;

    setReplyText('');
    setDoubts(materialDoubtService.getDoubtsForTeacher(activeTeacherId));
    setSelectedDoubtId(updated.id);
    setFeedback('Reply sent and doubt marked as answered.');
    setTimeout(() => setFeedback(null), 4000);
  };

  return (
    <div className="space-y-6 pb-24">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-black text-slate-900 flex items-center gap-2">
            <MessageSquare className="w-5 h-5 text-emerald-600" /> Student Doubts Inbox
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Answer learner questions submitted on your uploaded notes and past papers.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refreshDoubts()}
          disabled={syncing}
          className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-600 text-xs font-bold hover:bg-slate-50 disabled:opacity-60 flex items-center gap-1.5 shadow-sm"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm">
          <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Total Doubts</p>
          <p className="text-2xl font-black text-slate-900 mt-2">{counts.total}</p>
        </div>
        <div className="bg-white rounded-3xl border border-amber-200 p-5 shadow-sm">
          <p className="text-xs font-bold text-amber-600 uppercase tracking-wider flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5" /> Open
          </p>
          <p className="text-2xl font-black text-amber-700 mt-2">{counts.open}</p>
        </div>
        <div className="bg-white rounded-3xl border border-emerald-200 p-5 shadow-sm">
          <p className="text-xs font-bold text-emerald-600 uppercase tracking-wider flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5" /> Answered
          </p>
          <p className="text-2xl font-black text-emerald-700 mt-2">{counts.answered}</p>
        </div>
      </div>

      <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-xl w-fit">
        {(['ALL', 'OPEN', 'ANSWERED'] as const).map(tab => (
          <button
            key={tab}
            type="button"
            onClick={() => setFilter(tab)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
              filter === tab
                ? 'bg-white text-emerald-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab === 'ALL' ? `All (${counts.total})` : tab === 'OPEN' ? `Open (${counts.open})` : `Answered (${counts.answered})`}
          </button>
        ))}
      </div>

      {feedback && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {filteredDoubts.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-3xl p-12 text-center space-y-2 shadow-sm">
          <MessageSquare className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-sm font-black text-slate-700">No student doubts in this view</p>
          <p className="text-xs text-slate-400">
            Questions learners post on your revision materials will appear here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-5">
          <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-sm max-h-[560px] overflow-y-auto divide-y divide-slate-100">
            {filteredDoubts.map(doubt => {
              const isSelected = selectedDoubt?.id === doubt.id;
              return (
                <button
                  key={doubt.id}
                  type="button"
                  onClick={() => setSelectedDoubtId(doubt.id)}
                  className={`w-full text-left p-4 transition-colors ${
                    isSelected ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-xs font-black text-slate-900 truncate">{doubt.studentName}</span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                        doubt.status === 'ANSWERED'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {doubt.status}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 truncate mb-1">
                    {doubt.studentGrade} · {doubt.materialTitle}
                  </p>
                  <p className="text-xs font-medium text-slate-700 line-clamp-2">{doubt.question}</p>
                </button>
              );
            })}
          </div>

          {selectedDoubt && (
            <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm flex flex-col justify-between gap-6">
              <div className="space-y-5">
                <div className="border-b border-slate-100 pb-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-black text-slate-900">{selectedDoubt.studentName}</span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                        {selectedDoubt.studentGrade}
                      </span>
                      {selectedDoubt.topicTag && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 inline-flex items-center gap-1">
                          <Tag className="w-3 h-3" /> {selectedDoubt.topicTag}
                        </span>
                      )}
                    </div>
                    <span
                      className={`text-[10px] font-black px-2.5 py-1 rounded-full ${
                        selectedDoubt.status === 'ANSWERED'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {selectedDoubt.status}
                    </span>
                  </div>
                  <p className="text-xs font-bold text-slate-500">
                    Material: <span className="text-slate-700">{selectedDoubt.materialTitle}</span>
                  </p>
                  <p className="text-sm font-semibold text-slate-800 leading-relaxed pt-1">
                    {selectedDoubt.question}
                  </p>
                </div>

                <div className="space-y-3 max-h-[260px] overflow-y-auto pr-1">
                  {selectedDoubt.replies.length === 0 ? (
                    <p className="text-xs text-slate-400 italic">No replies yet. Send a clear explanation below.</p>
                  ) : (
                    selectedDoubt.replies.map(reply => (
                      <div
                        key={reply.id}
                        className={`p-3.5 rounded-2xl text-xs space-y-1 ${
                          reply.senderRole === 'TEACHER'
                            ? 'bg-emerald-50 border border-emerald-200 text-emerald-950'
                            : 'bg-slate-50 border border-slate-200 text-slate-800'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-black">{reply.senderName}</span>
                          <span className="text-[10px] opacity-60">
                            {new Date(reply.createdAt).toLocaleString()}
                          </span>
                        </div>
                        <p className="leading-relaxed whitespace-pre-line">{reply.text}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <form onSubmit={handleSendReply} className="space-y-3 border-t border-slate-100 pt-4">
                <textarea
                  rows={3}
                  value={replyText}
                  onChange={e => setReplyText(e.target.value)}
                  placeholder="Write a clear explanation, worked steps, or marking tip..."
                  className="w-full px-4 py-3 rounded-2xl border border-slate-200 bg-slate-50 text-xs font-medium text-slate-800 outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white resize-none"
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={!replyText.trim()}
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-black flex items-center gap-2 transition-colors"
                  >
                    <Send className="w-3.5 h-3.5" /> Send Reply
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default TeacherDoubtsInbox;
