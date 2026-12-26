import { describe, it, expect, beforeEach } from 'vitest';
import { teacherMaterialService, TeacherMaterial } from '../features/teacher/TeacherMaterialUploadView';
import { teacherCompensationService } from '../services/teacherCompensationService';
import { materialAudioScriptService } from '../services/materialAudioScriptService';
import { revisionLeaderboardService, maskDisplayName } from '../services/revisionLeaderboardService';
import { materialRatingService } from '../services/materialRatingService';
import { teacherNotificationService } from '../services/teacherNotificationService';

const makeMaterial = (overrides: Partial<TeacherMaterial> = {}): TeacherMaterial => ({
  id: 'mat_prod_1',
  teacherId: 'teacher_1',
  teacherName: 'Mwalimu Grace',
  school: 'Alliance Girls',
  title: 'Grade 9 Integrated Science Notes',
  description: 'Verified revision notes',
  subject: 'Integrated Science',
  grade: 'Grade 9',
  materialType: 'notes',
  visibility: 'public',
  fileName: 'science.pdf',
  fileType: 'application/pdf',
  fileSize: 1024,
  fileData: 'c2FtcGxl',
  uploadedAt: new Date().toISOString(),
  downloads: 0,
  tags: ['Science'],
  moderationStatus: 'APPROVED',
  ...overrides,
});

describe('Teacher Ecosystem Production Features (1–4)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  describe('1. Cloud Storage-ready Teacher Materials', () => {
    it('resolves inline fileData and fails closed when neither fileData nor storagePath exist', async () => {
      const mat = makeMaterial();
      const resolved = await teacherMaterialService.resolveFileBase64(mat);
      expect(resolved.base64).toBe('c2FtcGxl');
      expect(resolved.mimeType).toBe('application/pdf');

      const emptyMat = makeMaterial({ fileData: '', storagePath: undefined });
      await expect(teacherMaterialService.resolveFileBase64(emptyMat)).rejects.toThrow(
        /no readable source file/i
      );
    });

    it('preserves storagePath metadata when caching materials locally', () => {
      const mat = makeMaterial({
        id: 'mat_cloud_1',
        storagePath: 'user-uuid/mat_cloud_1/science.pdf',
        fileData: 'a'.repeat(600 * 1024),
      });
      teacherMaterialService.save(mat);
      const saved = teacherMaterialService.getAll().find((m) => m.id === 'mat_cloud_1');
      expect(saved?.storagePath).toBe('user-uuid/mat_cloud_1/science.pdf');
      expect(saved?.fileData).toBe('');
    });
  });

  describe('2. Monthly Collections & Server Settlement Fallback', () => {
    it('falls back cleanly to local estimate when unauthenticated/offline', async () => {
      const collections = await teacherCompensationService.fetchMonthlyGrossCollectionsFromCloud();
      expect(collections.source).toBe('LOCAL_ESTIMATE');
      expect(collections.grossCollectionsKes).toBeGreaterThan(0);
      expect(collections.educatorPoolKes).toBe(Math.round(collections.grossCollectionsKes * 0.6));
      expect(collections.platformFeeKes).toBe(Math.round(collections.grossCollectionsKes * 0.4));
    });

    it('falls back to local simulation on runServerMonthlySettlement when offline', async () => {
      teacherCompensationService.recordUsageEvent('mat_1', 'teacher_srv', 'stu_1', 'QUIZ_ATTEMPT', 100);
      const res = await teacherCompensationService.runServerMonthlySettlement();
      expect(res.source).toBe('LOCAL_SIMULATION');
      expect(res.teacherCount).toBeGreaterThanOrEqual(1);
      expect(res.totalEducatorDisbursedKes).toBeGreaterThan(0);
    });
  });

  describe('3. Targeted Notification Safety', () => {
    it('no-ops safely for non-UUID teacher/student IDs', async () => {
      expect(teacherNotificationService.isUuid('teacher_kamau')).toBe(false);
      expect(teacherNotificationService.isUuid('550e8400-e29b-41d4-a716-446655440000')).toBe(true);

      const sent = await teacherNotificationService.notifyTeacherOfDoubt({
        teacherId: 'teacher_kamau',
        doubtId: 'd1',
        studentName: 'Amina',
        materialTitle: 'Genetics',
        question: 'How do alleles segregate?',
      });
      expect(sent).toBe(false);
    });
  });

  describe('4. Audio Script Caching & Revision Leaderboard', () => {
    it('caches and retrieves grounded audio scripts separately per language', async () => {
      const mat = makeMaterial({ id: 'mat_audio_1' });
      expect(materialAudioScriptService.getCachedScript(mat, 'EN')).toBeNull();

      materialAudioScriptService.cacheScript('mat_audio_1', 'EN', 'Welcome to our English lesson.');
      materialAudioScriptService.cacheScript('mat_audio_1', 'SW', 'Karibu kwenye somo letu.');

      const en = await materialAudioScriptService.generateGroundedAudioScript(mat, 'EN');
      const sw = await materialAudioScriptService.generateGroundedAudioScript(mat, 'SW');

      expect(en.cached).toBe(true);
      expect(en.script).toContain('English lesson');
      expect(sw.cached).toBe(true);
      expect(sw.script).toContain('somo letu');
    });

    it('aggregates, masks names, and ranks candidate XP leaderboard locally', async () => {
      expect(maskDisplayName('Amina Mohamed')).toBe('Amina M.');
      expect(maskDisplayName('Brian')).toBe('Brian');

      revisionLeaderboardService.recordQuizScore({
        learnerId: 'stu_a',
        learnerName: 'Amina Mohamed',
        subject: 'Biology',
        scorePercent: 80,
        xpEarned: 50,
      });
      revisionLeaderboardService.recordQuizScore({
        learnerId: 'stu_b',
        learnerName: 'Brian Kiprop',
        subject: 'Biology',
        scorePercent: 100,
        xpEarned: 80,
      });
      revisionLeaderboardService.recordQuizScore({
        learnerId: 'stu_b',
        learnerName: 'Brian Kiprop',
        subject: 'Chemistry',
        scorePercent: 90,
        xpEarned: 50,
      });

      const bio = await revisionLeaderboardService.getCandidateLeaderboard('Biology', 10);
      expect(bio.source).toBe('LOCAL');
      expect(bio.entries.length).toBe(2);
      expect(bio.entries[0].displayName).toBe('Brian K.');
      expect(bio.entries[0].totalXp).toBe(80);
      expect(bio.entries[1].displayName).toBe('Amina M.');
    });

    it('ranks top-rated educators and flags 4.5★+ quality bonus eligibility', () => {
      teacherMaterialService.save(makeMaterial({ id: 'mat_t1', teacherId: 't_gold', teacherName: 'Mwalimu Gold' }));
      teacherMaterialService.save(makeMaterial({ id: 'mat_t2', teacherId: 't_silver', teacherName: 'Mwalimu Silver' }));

      materialRatingService.submitRating('mat_t1', 't_gold', 's1', 'Grace', 5);
      materialRatingService.submitRating('mat_t2', 't_silver', 's2', 'John', 3);

      const top = revisionLeaderboardService.getTopRatedEducators(5);
      expect(top.length).toBe(2);
      expect(top[0].teacherId).toBe('t_gold');
      expect(top[0].hasQualityBonus).toBe(true);
      expect(top[1].teacherId).toBe('t_silver');
      expect(top[1].hasQualityBonus).toBe(false);
    });
  });
});
