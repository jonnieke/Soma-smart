import { convertNotes } from './geminiService';
import { academicLanguageForSubject } from './academicLanguagePolicy';

export interface RubricCriterion {
  criterion: string;
  maxScore: number;
  score: number;
  comment: string;
}

export interface AIModerationReport {
  status: 'PENDING' | 'APPROVED' | 'NEEDS_REVISION' | 'REJECTED';
  score: number;
  grade: 'A' | 'B' | 'C' | 'D';
  evaluatedAt: string;
  evaluatedBy: string;
  summary: string;
  curriculumAlignment: {
    score: number;
    framework: 'CBC' | 'KCSE' | 'KPSEA' | 'Standard';
    competenciesCovered: string[];
    syllabusMatch: 'EXACT' | 'PARTIAL' | 'UNALIGNED';
    feedback: string;
  };
  pedagogicalQuality: {
    clarityScore: number;
    completenessScore: number;
    ageAppropriatenessScore: number;
    difficultyLevel: 'Foundational' | 'Intermediate' | 'Advanced';
    feedback: string;
  };
  rubricBreakdown: RubricCriterion[];
  strengths: string[];
  improvements: string[];
  flaggedConcerns?: string[];
  moderatorOverride?: {
    overriddenBy: string;
    decision: 'APPROVED' | 'REJECTED';
    comment: string;
    overriddenAt: string;
  };
}

export interface EvaluateMaterialInput {
  title: string;
  description: string;
  subject: string;
  grade: string;
  materialType: string;
  fileName: string;
  fileSize: number;
  fileData?: string;
  fileType?: string;
  tags?: string[];
}

const determineFramework = (grade: string): 'CBC' | 'KCSE' | 'KPSEA' | 'Standard' => {
  const normalized = grade.toLowerCase();
  if (normalized.includes('form') || normalized.includes('kcse')) return 'KCSE';
  if (normalized.includes('grade 6') || normalized.includes('kpsea')) return 'KPSEA';
  if (normalized.includes('grade') || normalized.includes('pp')) return 'CBC';
  return 'Standard';
};

export const materialModerationEngineService = {
  async evaluateMaterial(input: EvaluateMaterialInput): Promise<AIModerationReport> {
    if (!input.fileData || !input.fileType) {
      throw new Error('The source file is required for moderation. Metadata alone cannot verify academic quality.');
    }

    const notes = await convertNotes(
      input.fileData,
      input.fileType,
      input.subject,
      input.grade,
      academicLanguageForSubject(input.subject)
    );
    const framework = determineFramework(input.grade);
    const sourceLength = notes.structuredNotes.length + notes.simplifiedNotes.length;
    const evidenceCount = notes.sourceGrounding?.evidence.length || 0;
    const clarityScore = Math.min(90, 55 + evidenceCount * 8 + (sourceLength > 1200 ? 12 : 0));
    const completenessScore = Math.min(88, 50 + (sourceLength > 800 ? 15 : 0) + (sourceLength > 2000 ? 15 : 0));
    const overallScore = Math.round((clarityScore + completenessScore) / 2);
    const grade: AIModerationReport['grade'] = overallScore >= 85 ? 'A' : overallScore >= 75 ? 'B' : overallScore >= 60 ? 'C' : 'D';

    return {
      status: 'PENDING',
      score: overallScore,
      grade,
      evaluatedAt: new Date().toISOString(),
      evaluatedBy: 'Soma AI source-grounding preflight',
      summary: 'The source is readable and academically relevant. It remains pending human moderation before public distribution.',
      curriculumAlignment: {
        score: 0,
        framework,
        competenciesCovered: [],
        syllabusMatch: 'PARTIAL',
        feedback: 'Curriculum alignment has not been certified automatically. A qualified moderator must compare the source with the current official curriculum design.',
      },
      pedagogicalQuality: {
        clarityScore,
        completenessScore,
        ageAppropriatenessScore: 0,
        difficultyLevel: 'Intermediate',
        feedback: 'Readability and source relevance passed the automated preflight; teaching quality and age appropriateness require teacher review.',
      },
      rubricBreakdown: [
        { criterion: 'Readable source evidence', maxScore: 50, score: Math.min(50, evidenceCount * 15), comment: `${evidenceCount} distinct source points were verified.` },
        { criterion: 'Usable academic content', maxScore: 50, score: Math.min(50, Math.round(sourceLength / 50)), comment: 'Score reflects extractable source depth, not curriculum certification.' },
      ],
      strengths: ['Readable academic source detected.', 'Generated study notes were tied to distinct source evidence.'],
      improvements: ['A human moderator must verify accuracy, copyright permission, curriculum fit, and learner safety before approval.'],
      flaggedConcerns: ['Automated preflight is not KICD or KNEC certification.'],
    };
  },
};
