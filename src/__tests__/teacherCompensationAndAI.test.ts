import { describe, it, expect, beforeEach } from "vitest";
import { materialAIGeneratorService } from "../services/materialAIGeneratorService";
import { documentChatService } from "../services/documentChatService";
import { teacherCompensationService, USAGE_POINTS } from "../services/teacherCompensationService";
import { TeacherMaterial } from "../features/teacher/TeacherMaterialUploadView";

const mockSampleMaterial: TeacherMaterial = {
  id: "mat_bio_test",
  teacherId: "teacher_kamau",
  teacherName: "Mwalimu Kamau",
  school: "Alliance High",
  title: "Form 4 Biology — Genetics and Cell Division Master Notes",
  description: "Comprehensive notes covering Mendelian crosses and DNA replication",
  subject: "Biology",
  grade: "Form 4",
  materialType: "notes",
  visibility: "public",
  fileName: "genetics_master.pdf",
  fileType: "application/pdf",
  fileSize: 204800,
  fileData: "c2FtcGxlX2RhdGE=",
  uploadedAt: new Date().toISOString(),
  downloads: 12,
  tags: ["Genetics", "KCSE", "Cell Division"],
  moderationStatus: "APPROVED",
};

describe("Teacher Material AI Tools & 60/40 Usage Compensation Engine", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  describe("materialAIGeneratorService", () => {
    it("fails closed when a fake source cannot be authenticated and grounded", async () => {
      await expect(materialAIGeneratorService.generateQuiz(mockSampleMaterial)).rejects.toThrow();
    });

    it("does not generate flashcards from placeholder file bytes", async () => {
      await expect(materialAIGeneratorService.generateFlashcards(mockSampleMaterial)).rejects.toThrow();
    });
  });

  describe("documentChatService", () => {
    it("provides initial greeting and contextual suggested prompts", () => {
      const init = documentChatService.getInitialState(mockSampleMaterial);
      expect(init.greeting.sender).toBe("akili");
      expect(init.greeting.text).toContain("Akili");
      expect(init.greeting.text).toContain("Genetics");
      expect(init.suggestedPrompts.length).toBeGreaterThanOrEqual(3);
    });

    it("does not invent document answers when the source cannot be verified", async () => {
      await expect(documentChatService.askAkiliOnDocument(
        mockSampleMaterial,
        "Summarize this document in key points"
      )).rejects.toThrow();
    });
  });

  describe("teacherCompensationService (60/40 Usage-Based Monthly Pool)", () => {
    it("accurately records candidate usage points across interaction types", () => {
      const ev1 = teacherCompensationService.recordUsageEvent("mat_bio_test", "teacher_kamau", "stu_1", "VIEW");
      expect(ev1.points).toBe(USAGE_POINTS.VIEW);

      const ev2 = teacherCompensationService.recordUsageEvent("mat_bio_test", "teacher_kamau", "stu_2", "DOWNLOAD");
      expect(ev2.points).toBe(USAGE_POINTS.DOWNLOAD);

      const ev3 = teacherCompensationService.recordUsageEvent("mat_bio_test", "teacher_kamau", "stu_3", "QUIZ_ATTEMPT");
      expect(ev3.points).toBe(USAGE_POINTS.QUIZ_ATTEMPT);

      const ev4 = teacherCompensationService.recordUsageEvent("mat_bio_test", "teacher_kamau", "stu_4", "DOC_CHAT");
      expect(ev4.points).toBe(USAGE_POINTS.DOC_CHAT);
    });

    it("enforces 60% educator pool allocation and calculates proportional monthly earnings", () => {
      teacherCompensationService.recordUsageEvent("mat_1", "teacher_kamau", "s1", "QUIZ_ATTEMPT", 100);
      teacherCompensationService.recordUsageEvent("mat_2", "teacher_wanjiku", "s2", "QUIZ_ATTEMPT", 100);

      const overview = teacherCompensationService.getTeacherOverview("teacher_kamau", "Mwalimu Kamau");

      // Verify 60% pool allocation
      const expectedEducatorPool = overview.currentGrossCollectionsKes * 0.60;
      expect(overview.currentEducatorPoolKes).toBe(expectedEducatorPool);

      // Verify proportional share of 60% pool matching points ratio
      const expectedEarnings = Math.round(expectedEducatorPool * (overview.teacherCurrentPoints / overview.totalPlatformPoints));
      expect(overview.estimatedCurrentEarningsKes).toBe(expectedEarnings);
      expect(overview.materialBreakdowns.length).toBeGreaterThanOrEqual(1);
    });

    it("processes monthly settlement and records M-Pesa disbursement", () => {
      teacherCompensationService.recordUsageEvent("mat_1", "teacher_ochieng", "s1", "DOWNLOAD", 150);

      const settlement = teacherCompensationService.processMonthlyPayout(
        "teacher_ochieng",
        "254711223344",
        "Teacher Ochieng"
      );

      expect(settlement.teacherId).toBe("teacher_ochieng");
      expect(settlement.payoutStatus).toBe("DISBURSED");
      expect(settlement.mpesaReceiptNumber).toBeDefined();
      expect(settlement.phone).toBe("254711223344");
      expect(settlement.earnedAmountKes).toBeGreaterThan(0);

      const overview = teacherCompensationService.getTeacherOverview("teacher_ochieng", "Teacher Ochieng");
      expect(overview.settlementHistory.some((s) => s.id === settlement.id)).toBe(true);
    });
  });
});
