import { supabase } from '../lib/supabase';
import { teacherCompensationService } from './teacherCompensationService';

export interface MaterialRating {
  id: string;
  materialId: string;
  teacherId: string;
  studentId: string;
  studentName: string;
  stars: number; // 1 to 5
  tags: string[]; // e.g. ["Very Clear", "Accurate Answers", "Exam Ready"]
  comment?: string;
  createdAt: string;
}

export interface MaterialRatingSummary {
  materialId: string;
  averageRating: number;
  totalRatings: number;
  starCounts: Record<number, number>; // { 1: 0, 2: 1, 3: 4, 4: 12, 5: 35 }
  topTags: string[];
  ratings: MaterialRating[];
}

const MATERIAL_RATINGS_KEY = 'soma_teacher_material_ratings';

const SEED_RATINGS: MaterialRating[] = [
  {
    id: 'rate_1',
    materialId: 'mat_01',
    teacherId: 'teacher_kamau',
    studentId: 'stu_101',
    studentName: 'Amina Mohamed (Form 4)',
    stars: 5,
    tags: ['Very Clear', 'Exam Ready', 'Accurate Steps'],
    comment: 'The genetics crosses are explained so clearly. Helped me answer my school mock paper 2!',
    createdAt: '2026-08-12T14:00:00Z',
  },
  {
    id: 'rate_2',
    materialId: 'mat_01',
    teacherId: 'teacher_kamau',
    studentId: 'stu_102',
    studentName: 'Brian Kiprop',
    stars: 5,
    tags: ['Accurate Steps', 'Comprehensive'],
    comment: 'Best Form 4 biology notes on the platform.',
    createdAt: '2026-08-14T09:30:00Z',
  },
  {
    id: 'rate_3',
    materialId: 'mat_02',
    teacherId: 'teacher_kamau',
    studentId: 'stu_103',
    studentName: 'Faith Wairimu',
    stars: 4,
    tags: ['Good Explanations'],
    comment: 'Very helpful chemistry revision notes.',
    createdAt: '2026-08-15T11:15:00Z',
  },
];

export const materialRatingService = {
  getAllRatings(): MaterialRating[] {
    try {
      const stored = localStorage.getItem(MATERIAL_RATINGS_KEY);
      if (stored) return JSON.parse(stored);
      localStorage.setItem(MATERIAL_RATINGS_KEY, JSON.stringify(SEED_RATINGS));
      return SEED_RATINGS;
    } catch {
      return SEED_RATINGS;
    }
  },

  getSummary(materialId: string): MaterialRatingSummary {
    const all = this.getAllRatings();
    const materialRatings = all.filter(r => r.materialId === materialId);

    const starCounts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    const tagCounts: Record<string, number> = {};

    let sum = 0;
    materialRatings.forEach(r => {
      sum += r.stars;
      starCounts[r.stars] = (starCounts[r.stars] || 0) + 1;
      (r.tags || []).forEach(tag => {
        tagCounts[tag] = (tagCounts[tag] || 0) + 1;
      });
    });

    const averageRating = materialRatings.length > 0 ? Number((sum / materialRatings.length).toFixed(1)) : 5.0;
    const topTags = Object.keys(tagCounts).sort((a, b) => tagCounts[b] - tagCounts[a]).slice(0, 4);

    return {
      materialId,
      averageRating: materialRatings.length > 0 ? averageRating : 5.0,
      totalRatings: materialRatings.length,
      starCounts,
      topTags: topTags.length > 0 ? topTags : ['High Quality', 'Curriculum Aligned'],
      ratings: materialRatings,
    };
  },

  getMaterialQualityMultiplier(materialId: string): number {
    const summary = this.getSummary(materialId);
    return summary.totalRatings > 0 && summary.averageRating >= 4.5 ? 1.25 : 1.0;
  },

  async syncFromCloud(materialId?: string): Promise<MaterialRating[]> {
    const local = this.getAllRatings();
    try {
      let query = supabase
        .from('teacher_material_ratings')
        .select('*')
        .order('created_at', { ascending: false });
      if (materialId) {
        query = query.eq('material_id', materialId);
      }
      const { data, error } = await query;
      if (error || !Array.isArray(data)) return local;

      const byId = new Map<string, MaterialRating>();
      for (const r of local) byId.set(r.id, r);
      for (const row of data) {
        byId.set(row.id, {
          id: row.id,
          materialId: row.material_id,
          teacherId: row.teacher_id,
          studentId: row.student_id,
          studentName: row.student_name,
          stars: Number(row.stars),
          tags: Array.isArray(row.tags) ? row.tags : [],
          comment: row.comment || '',
          createdAt: row.created_at,
        });
      }
      const merged = Array.from(byId.values()).sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      localStorage.setItem(MATERIAL_RATINGS_KEY, JSON.stringify(merged));
      return materialId ? merged.filter(r => r.materialId === materialId) : merged;
    } catch {
      return materialId ? local.filter(r => r.materialId === materialId) : local;
    }
  },

  submitRating(
    materialId: string,
    teacherId: string,
    studentId: string,
    studentName: string,
    stars: number,
    tags: string[] = [],
    comment = ''
  ): MaterialRating {
    const newRating: MaterialRating = {
      id: `rate_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
      materialId,
      teacherId,
      studentId: studentId || 'candidate_user',
      studentName: studentName || 'Learner',
      stars: Math.min(5, Math.max(1, stars)),
      tags,
      comment: comment.trim(),
      createdAt: new Date().toISOString(),
    };

    const all = this.getAllRatings();
    all.unshift(newRating);
    localStorage.setItem(MATERIAL_RATINGS_KEY, JSON.stringify(all));

    // Fire-and-forget cloud persistence when authenticated
    void (async () => {
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const sessionUserId = sessionData?.session?.user?.id;
        if (!sessionUserId) return;
        await supabase.from('teacher_material_ratings').upsert({
          id: newRating.id,
          material_id: newRating.materialId,
          teacher_id: newRating.teacherId,
          student_id: sessionUserId,
          student_name: newRating.studentName,
          stars: newRating.stars,
          tags: newRating.tags,
          comment: newRating.comment || '',
          created_at: newRating.createdAt,
        });
      } catch {
        // Offline / unauthenticated fallback handled by localStorage
      }
    })();

    // Award bonus usage points to educator (motivate high quality!)
    const qualityBonusPoints = stars >= 4 ? 25 : 10;
    teacherCompensationService.recordUsageEvent(
      materialId,
      teacherId,
      studentId,
      'STUDY_MINUTES',
      qualityBonusPoints
    );

    return newRating;
  },
};
