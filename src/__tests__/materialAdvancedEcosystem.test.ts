import { describe, it, expect, beforeEach } from "vitest";
import { materialRatingService } from "../services/materialRatingService";
import { materialDoubtService } from "../services/materialDoubtService";
import { teacherCompensationService } from "../services/teacherCompensationService";
import { materialModerationEngineService } from "../services/materialModerationEngineService";

describe("Advanced Teacher Ecosystem: Ratings, Doubts, Re-grading & Admin Batch Settlements", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  describe("materialRatingService (5-Star Student Ratings & Quality Bonus Points)", () => {
    it("submits 5-star student review with tags and calculates summary statistics", () => {
      const r1 = materialRatingService.submitRating(
        "mat_chem_101",
        "teacher_ochieng",
        "stu_alpha",
        "Amina Mohamed",
        5,
        ["Very Clear Notes", "Exam Ready"],
        "Super helpful for mole calculations!"
      );

      expect(r1.id).toBeDefined();
      expect(r1.stars).toBe(5);
      expect(r1.materialId).toBe("mat_chem_101");

      const r2 = materialRatingService.submitRating(
        "mat_chem_101",
        "teacher_ochieng",
        "stu_beta",
        "Brian Kip",
        4,
        ["Accurate Working"]
      );

      expect(r2.stars).toBe(4);

      const summary = materialRatingService.getSummary("mat_chem_101");
      expect(summary.totalRatings).toBe(2);
      expect(summary.averageRating).toBe(4.5);
      expect(summary.starCounts[5]).toBe(1);
      expect(summary.starCounts[4]).toBe(1);
      expect(summary.topTags.length).toBeGreaterThan(0);
    });

    it("awards quality bonus usage points to educator in 60/40 pool when rated 4+ stars", () => {
      const overviewBefore = teacherCompensationService.getTeacherOverview("teacher_mutua", "Teacher Mutua");
      const ptsBefore = overviewBefore.teacherCurrentPoints;

      materialRatingService.submitRating(
        "mat_phy_99",
        "teacher_mutua",
        "stu_gamma",
        "Kevin O",
        5,
        ["Top Revision Resource"]
      );

      const overviewAfter = teacherCompensationService.getTeacherOverview("teacher_mutua", "Teacher Mutua");
      expect(overviewAfter.teacherCurrentPoints).toBeGreaterThan(ptsBefore);
    });

    it("returns 1.25x quality multiplier for 4.5★+ rated materials and 1.0x otherwise", () => {
      expect(materialRatingService.getMaterialQualityMultiplier("mat_unrated")).toBe(1.0);

      materialRatingService.submitRating("mat_top", "teacher_star", "stu_1", "Grace", 5);
      materialRatingService.submitRating("mat_top", "teacher_star", "stu_2", "John", 4);
      expect(materialRatingService.getMaterialQualityMultiplier("mat_top")).toBe(1.25);

      materialRatingService.submitRating("mat_avg", "teacher_avg", "stu_3", "Peter", 4);
      materialRatingService.submitRating("mat_avg", "teacher_avg", "stu_4", "Mary", 3);
      expect(materialRatingService.getMaterialQualityMultiplier("mat_avg")).toBe(1.0);
    });
  });

  describe("materialDoubtService (Student-Teacher Q&A Clarification Thread)", () => {
    it("posts a student doubt question and updates material doubt list", () => {
      const doubt = materialDoubtService.postDoubt(
        "mat_bio_01",
        "Form 4 Genetics Notes",
        "teacher_kamau",
        "stu_105",
        "Daniel Mwangi",
        "Form 4",
        "How do you distinguish between codominance and incomplete dominance in KCSE exam questions?",
        "Genetics"
      );

      expect(doubt.id).toBeDefined();
      expect(doubt.status).toBe("OPEN");
      expect(doubt.replies.length).toBe(0);

      const materialDoubts = materialDoubtService.getDoubtsForMaterial("mat_bio_01");
      expect(materialDoubts.some((d) => d.id === doubt.id)).toBe(true);
    });

    it("adds teacher reply and marks the doubt thread as ANSWERED", () => {
      const doubt = materialDoubtService.postDoubt(
        "mat_bio_01",
        "Form 4 Genetics Notes",
        "teacher_kamau",
        "stu_106",
        "Faith W",
        "Form 4",
        "What is the phenotypic ratio in a dihybrid cross?"
      );

      const updated = materialDoubtService.addReply(
        doubt.id,
        "teacher_kamau",
        "Mwalimu Kamau",
        "TEACHER",
        "In a standard Mendelian dihybrid cross (AaBb x AaBb), the classic phenotypic ratio is 9:3:3:1."
      );

      expect(updated).not.toBeNull();
      expect(updated?.status).toBe("ANSWERED");
      expect(updated?.replies.length).toBe(1);
      expect(updated?.replies[0].senderRole).toBe("TEACHER");
    });
  });

  describe("teacherCompensationService Platform-Wide Batch Settlement", () => {
    it("executes platform-wide monthly settlement, enforcing 60/40 pool distribution and M-Pesa batch ledger", () => {
      teacherCompensationService.recordUsageEvent("mat_1", "teacher_a", "s1", "DOWNLOAD", 100);
      teacherCompensationService.recordUsageEvent("mat_2", "teacher_b", "s2", "QUIZ_ATTEMPT", 200);

      const batchResult = teacherCompensationService.runPlatformMonthlySettlement();

      expect(batchResult.teacherCount).toBeGreaterThanOrEqual(2);
      expect(batchResult.totalEducatorDisbursedKes).toBeGreaterThan(0);
      expect(batchResult.totalPlatformFeesKes).toBeGreaterThan(0);

      const allSettlements = teacherCompensationService.getSettlements();
      expect(allSettlements.length).toBeGreaterThanOrEqual(2);

      const firstSettlement = allSettlements[0];
      expect(firstSettlement.payoutStatus).toBe("DISBURSED");
      expect(firstSettlement.mpesaReceiptNumber).toMatch(/^SOMA\d+KE$/);
      expect(firstSettlement.platformFeePoolKes).toBe(firstSettlement.totalPlatformCollectionsKes * 0.40);
      expect(firstSettlement.totalEducatorPoolKes).toBe(firstSettlement.totalPlatformCollectionsKes * 0.60);
    });

    it("applies 1.25x quality multiplier to 4.5★+ materials in overview and batch settlement", () => {
      materialRatingService.submitRating("mat_gold", "teacher_gold", "s_rate", "Amina", 5);
      // Remove the bonus usage event so we compare base 100 pts directly
      const afterRatingEvents = teacherCompensationService
        .getAllUsageEvents()
        .filter((e) => e.materialId !== "mat_gold");
      localStorage.setItem("soma_teacher_usage_events", JSON.stringify(afterRatingEvents));

      teacherCompensationService.recordUsageEvent("mat_gold", "teacher_gold", "s1", "QUIZ_ATTEMPT", 100);
      teacherCompensationService.recordUsageEvent("mat_plain", "teacher_plain", "s2", "QUIZ_ATTEMPT", 100);

      const goldOverview = teacherCompensationService.getTeacherOverview("teacher_gold", "Gold Teacher");
      const plainOverview = teacherCompensationService.getTeacherOverview("teacher_plain", "Plain Teacher");

      expect(goldOverview.teacherCurrentPoints).toBe(125);
      expect(plainOverview.teacherCurrentPoints).toBe(100);
      expect(goldOverview.materialBreakdowns[0].qualityMultiplier).toBe(1.25);
      expect(goldOverview.materialBreakdowns[0].averageRating).toBe(5);
      expect(plainOverview.materialBreakdowns[0].qualityMultiplier).toBe(1.0);
      expect(goldOverview.estimatedCurrentEarningsKes).toBeGreaterThan(
        plainOverview.estimatedCurrentEarningsKes
      );
      const expectedGoldShare = Math.round(
        goldOverview.currentEducatorPoolKes *
          (goldOverview.teacherCurrentPoints / goldOverview.totalPlatformPoints)
      );
      expect(goldOverview.estimatedCurrentEarningsKes).toBe(expectedGoldShare);

      const batch = teacherCompensationService.runPlatformMonthlySettlement();
      const goldSettlement = batch.settlements.find((s) => s.teacherId === "teacher_gold");
      const plainSettlement = batch.settlements.find((s) => s.teacherId === "teacher_plain");
      expect(goldSettlement?.teacherUsagePoints).toBe(125);
      expect(plainSettlement?.teacherUsagePoints).toBe(100);
    });

    it("exports settlements cleanly to CSV (with escaping) and JSON", () => {
      const sampleSettlements = [
        {
          id: "set_csv_1",
          monthKey: "2026-12",
          monthName: "December 2026",
          teacherId: "teacher_csv",
          teacherName: 'Mwalimu "A", Kamau',
          phone: "254712345678",
          totalPlatformCollectionsKes: 100000,
          totalEducatorPoolKes: 60000,
          platformFeePoolKes: 40000,
          teacherUsagePoints: 125,
          totalPlatformUsagePoints: 500,
          earnedPercentage: 25,
          earnedAmountKes: 15000,
          payoutStatus: "DISBURSED" as const,
          mpesaReceiptNumber: "SOMA123456KE",
          disbursedAt: "2026-12-26T10:00:00Z",
        },
      ];

      const csv = teacherCompensationService.exportSettlementsToCsv(sampleSettlements);
      const lines = csv.split("\n");
      expect(lines.length).toBe(2);
      expect(lines[0]).toContain("Settlement ID");
      expect(lines[0]).toContain("Educator Pool 60% (KES)");
      expect(lines[0]).toContain("M-Pesa Receipt");
      expect(lines[1]).toContain('"Mwalimu ""A"", Kamau"');
      expect(lines[1]).toContain("SOMA123456KE");

      const jsonRaw = teacherCompensationService.exportSettlementsToJson(sampleSettlements);
      const parsed = JSON.parse(jsonRaw);
      expect(parsed.count).toBe(1);
      expect(parsed.exportedAt).toBeDefined();
      expect(parsed.settlements[0].id).toBe("set_csv_1");
    });
  });

  describe("materialModerationEngineService (AI Evaluation & Re-grading)", () => {
    it("does not infer KICD alignment from titles and tags", async () => {
      await expect(materialModerationEngineService.evaluateMaterial({
        title: "KCSE Mathematics Revision Guide: Calculus & Vectors",
        description: "Step-by-step methods, formulas, KNEC marking schemes, and worked examples.",
        subject: "Mathematics",
        grade: "Form 4",
        materialType: "notes",
        fileName: "math_calculus.pdf",
        fileSize: 1048576,
        tags: ["Calculus", "Vectors", "KCSE 2026"],
      })).rejects.toThrow(/metadata alone/i);
    });
  });
});
