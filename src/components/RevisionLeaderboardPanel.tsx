import React, { useEffect, useState } from 'react';
import { Award, Star, Trophy, Users } from 'lucide-react';
import {
  revisionLeaderboardService,
  LeaderboardLearner,
  TopRatedEducator,
} from '../services/revisionLeaderboardService';

interface RevisionLeaderboardPanelProps {
  subjects?: string[];
}

export const RevisionLeaderboardPanel: React.FC<RevisionLeaderboardPanelProps> = ({
  subjects = ['All', 'Mathematics', 'Biology', 'Chemistry', 'Physics', 'English', 'Kiswahili'],
}) => {
  const [activeTab, setActiveTab] = useState<'LEARNERS' | 'EDUCATORS'>('LEARNERS');
  const [selectedSubject, setSelectedSubject] = useState('All');
  const [learners, setLearners] = useState<LeaderboardLearner[]>([]);
  const [source, setSource] = useState<'CLOUD' | 'LOCAL'>('LOCAL');
  const [educators, setEducators] = useState<TopRatedEducator[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void revisionLeaderboardService
      .getCandidateLeaderboard(selectedSubject, 10)
      .then((res) => {
        if (!active) return;
        setLearners(res.entries);
        setSource(res.source);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedSubject]);

  useEffect(() => {
    setEducators(revisionLeaderboardService.getTopRatedEducators(6));
  }, []);

  if (learners.length === 0 && educators.length === 0 && !loading) {
    return null;
  }

  const rankBadge = (rank: number) => {
    if (rank === 1) return 'bg-amber-400 text-slate-950';
    if (rank === 2) return 'bg-slate-300 text-slate-900';
    if (rank === 3) return 'bg-orange-300 text-slate-950';
    return 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300';
  };

  return (
    <section className="px-4 sm:px-6 pb-6">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center">
              <Trophy className="w-5 h-5 text-amber-600" />
            </div>
            <div>
              <h2 className="text-sm font-black text-slate-900 dark:text-white">
                Revision Leaderboard &amp; Top Educators
              </h2>
              <p className="text-[11px] text-slate-500">
                {activeTab === 'LEARNERS'
                  ? source === 'CLOUD'
                    ? 'Live XP rankings across verified quizzes'
                    : 'Your local XP rankings — complete quizzes to climb'
                  : 'Highest-rated teachers earning the 1.25× quality pool bonus'}
              </p>
            </div>
          </div>

          <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl w-fit">
            <button
              type="button"
              onClick={() => setActiveTab('LEARNERS')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all inline-flex items-center gap-1.5 ${
                activeTab === 'LEARNERS'
                  ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Users className="w-3.5 h-3.5" /> Top Learners
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('EDUCATORS')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all inline-flex items-center gap-1.5 ${
                activeTab === 'EDUCATORS'
                  ? 'bg-white dark:bg-slate-900 text-amber-600 dark:text-amber-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Star className="w-3.5 h-3.5" /> Top Teachers
            </button>
          </div>
        </div>

        {activeTab === 'LEARNERS' ? (
          <div className="space-y-4">
            <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
              {subjects.map((sub) => (
                <button
                  key={sub}
                  type="button"
                  onClick={() => setSelectedSubject(sub)}
                  className={`px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap transition-all ${
                    selectedSubject === sub
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-indigo-50'
                  }`}
                >
                  {sub}
                </button>
              ))}
            </div>

            {loading ? (
              <p className="text-xs text-slate-400 py-6 text-center">Loading leaderboard…</p>
            ) : learners.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">
                No quiz scores recorded for {selectedSubject} yet. Take a teacher material quiz to claim #1!
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {learners.map((learner) => (
                  <div
                    key={learner.learnerId}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-7 h-7 rounded-xl text-xs font-black flex items-center justify-center shrink-0 ${rankBadge(
                          learner.rank
                        )}`}
                      >
                        {learner.rank}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-black text-slate-900 dark:text-white truncate">
                          {learner.displayName}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {learner.quizzesCompleted} quiz{learner.quizzesCompleted !== 1 ? 'zes' : ''} · {learner.avgScore}% avg
                        </p>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 text-xs font-black shrink-0">
                      {learner.totalXp.toLocaleString()} XP
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : educators.length === 0 ? (
          <p className="text-xs text-slate-400 py-6 text-center">
            Approved teacher materials and ratings will highlight top educators here.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {educators.map((edu, idx) => (
              <div
                key={edu.teacherId}
                className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`w-6 h-6 rounded-lg text-[11px] font-black flex items-center justify-center ${rankBadge(
                      idx + 1
                    )}`}
                  >
                    {idx + 1}
                  </span>
                  {edu.hasQualityBonus && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 text-[10px] font-black">
                      <Award className="w-3 h-3" /> 1.25× Quality Bonus
                    </span>
                  )}
                </div>
                <div>
                  <p className="text-xs font-black text-slate-900 dark:text-white truncate">
                    {edu.teacherName}
                  </p>
                  {edu.school && (
                    <p className="text-[11px] text-slate-500 truncate">{edu.school}</p>
                  )}
                </div>
                <div className="flex items-center justify-between text-[11px] pt-1">
                  <span className="inline-flex items-center gap-1 font-black text-amber-600">
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                    {edu.totalRatings > 0 ? `${edu.averageRating} (${edu.totalRatings})` : 'New'}
                  </span>
                  <span className="text-slate-400 font-bold">
                    {edu.materialCount} resource{edu.materialCount !== 1 ? 's' : ''}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};

export default RevisionLeaderboardPanel;
