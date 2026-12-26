import { supabase } from '../lib/supabase';
import { teacherMaterialService } from '../features/teacher/TeacherMaterialUploadView';
import { materialRatingService } from './materialRatingService';

export interface RevisionQuizScoreEntry {
  id: string;
  learnerId: string;
  learnerName: string;
  subject: string;
  materialId?: string;
  scorePercent: number;
  xpEarned: number;
  createdAt: string;
}

export interface LeaderboardLearner {
  rank: number;
  learnerId: string;
  displayName: string;
  totalXp: number;
  quizzesCompleted: number;
  avgScore: number;
}

export interface TopRatedEducator {
  teacherId: string;
  teacherName: string;
  school: string;
  averageRating: number;
  totalRatings: number;
  materialCount: number;
  hasQualityBonus: boolean;
}

const SCORES_STORAGE_KEY = 'soma_revision_quiz_scores';

export const maskDisplayName = (rawName: string): string => {
  const cleaned = String(rawName || '').trim();
  if (!cleaned) return 'Candidate';
  const parts = cleaned.split(/\s+/);
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[1].charAt(0).toUpperCase()}.`;
};

const readLocalScores = (): RevisionQuizScoreEntry[] => {
  try {
    const raw = localStorage.getItem(SCORES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const writeLocalScores = (scores: RevisionQuizScoreEntry[]) => {
  try {
    localStorage.setItem(SCORES_STORAGE_KEY, JSON.stringify(scores.slice(0, 500)));
  } catch {
    // ignore storage quota errors
  }
};

export const revisionLeaderboardService = {
  recordQuizScore(params: {
    learnerId: string;
    learnerName: string;
    subject: string;
    materialId?: string;
    scorePercent: number;
    xpEarned: number;
  }): RevisionQuizScoreEntry {
    const entry: RevisionQuizScoreEntry = {
      id: `rqs_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      learnerId: params.learnerId || 'local_candidate',
      learnerName: params.learnerName || 'Candidate',
      subject: params.subject || 'General',
      materialId: params.materialId,
      scorePercent: Math.max(0, Math.min(100, Math.round(params.scorePercent))),
      xpEarned: Math.max(0, Math.round(params.xpEarned)),
      createdAt: new Date().toISOString(),
    };

    const existing = readLocalScores();
    existing.unshift(entry);
    writeLocalScores(existing);

    void (async () => {
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const sessionUserId = sessionData?.session?.user?.id;
        if (!sessionUserId) return;
        await supabase.from('revision_quiz_scores').insert({
          id: entry.id,
          learner_id: sessionUserId,
          learner_name: entry.learnerName,
          subject: entry.subject,
          material_id: entry.materialId || null,
          score_percent: entry.scorePercent,
          xp_earned: entry.xpEarned,
          created_at: entry.createdAt,
        });
      } catch {
        // Offline / unauthenticated fallback stays in localStorage
      }
    })();

    return entry;
  },

  async getCandidateLeaderboard(subject?: string, limit = 10): Promise<{
    entries: LeaderboardLearner[];
    source: 'CLOUD' | 'LOCAL';
  }> {
    const normalizedSubject = subject && subject.toLowerCase() !== 'all' ? subject : null;

    try {
      const { data, error } = await supabase.rpc('get_revision_leaderboard', {
        p_subject: normalizedSubject,
        p_limit: limit,
      });
      if (!error && Array.isArray(data) && data.length > 0) {
        return {
          entries: data.map((row: any, idx: number) => ({
            rank: Number(row.rank || idx + 1),
            learnerId: String(row.learner_id),
            displayName: String(row.display_name || 'Candidate'),
            totalXp: Number(row.total_xp || 0),
            quizzesCompleted: Number(row.quizzes_completed || 0),
            avgScore: Number(row.avg_score || 0),
          })),
          source: 'CLOUD',
        };
      }
    } catch {
      // Fallback to local aggregation below
    }

    const filtered = readLocalScores().filter(s =>
      !normalizedSubject || s.subject.toLowerCase() === normalizedSubject.toLowerCase()
    );

    const byLearner = new Map<
      string,
      { learnerName: string; totalXp: number; quizzesCompleted: number; scoreSum: number }
    >();

    for (const s of filtered) {
      const cur = byLearner.get(s.learnerId) || {
        learnerName: s.learnerName,
        totalXp: 0,
        quizzesCompleted: 0,
        scoreSum: 0,
      };
      cur.totalXp += s.xpEarned;
      cur.quizzesCompleted += 1;
      cur.scoreSum += s.scorePercent;
      byLearner.set(s.learnerId, cur);
    }

    const entries: LeaderboardLearner[] = Array.from(byLearner.entries())
      .map(([learnerId, stats]) => ({
        rank: 0,
        learnerId,
        displayName: maskDisplayName(stats.learnerName),
        totalXp: stats.totalXp,
        quizzesCompleted: stats.quizzesCompleted,
        avgScore: Math.round(stats.scoreSum / Math.max(1, stats.quizzesCompleted)),
      }))
      .sort((a, b) => b.totalXp - a.totalXp || b.avgScore - a.avgScore)
      .slice(0, limit)
      .map((entry, idx) => ({ ...entry, rank: idx + 1 }));

    return { entries, source: 'LOCAL' };
  },

  getTopRatedEducators(limit = 6): TopRatedEducator[] {
    const publicMaterials = teacherMaterialService.getPublic();
    const map = new Map<
      string,
      {
        teacherName: string;
        school: string;
        weightedStarSum: number;
        totalRatings: number;
        materialCount: number;
      }
    >();

    for (const mat of publicMaterials) {
      const summary = materialRatingService.getSummary(mat.id);
      const cur = map.get(mat.teacherId) || {
        teacherName: mat.teacherName || 'Educator',
        school: mat.school || '',
        weightedStarSum: 0,
        totalRatings: 0,
        materialCount: 0,
      };
      cur.materialCount += 1;
      if (summary.totalRatings > 0) {
        cur.weightedStarSum += summary.averageRating * summary.totalRatings;
        cur.totalRatings += summary.totalRatings;
      }
      map.set(mat.teacherId, cur);
    }

    return Array.from(map.entries())
      .map(([teacherId, stats]) => {
        const averageRating =
          stats.totalRatings > 0
            ? Number((stats.weightedStarSum / stats.totalRatings).toFixed(1))
            : 0;
        return {
          teacherId,
          teacherName: stats.teacherName,
          school: stats.school,
          averageRating,
          totalRatings: stats.totalRatings,
          materialCount: stats.materialCount,
          hasQualityBonus: stats.totalRatings > 0 && averageRating >= 4.5,
        };
      })
      .sort(
        (a, b) =>
          b.averageRating - a.averageRating ||
          b.totalRatings - a.totalRatings ||
          b.materialCount - a.materialCount
      )
      .slice(0, limit);
  },
};
