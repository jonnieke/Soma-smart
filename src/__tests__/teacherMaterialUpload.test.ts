import { describe, it, expect, beforeEach } from "vitest";
import { teacherMaterialService, TeacherMaterial } from "../features/teacher/TeacherMaterialUploadView";
import { materialModerationEngineService } from "../services/materialModerationEngineService";

describe("materialModerationEngineService & teacherMaterialService", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("refuses to certify educational materials from metadata alone", async () => {
    await expect(materialModerationEngineService.evaluateMaterial({
      title: "Form 4 Biology — Complete Genetics & Inheritance Notes",
      description: "Detailed syllabus breakdown with Mendel principles, monohybrid crosses, and KCSE revision questions.",
      subject: "Biology",
      grade: "Form 4",
      materialType: "notes",
      fileName: "form4_genetics.pdf",
      fileSize: 150000,
      tags: ["KCSE", "Genetics", "Form 4"],
    })).rejects.toThrow(/source file is required/i);
  });

  it("filters student visibility strictly to APPROVED teacher materials", () => {
    const approvedMaterial: TeacherMaterial = {
      id: "mat_approved_1",
      teacherId: "teacher_kamau",
      teacherName: "Mwalimu Kamau",
      school: "Alliance High School",
      title: "Form 4 Biology Genetics Notes",
      description: "Comprehensive notes covering Mendelian inheritance",
      subject: "Biology",
      grade: "Form 4",
      materialType: "notes",
      visibility: "public",
      fileName: "genetics_notes.pdf",
      fileType: "application/pdf",
      fileSize: 102400,
      fileData: "c29tZV9kYXRh",
      uploadedAt: new Date().toISOString(),
      downloads: 0,
      tags: ["Genetics", "Form 4", "KCSE"],
      moderationStatus: "APPROVED",
      aiReport: {
        status: "APPROVED",
        score: 92,
        grade: "A",
        evaluatedAt: new Date().toISOString(),
        evaluatedBy: "Soma AI Engine",
        summary: "Exemplary curriculum alignment",
        curriculumAlignment: {
          score: 95,
          framework: "KCSE",
          competenciesCovered: ["Critical thinking"],
          syllabusMatch: "EXACT",
          feedback: "Matches syllabus",
        },
        pedagogicalQuality: {
          clarityScore: 90,
          completenessScore: 92,
          ageAppropriatenessScore: 90,
          difficultyLevel: "Advanced",
          feedback: "Great quality",
        },
        rubricBreakdown: [],
        strengths: ["Strong alignment"],
        improvements: [],
      },
    };

    const draftNeedsRevisionMaterial: TeacherMaterial = {
      id: "mat_pending_2",
      teacherId: "teacher_kamau",
      teacherName: "Mwalimu Kamau",
      school: "Alliance High School",
      title: "Rough draft",
      description: "Short",
      subject: "Chemistry",
      grade: "Form 2",
      materialType: "worksheet",
      visibility: "public",
      fileName: "draft.pdf",
      fileType: "application/pdf",
      fileSize: 10000,
      fileData: "ZHJhZnRfZGF0YQ==",
      uploadedAt: new Date().toISOString(),
      downloads: 0,
      tags: [],
      moderationStatus: "NEEDS_REVISION",
    };

    teacherMaterialService.save(approvedMaterial);
    teacherMaterialService.save(draftNeedsRevisionMaterial);

    const all = teacherMaterialService.getAll();
    expect(all.length).toBe(2);

    // Students only see approved items
    const studentMaterials = teacherMaterialService.getPublic();
    expect(studentMaterials.length).toBe(1);
    expect(studentMaterials[0].id).toBe("mat_approved_1");
  });

  it("supports moderator / admin overrides on teacher material status", () => {
    const material: TeacherMaterial = {
      id: "mat_rev_3",
      teacherId: "teacher_ochieng",
      teacherName: "Teacher Ochieng",
      school: "Maseno School",
      title: "Physics Mechanics Form 3",
      description: "Practice problems",
      subject: "Physics",
      grade: "Form 3",
      materialType: "worksheet",
      visibility: "school",
      fileName: "mechanics.pdf",
      fileType: "application/pdf",
      fileSize: 84000,
      fileData: "d29ya3NoZWV0X2RhdGE=",
      uploadedAt: new Date().toISOString(),
      downloads: 0,
      tags: ["Mechanics"],
      moderationStatus: "NEEDS_REVISION",
    };

    teacherMaterialService.save(material);
    expect(teacherMaterialService.getPublic().length).toBe(0);

    // Moderator approves
    teacherMaterialService.moderateMaterial("mat_rev_3", "APPROVED", "admin_head", "Verified high quality");
    expect(teacherMaterialService.getPublic().length).toBe(1);
    const updated = teacherMaterialService.getAll().find(m => m.id === "mat_rev_3");
    expect(updated?.moderationStatus).toBe("APPROVED");
  });
});
