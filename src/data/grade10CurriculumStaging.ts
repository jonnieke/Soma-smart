import rawDataset from './grade10CurriculumDraft.json';

export type Grade10PathwayId = 'stem' | 'social_sciences' | 'arts_sports_science';

export type Grade10SubjectRole = 'core' | 'elective' | 'cross_pathway_support';

export interface Grade10Pathway {
  id: Grade10PathwayId;
  name: string;
}

export interface Grade10SeniorSchoolStructure {
  source: string;
  confirmation_source: string;
  weekly_lessons: number;
  lesson_duration_minutes: number;
  core_learning_areas: number;
  elective_learning_areas: number;
  core_subject_ids: string[];
  mathematics_choice: Record<Grade10PathwayId, string>;
  support_subject_ids: string[];
  other_weekly_periods: Array<{ name: string; lessons: number }>;
  note: string;
}

export interface Grade10OfficialSource {
  publisher: string;
  catalogue_url: string;
  catalogue_entry_verified: boolean;
  document_url: string;
  document_title_as_returned: string;
  document_access: string;
  document_grade_matched: boolean;
  full_design_verified: boolean;
}

export interface Grade10SecondarySource {
  url: string;
  kind:
    | 'secondary_summary'
    | 'third_party_document_preview'
    | 'unverified_alternate_document'
    | 'third_party_document_cover'
    | string;
}

export interface Grade10DraftTopic {
  id: string;
  label: string;
  official_substrand_code: string | null;
  status: string;
  official_page: number | null;
  official_specific_learning_outcomes: string[];
  reviewed: boolean;
}

export interface Grade10DraftGroup {
  id: string;
  label: string;
  official_strand_code: string | null;
  official_page: number | null;
  status: string;
  topics: Grade10DraftTopic[];
}

export interface Grade10OfficialOutcomeRecord {
  id: string;
  summary: string;
  source_page: number;
  review_status: 'draft' | 'in_review' | 'changes_requested' | 'approved';
  author_id?: string | null;
  reviewer_id?: string | null;
  review_note?: string | null;
  reviewed_at?: string | null;
}

export interface Grade10OfficialSubStrandRecord {
  id: string;
  official_code: string;
  title: string;
  suggested_lessons: number | null;
  specific_learning_outcomes: Grade10OfficialOutcomeRecord[];
  suggested_learning_experiences: string[];
  key_inquiry_questions: string[];
  core_competencies: string[];
  values: string[];
  pertinent_contemporary_issues: string[];
  assessment_rubrics: Array<{
    criterion: string;
    levels: Array<{ level: string; descriptor: string }>;
  }>;
  source_page: number;
  review_status: 'draft' | 'in_review' | 'changes_requested' | 'approved';
}

export interface Grade10OfficialStrandRecord {
  id: string;
  subject_id?: string;
  release_version?: string;
  official_code: string;
  title: string;
  source_document_url: string;
  source_edition?: string | null;
  source_page: number;
  review_status: 'draft' | 'in_review' | 'changes_requested' | 'approved';
  author_id?: string | null;
  reviewer_id?: string | null;
  review_note?: string | null;
  reviewed_at?: string | null;
  sub_strands: Grade10OfficialSubStrandRecord[];
}

export interface Grade10ReviewMetadata {
  approval_status: string;
  learner_publish_allowed: boolean;
  assessment_generation_status: string;
  notes: string[];
}

export interface Grade10SubjectRecord {
  id: string;
  grade: number;
  name: string;
  category: string;
  role: Grade10SubjectRole;
  pathways: Grade10PathwayId[];
  language_of_instruction: string;
  weekly_lessons: number | null;
  official_source: Grade10OfficialSource;
  secondary_sources: Grade10SecondarySource[];
  official_curriculum: {
    publication_verified: boolean;
    version_date: string | null;
    essence_statement: string | null;
    general_learning_outcomes: string[];
    strands: Grade10OfficialStrandRecord[];
  };
  draft_topic_map: {
    status: string;
    complete: boolean;
    description: string;
    groups: Grade10DraftGroup[];
  };
  review: Grade10ReviewMetadata;
}

export interface Grade10StagingDataset {
  dataset_id: string;
  schema_version: string;
  data_version: string;
  generated_at: string;
  country: string;
  grade: number;
  level: string;
  curriculum_framework: string;
  publisher_reference: string;
  purpose: string;
  rights_note: string;
  scope_note: string;
  dataset_status: string;
  coverage: {
    official_catalogue_entries: number;
    official_document_title_grade_matches: number;
    official_full_designs_verified: number;
    draft_topic_groups: number;
    draft_topics: number;
    official_outcomes_imported: number;
  };
  pathways: Grade10Pathway[];
  senior_school_structure: Grade10SeniorSchoolStructure;
  data_contract: Record<string, unknown>;
  subjects: Grade10SubjectRecord[];
}

export const EXPECTED_MARINE_MISMATCH_ID = 'ke-cbe-g10-marine-and-fisheries-technology';

export const GRADE10_TOP10_PRIORITY_IDS: readonly string[] = [
  'ke-cbe-g10-core-mathematics',
  'ke-cbe-g10-essential-mathematics',
  'ke-cbe-g10-english',
  'ke-cbe-g10-kiswahili',
  'ke-cbe-g10-biology',
  'ke-cbe-g10-chemistry',
  'ke-cbe-g10-physics',
  'ke-cbe-g10-agriculture',
  'ke-cbe-g10-computer-studies',
  'ke-cbe-g10-business-studies',
] as const;

const GRADE10_TOP10_PRIORITY_SET = new Set<string>(GRADE10_TOP10_PRIORITY_IDS);

export function isGrade10PrioritySubject(subjectId: string): boolean {
  return GRADE10_TOP10_PRIORITY_SET.has(subjectId);
}

export function validateGrade10StagingDataset(
  dataset: Grade10StagingDataset
): Grade10StagingDataset {
  if (!dataset || dataset.dataset_status !== 'draft_catalogue_and_candidate_topics') {
    throw new Error(
      `Invalid Grade 10 dataset status: expected "draft_catalogue_and_candidate_topics", got "${String(
        dataset?.dataset_status
      )}"`
    );
  }

  if (!Array.isArray(dataset.subjects) || dataset.subjects.length !== 39) {
    throw new Error(
      `Invalid Grade 10 subject count: expected 39, got ${String(dataset?.subjects?.length)}`
    );
  }

  const subjectIds = new Set<string>();
  const groupIds = new Set<string>();
  const topicIds = new Set<string>();
  let totalGroups = 0;
  let totalTopics = 0;
  let matchedCount = 0;
  const mismatchedIds: string[] = [];

  for (const subject of dataset.subjects) {
    if (!subject.id || subjectIds.has(subject.id)) {
      throw new Error(`Duplicate or empty subject ID: "${String(subject.id)}"`);
    }
    subjectIds.add(subject.id);

    if (subject.review.learner_publish_allowed !== false) {
      throw new Error(
        `Unsafe staging subject "${subject.id}": learner_publish_allowed must be false`
      );
    }

    if (subject.review.assessment_generation_status !== 'blocked_until_reviewed') {
      throw new Error(
        `Unsafe staging subject "${subject.id}": assessment_generation_status must be "blocked_until_reviewed"`
      );
    }

    if (subject.official_source.document_grade_matched) {
      matchedCount += 1;
    } else {
      mismatchedIds.push(subject.id);
    }

    for (const group of subject.draft_topic_map.groups) {
      if (!group.id || groupIds.has(group.id)) {
        throw new Error(`Duplicate or empty draft group ID: "${String(group.id)}"`);
      }
      groupIds.add(group.id);
      totalGroups += 1;

      for (const topic of group.topics) {
        if (!topic.id || topicIds.has(topic.id)) {
          throw new Error(`Duplicate or empty draft topic ID: "${String(topic.id)}"`);
        }
        topicIds.add(topic.id);
        totalTopics += 1;
      }
    }
  }

  if (totalGroups !== 136 || totalGroups !== dataset.coverage.draft_topic_groups) {
    throw new Error(
      `Draft group count mismatch: counted ${totalGroups}, expected 136 (coverage=${dataset.coverage.draft_topic_groups})`
    );
  }

  if (totalTopics !== 479 || totalTopics !== dataset.coverage.draft_topics) {
    throw new Error(
      `Draft topic count mismatch: counted ${totalTopics}, expected 479 (coverage=${dataset.coverage.draft_topics})`
    );
  }

  if (
    matchedCount !== 38 ||
    matchedCount !== dataset.coverage.official_document_title_grade_matches
  ) {
    throw new Error(
      `Grade-matched title count mismatch: counted ${matchedCount}, expected 38`
    );
  }

  if (mismatchedIds.length !== 1 || mismatchedIds[0] !== EXPECTED_MARINE_MISMATCH_ID) {
    throw new Error(
      `Expected exactly one source mismatch (${EXPECTED_MARINE_MISMATCH_ID}), found: ${mismatchedIds.join(', ')}`
    );
  }

  return dataset;
}

export const grade10CurriculumStaging: Grade10StagingDataset = validateGrade10StagingDataset(
  rawDataset as unknown as Grade10StagingDataset
);

export interface Grade10PathwayProgramme {
  pathway: Grade10Pathway;
  structure: Grade10SeniorSchoolStructure;
  coreSubjects: Grade10SubjectRecord[];
  mathematicsSubject: Grade10SubjectRecord;
  electiveSubjects: Grade10SubjectRecord[];
  supportSubjects: Grade10SubjectRecord[];
}

export function getGrade10PathwayProgramme(
  pathwayId: Grade10PathwayId,
  schoolOfferedElectiveIds?: string[]
): Grade10PathwayProgramme {
  const pathway = grade10CurriculumStaging.pathways.find((p) => p.id === pathwayId);
  if (!pathway) {
    throw new Error(`Unknown Grade 10 pathway: "${pathwayId}"`);
  }

  const byId = new Map(grade10CurriculumStaging.subjects.map((s) => [s.id, s]));
  const structure = grade10CurriculumStaging.senior_school_structure;

  const coreSubjects = structure.core_subject_ids
    .map((id) => byId.get(id))
    .filter((s): s is Grade10SubjectRecord => Boolean(s));

  const mathId = structure.mathematics_choice[pathwayId];
  const mathematicsSubject = byId.get(mathId);
  if (!mathematicsSubject) {
    throw new Error(`Mathematics subject "${mathId}" not found for pathway "${pathwayId}"`);
  }

  const supportSubjects = structure.support_subject_ids
    .map((id) => byId.get(id))
    .filter((s): s is Grade10SubjectRecord => Boolean(s));

  const schoolFilter = schoolOfferedElectiveIds ? new Set(schoolOfferedElectiveIds) : null;
  const electiveSubjects = grade10CurriculumStaging.subjects.filter(
    (s) =>
      s.role === 'elective' &&
      s.pathways.includes(pathwayId) &&
      s.id !== mathId &&
      (!schoolFilter || schoolFilter.has(s.id))
  );

  return {
    pathway,
    structure,
    coreSubjects,
    mathematicsSubject,
    electiveSubjects,
    supportSubjects,
  };
}

export function getMismatchedGrade10Sources(): Grade10SubjectRecord[] {
  return grade10CurriculumStaging.subjects.filter(
    (subject) => !subject.official_source.document_grade_matched
  );
}

export interface Grade10PublishGateResult {
  learnerPublishAllowed: boolean;
  assessmentGenerationAllowed: boolean;
  reason: string;
}

export function evaluateGrade10PublishGate(
  subject: Pick<Grade10SubjectRecord, 'official_source' | 'review'>,
  approvedOutcomeCount = 0
): Grade10PublishGateResult {
  if (!subject.official_source.document_grade_matched) {
    return {
      learnerPublishAllowed: false,
      assessmentGenerationAllowed: false,
      reason: 'Source document grade mismatch must be resolved with an authenticated Grade 10 KICD design.',
    };
  }

  if (!subject.official_source.full_design_verified) {
    return {
      learnerPublishAllowed: false,
      assessmentGenerationAllowed: false,
      reason: 'Full official KICD Grade 10 design has not yet been verified by a reviewer.',
    };
  }

  if (subject.review.approval_status !== 'approved') {
    return {
      learnerPublishAllowed: false,
      assessmentGenerationAllowed: false,
      reason: `Subject review status is "${subject.review.approval_status}", not "approved".`,
    };
  }

  if (!subject.review.learner_publish_allowed) {
    return {
      learnerPublishAllowed: false,
      assessmentGenerationAllowed: false,
      reason: 'Learner publish gate is explicitly closed pending release approval.',
    };
  }

  if (approvedOutcomeCount <= 0) {
    return {
      learnerPublishAllowed: false,
      assessmentGenerationAllowed: false,
      reason: 'At least one teacher-approved official learning outcome is required before publishing or AI generation.',
    };
  }

  return {
    learnerPublishAllowed: true,
    assessmentGenerationAllowed: true,
    reason: 'Approved Grade 10 KICD alignment with verified outcomes.',
  };
}
