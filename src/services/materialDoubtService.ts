import { supabase } from '../lib/supabase';
import { teacherNotificationService } from './teacherNotificationService';

export interface DoubtReply {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: 'TEACHER' | 'STUDENT' | 'AKILI_AI';
  text: string;
  createdAt: string;
}

export interface MaterialDoubt {
  id: string;
  materialId: string;
  materialTitle: string;
  teacherId: string;
  studentId: string;
  studentName: string;
  studentGrade: string;
  question: string;
  topicTag?: string;
  status: 'OPEN' | 'ANSWERED';
  replies: DoubtReply[];
  createdAt: string;
}

const MATERIAL_DOUBTS_KEY = 'soma_material_doubts';

const SEED_DOUBTS: MaterialDoubt[] = [
  {
    id: 'doubt_1',
    materialId: 'mat_01',
    materialTitle: 'Form 4 Biology — Genetics Notes',
    teacherId: 'teacher_kamau',
    studentId: 'stu_101',
    studentName: 'Daniel Mwangi',
    studentGrade: 'Form 4',
    question: 'On page 3 of the notes, why does a test cross with a homozygous recessive parent reveal the unknown genotype?',
    topicTag: 'Mendelian Genetics',
    status: 'ANSWERED',
    replies: [
      {
        id: 'rep_1',
        senderId: 'teacher_kamau',
        senderName: 'Mwalimu Kamau (Author)',
        senderRole: 'TEACHER',
        text: 'Great question Daniel! The homozygous recessive parent only produces recessive alleles (e.g. "a"). Therefore, the offspring phenotype directly reflects the alleles contributed by the unknown dominant parent. If any recessive offspring appear (1:1 ratio), the unknown parent is heterozygous (Aa).',
        createdAt: '2026-08-14T10:00:00Z',
      },
    ],
    createdAt: '2026-08-14T08:30:00Z',
  },
];

export const materialDoubtService = {
  getAllDoubts(): MaterialDoubt[] {
    try {
      const stored = localStorage.getItem(MATERIAL_DOUBTS_KEY);
      if (stored) return JSON.parse(stored);
      localStorage.setItem(MATERIAL_DOUBTS_KEY, JSON.stringify(SEED_DOUBTS));
      return SEED_DOUBTS;
    } catch {
      return SEED_DOUBTS;
    }
  },

  getDoubtsForMaterial(materialId: string): MaterialDoubt[] {
    return this.getAllDoubts().filter(d => d.materialId === materialId);
  },

  getDoubtsForTeacher(teacherId: string): MaterialDoubt[] {
    return this.getAllDoubts().filter(d => d.teacherId === teacherId);
  },

  async syncFromCloud(filter?: { materialId?: string; teacherId?: string }): Promise<MaterialDoubt[]> {
    const local = this.getAllDoubts();
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData?.session?.user?.id) {
        return filter?.materialId
          ? local.filter(d => d.materialId === filter.materialId)
          : filter?.teacherId
          ? local.filter(d => d.teacherId === filter.teacherId)
          : local;
      }

      let query = supabase
        .from('teacher_material_doubts')
        .select('*')
        .order('created_at', { ascending: false });
      if (filter?.materialId) query = query.eq('material_id', filter.materialId);
      if (filter?.teacherId) query = query.eq('teacher_id', filter.teacherId);

      const { data, error } = await query;
      if (error || !Array.isArray(data)) return local;

      const byId = new Map<string, MaterialDoubt>();
      for (const d of local) byId.set(d.id, d);
      for (const row of data) {
        byId.set(row.id, {
          id: row.id,
          materialId: row.material_id,
          materialTitle: row.material_title,
          teacherId: row.teacher_id,
          studentId: row.student_id,
          studentName: row.student_name,
          studentGrade: row.student_grade || '',
          question: row.question,
          topicTag: row.topic_tag || 'General Revision',
          status: row.status === 'ANSWERED' ? 'ANSWERED' : 'OPEN',
          replies: Array.isArray(row.replies) ? row.replies : [],
          createdAt: row.created_at,
        });
      }

      const merged = Array.from(byId.values()).sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      localStorage.setItem(MATERIAL_DOUBTS_KEY, JSON.stringify(merged));
      if (filter?.materialId) return merged.filter(d => d.materialId === filter.materialId);
      if (filter?.teacherId) return merged.filter(d => d.teacherId === filter.teacherId);
      return merged;
    } catch {
      if (filter?.materialId) return local.filter(d => d.materialId === filter.materialId);
      if (filter?.teacherId) return local.filter(d => d.teacherId === filter.teacherId);
      return local;
    }
  },

  postDoubt(
    materialId: string,
    materialTitle: string,
    teacherId: string,
    studentId: string,
    studentName: string,
    studentGrade: string,
    question: string,
    topicTag?: string
  ): MaterialDoubt {
    const newDoubt: MaterialDoubt = {
      id: `doubt_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
      materialId,
      materialTitle,
      teacherId,
      studentId: studentId || 'student_user',
      studentName: studentName || 'Candidate',
      studentGrade: studentGrade || 'Form 4',
      question: question.trim(),
      topicTag: topicTag || 'General Revision',
      status: 'OPEN',
      replies: [],
      createdAt: new Date().toISOString(),
    };

    const all = this.getAllDoubts();
    all.unshift(newDoubt);
    localStorage.setItem(MATERIAL_DOUBTS_KEY, JSON.stringify(all));

    void (async () => {
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const sessionUserId = sessionData?.session?.user?.id;
        if (!sessionUserId) return;
        await supabase.from('teacher_material_doubts').insert({
          id: newDoubt.id,
          material_id: newDoubt.materialId,
          material_title: newDoubt.materialTitle,
          teacher_id: newDoubt.teacherId,
          student_id: sessionUserId,
          student_name: newDoubt.studentName,
          student_grade: newDoubt.studentGrade,
          question: newDoubt.question,
          topic_tag: newDoubt.topicTag,
          status: newDoubt.status,
          replies: newDoubt.replies,
          created_at: newDoubt.createdAt,
          updated_at: newDoubt.createdAt,
        });
      } catch {
        // Local persistence remains authoritative offline
      }
    })();

    void teacherNotificationService.notifyTeacherOfDoubt({
      teacherId: newDoubt.teacherId,
      doubtId: newDoubt.id,
      studentName: newDoubt.studentName,
      materialTitle: newDoubt.materialTitle,
      question: newDoubt.question,
    });

    return newDoubt;
  },

  addReply(
    doubtId: string,
    senderId: string,
    senderName: string,
    senderRole: DoubtReply['senderRole'],
    text: string
  ): MaterialDoubt | null {
    const all = this.getAllDoubts();
    const doubt = all.find(d => d.id === doubtId);
    if (!doubt) return null;

    const reply: DoubtReply = {
      id: `rep_${Date.now()}`,
      senderId,
      senderName,
      senderRole,
      text: text.trim(),
      createdAt: new Date().toISOString(),
    };

    doubt.replies.push(reply);
    if (senderRole === 'TEACHER' || senderRole === 'AKILI_AI') {
      doubt.status = 'ANSWERED';
    }

    localStorage.setItem(MATERIAL_DOUBTS_KEY, JSON.stringify(all));

    void (async () => {
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        if (!sessionData?.session?.user?.id) return;
        await supabase
          .from('teacher_material_doubts')
          .update({
            replies: doubt.replies,
            status: doubt.status,
            updated_at: new Date().toISOString(),
          })
          .eq('id', doubt.id);
      } catch {
        // Local persistence remains authoritative offline
      }
    })();

    if (senderRole === 'TEACHER') {
      void teacherNotificationService.notifyStudentOfDoubtReply({
        studentId: doubt.studentId,
        doubtId: doubt.id,
        teacherName: senderName,
        materialTitle: doubt.materialTitle,
      });
    }

    return doubt;
  },
};
