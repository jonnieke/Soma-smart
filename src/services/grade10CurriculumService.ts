import { supabase } from '../lib/supabase';
import {
  evaluateGrade10PublishGate,
  getGrade10PathwayProgramme,
  getMismatchedGrade10Sources,
  grade10CurriculumStaging,
  type Grade10OfficialSource,
  type Grade10OfficialStrandRecord,
  type Grade10PathwayId,
  type Grade10PublishGateResult,
  type Grade10SubjectRecord,
  type Grade10SubjectRole,
} from '../data/grade10CurriculumStaging';

export interface Grade10LiveSubjectStatus {
  id: string;
  approval_status: string;
  learner_publish_allowed: boolean;
  assessment_generation_status: string;
  document_grade_matched: boolean;
  full_design_verified: boolean;
  review_notes: string[];
  official_source?: Grade10OfficialSource;
  approved_outcomes_count: number;
  updated_at?: string;
}

export interface SubmitOfficialStrandInput {
  subjectId: string;
  officialCode: string;
  title: string;
  sourceDocumentUrl: string;
  sourceEdition: string;
  sourcePage: number;
  subStrandCode: string;
  subStrandTitle: string;
  suggestedLessons: number | null;
  outcomeSummaries: string[];
  releaseVersion?: string;
}

export interface Grade10SubjectFilter {
  pathway?: Grade10PathwayId | 'all';
  role?: Grade10SubjectRole | 'all';
  search?: string;
  mismatchedOnly?: boolean;
}

function makeSlugId(prefix: string, value: string): string {
  const cleaned = value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${prefix}-${cleaned || 'item'}`;
}

export const grade10CurriculumService = {
  getRelease() {
    return grade10CurriculumStaging;
  },

  listSubjects(filters: Grade10SubjectFilter = {}): Grade10SubjectRecord[] {
    const query = (filters.search || '').trim().toLowerCase();
    return grade10CurriculumStaging.subjects.filter((subject) => {
      if (filters.pathway && filters.pathway !== 'all' && !subject.pathways.includes(filters.pathway)) {
        return false;
      }
      if (filters.role && filters.role !== 'all' && subject.role !== filters.role) {
        return false;
      }
      if (filters.mismatchedOnly && subject.official_source.document_grade_matched) {
        return false;
      }
      if (query) {
        const haystack = [
          subject.name,
          subject.category,
          subject.id,
          ...subject.draft_topic_map.groups.map((g) => g.label),
          ...subject.draft_topic_map.groups.flatMap((g) => g.topics.map((t) => t.label)),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });
  },

  getSubjectById(subjectId: string): Grade10SubjectRecord | undefined {
    return grade10CurriculumStaging.subjects.find((s) => s.id === subjectId);
  },

  getPathwayProgramme(pathwayId: Grade10PathwayId, schoolElectiveIds?: string[]) {
    return getGrade10PathwayProgramme(pathwayId, schoolElectiveIds);
  },

  getMismatchedSources(): Grade10SubjectRecord[] {
    return getMismatchedGrade10Sources();
  },

  checkAiGate(subjectId: string, liveStatus?: Grade10LiveSubjectStatus): Grade10PublishGateResult {
    const subject = this.getSubjectById(subjectId);
    if (!subject) {
      return {
        learnerPublishAllowed: false,
        assessmentGenerationAllowed: false,
        reason: `Subject "${subjectId}" is not in the Grade 10 staging catalogue.`,
      };
    }

    if (!liveStatus) {
      return evaluateGrade10PublishGate(subject, 0);
    }

    return evaluateGrade10PublishGate(
      {
        official_source: {
          ...subject.official_source,
          ...(liveStatus.official_source || {}),
          document_grade_matched: liveStatus.document_grade_matched,
          full_design_verified: liveStatus.full_design_verified,
        },
        review: {
          ...subject.review,
          approval_status: liveStatus.approval_status,
          learner_publish_allowed: liveStatus.learner_publish_allowed,
          assessment_generation_status: liveStatus.assessment_generation_status,
          notes: liveStatus.review_notes,
        },
      },
      liveStatus.approved_outcomes_count
    );
  },

  async fetchLiveSubjectStatuses(): Promise<Record<string, Grade10LiveSubjectStatus>> {
    const fallback: Record<string, Grade10LiveSubjectStatus> = {};
    for (const s of grade10CurriculumStaging.subjects) {
      fallback[s.id] = {
        id: s.id,
        approval_status: s.review.approval_status,
        learner_publish_allowed: s.review.learner_publish_allowed,
        assessment_generation_status: s.review.assessment_generation_status,
        document_grade_matched: s.official_source.document_grade_matched,
        full_design_verified: s.official_source.full_design_verified,
        review_notes: [...s.review.notes],
        official_source: s.official_source,
        approved_outcomes_count: 0,
      };
    }

    try {
      const [{ data: subjectsData, error: subjectsError }, { data: outcomesData, error: outcomesError }] =
        await Promise.all([
          supabase
            .from('curriculum_subjects')
            .select(
              'id, approval_status, learner_publish_allowed, assessment_generation_status, document_grade_matched, full_design_verified, review_notes, official_source, updated_at'
            )
            .eq('grade', 10),
          supabase
            .from('curriculum_official_outcomes')
            .select('subject_id')
            .eq('review_status', 'approved'),
        ]);

      if (subjectsError || !subjectsData) {
        return fallback;
      }

      const outcomeCounts: Record<string, number> = {};
      if (!outcomesError && outcomesData) {
        for (const row of outcomesData) {
          outcomeCounts[row.subject_id] = (outcomeCounts[row.subject_id] || 0) + 1;
        }
      }

      const merged: Record<string, Grade10LiveSubjectStatus> = { ...fallback };
      for (const row of subjectsData) {
        merged[row.id] = {
          id: row.id,
          approval_status: row.approval_status,
          learner_publish_allowed: Boolean(row.learner_publish_allowed),
          assessment_generation_status: row.assessment_generation_status,
          document_grade_matched: Boolean(row.document_grade_matched),
          full_design_verified: Boolean(row.full_design_verified),
          review_notes: Array.isArray(row.review_notes) ? row.review_notes : [],
          official_source: row.official_source as Grade10OfficialSource | undefined,
          approved_outcomes_count: outcomeCounts[row.id] || 0,
          updated_at: row.updated_at,
        };
      }
      return merged;
    } catch {
      return fallback;
    }
  },

  async fetchOfficialStrands(subjectId: string): Promise<Grade10OfficialStrandRecord[]> {
    const { data: strands, error: strandError } = await supabase
      .from('curriculum_official_strands')
      .select('*')
      .eq('subject_id', subjectId)
      .order('created_at', { ascending: true });

    if (strandError) {
      if (['42P01', 'PGRST205'].includes(strandError.code || '')) {
        return [];
      }
      throw new Error(strandError.message);
    }

    if (!strands?.length) return [];

    const [{ data: subStrands, error: subError }, { data: outcomes, error: outError }] =
      await Promise.all([
        supabase
          .from('curriculum_official_sub_strands')
          .select('*')
          .eq('subject_id', subjectId)
          .order('created_at', { ascending: true }),
        supabase
          .from('curriculum_official_outcomes')
          .select('*')
          .eq('subject_id', subjectId)
          .order('created_at', { ascending: true }),
      ]);

    if (subError) throw new Error(subError.message);
    if (outError) throw new Error(outError.message);

    return strands.map((strand) => ({
      id: strand.id,
      subject_id: strand.subject_id,
      release_version: strand.release_version,
      official_code: strand.official_code,
      title: strand.title,
      source_document_url: strand.source_document_url,
      source_edition: strand.source_edition,
      source_page: strand.source_page,
      review_status: strand.review_status,
      author_id: strand.author_id,
      reviewer_id: strand.reviewer_id,
      review_note: strand.review_note,
      reviewed_at: strand.reviewed_at,
      sub_strands: (subStrands || [])
        .filter((ss) => ss.strand_id === strand.id)
        .map((ss) => ({
          id: ss.id,
          official_code: ss.official_code,
          title: ss.title,
          suggested_lessons: ss.suggested_lessons,
          suggested_learning_experiences: ss.suggested_learning_experiences || [],
          key_inquiry_questions: ss.key_inquiry_questions || [],
          core_competencies: ss.core_competencies || [],
          values: ss.values || [],
          pertinent_contemporary_issues: ss.pertinent_contemporary_issues || [],
          assessment_rubrics: ss.assessment_rubrics || [],
          source_page: ss.source_page,
          review_status: ss.review_status,
          specific_learning_outcomes: (outcomes || [])
            .filter((o) => o.sub_strand_id === ss.id)
            .map((o) => ({
              id: o.id,
              summary: o.summary,
              source_page: o.source_page,
              review_status: o.review_status,
              author_id: o.author_id,
              reviewer_id: o.reviewer_id,
              review_note: o.review_note,
              reviewed_at: o.reviewed_at,
            })),
        })),
    }));
  },

  async submitOfficialStrandDraft(
    input: SubmitOfficialStrandInput,
    liveStatus?: Grade10LiveSubjectStatus
  ): Promise<{ strandId: string; subStrandId: string; outcomeIds: string[] }> {
    const subject = this.getSubjectById(input.subjectId);
    if (!subject) throw new Error('Unknown Grade 10 subject.');

    const gradeMatched = liveStatus
      ? liveStatus.document_grade_matched
      : subject.official_source.document_grade_matched;

    if (!gradeMatched) {
      throw new Error(
        'Cannot submit official strand mapping while the source document grade mismatch is unresolved. An admin must record an authenticated Grade 10 KICD source first.'
      );
    }

    const officialCode = input.officialCode.trim();
    const title = input.title.trim();
    const sourceEdition = input.sourceEdition.trim();
    const subStrandCode = input.subStrandCode.trim();
    const subStrandTitle = input.subStrandTitle.trim();
    const summaries = input.outcomeSummaries.map((s) => s.trim()).filter(Boolean);

    if (!officialCode || !title || !sourceEdition) {
      throw new Error('Official strand code, title, and source edition are required.');
    }
    if (!Number.isInteger(input.sourcePage) || input.sourcePage < 1) {
      throw new Error('Source page must be a positive integer matching the official PDF.');
    }
    if (!subStrandCode || !subStrandTitle) {
      throw new Error('Sub-strand official code and title are required.');
    }
    if (!summaries.length) {
      throw new Error('Provide at least one paraphrased specific learning outcome.');
    }

    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) {
      throw new Error('Sign in with a verified teacher or admin account to submit official mappings.');
    }
    const authorId = userData.user.id;
    const stamp = Date.now().toString(36);
    const strandId = makeSlugId(`${subject.id}-strand-${officialCode}`, stamp);
    const subStrandId = makeSlugId(`${strandId}-ss-${subStrandCode}`, stamp);
    const outcomeIds = summaries.map((_, i) => `${subStrandId}-slo-${i + 1}`);

    const { error: strandErr } = await supabase.from('curriculum_official_strands').insert({
      id: strandId,
      subject_id: subject.id,
      release_version: input.releaseVersion || '1.0.0-review',
      official_code: officialCode,
      title,
      source_document_url: input.sourceDocumentUrl.trim() || subject.official_source.document_url,
      source_edition: sourceEdition,
      source_page: input.sourcePage,
      review_status: 'draft',
      author_id: authorId,
    });
    if (strandErr) throw new Error(strandErr.message);

    const { error: subErr } = await supabase.from('curriculum_official_sub_strands').insert({
      id: subStrandId,
      strand_id: strandId,
      subject_id: subject.id,
      official_code: subStrandCode,
      title: subStrandTitle,
      suggested_lessons: input.suggestedLessons,
      source_page: input.sourcePage,
      review_status: 'draft',
      author_id: authorId,
    });
    if (subErr) throw new Error(subErr.message);

    const { error: outErr } = await supabase.from('curriculum_official_outcomes').insert(
      summaries.map((summary, i) => ({
        id: outcomeIds[i],
        sub_strand_id: subStrandId,
        subject_id: subject.id,
        summary,
        source_page: input.sourcePage,
        review_status: 'draft',
        author_id: authorId,
      }))
    );
    if (outErr) throw new Error(outErr.message);

    await supabase.from('curriculum_review_audit_log').insert({
      entity_type: 'official_strand',
      entity_id: strandId,
      subject_id: subject.id,
      action: 'created_draft',
      actor_id: authorId,
      previous_status: null,
      new_status: 'draft',
      note: `Drafted ${officialCode} ${title} (page ${input.sourcePage}, ${summaries.length} paraphrased outcome(s)).`,
    });

    return { strandId, subStrandId, outcomeIds };
  },

  async reviewOfficialStrand(
    strandId: string,
    subjectId: string,
    decision: 'in_review' | 'changes_requested' | 'approved',
    note: string
  ): Promise<void> {
    const trimmedNote = note.trim();
    if (!trimmedNote) {
      throw new Error('A review note citing accuracy and page verification is required.');
    }

    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) {
      throw new Error('Sign in required to review curriculum mappings.');
    }

    const actorId = userData.user.id;
    const patch: Record<string, unknown> = {
      review_status: decision,
      review_note: trimmedNote,
    };
    if (decision === 'approved' || decision === 'changes_requested') {
      patch.reviewer_id = actorId;
      patch.reviewed_at = new Date().toISOString();
    }

    const { error: updateErr } = await supabase
      .from('curriculum_official_strands')
      .update(patch)
      .eq('id', strandId)
      .eq('subject_id', subjectId);

    if (updateErr) throw new Error(updateErr.message);

    if (decision === 'approved' || decision === 'changes_requested') {
      // Only the reviewed strand's children may inherit this decision.
      const { data: children, error: childReadError } = await supabase
        .from('curriculum_official_sub_strands')
        .select('id')
        .eq('subject_id', subjectId)
        .eq('strand_id', strandId);
      if (childReadError) throw new Error(childReadError.message);
      const childIds = (children || []).map(child => child.id);
      if (childIds.length) {
        const { error: subReviewError } = await supabase
          .from('curriculum_official_sub_strands')
          .update({ review_status: decision, reviewer_id: actorId, reviewed_at: new Date().toISOString() })
          .eq('subject_id', subjectId)
          .in('id', childIds);
        if (subReviewError) throw new Error(subReviewError.message);
        const { error: outcomeReviewError } = await supabase
          .from('curriculum_official_outcomes')
          .update({
            review_status: decision,
            reviewer_id: actorId,
            review_note: trimmedNote,
            reviewed_at: new Date().toISOString(),
          })
          .eq('subject_id', subjectId)
          .in('sub_strand_id', childIds)
          .in('review_status', decision === 'approved' ? ['draft', 'in_review'] : ['draft', 'in_review', 'approved']);
        if (outcomeReviewError) throw new Error(outcomeReviewError.message);
      }
    }

    await supabase.from('curriculum_review_audit_log').insert({
      entity_type: 'official_strand',
      entity_id: strandId,
      subject_id: subjectId,
      action: `status_${decision}`,
      actor_id: actorId,
      new_status: decision,
      note: trimmedNote,
    });
  },

  async flagOrUpdateSourceLink(
    subjectId: string,
    patch: {
      documentUrl: string;
      documentTitleAsReturned: string;
      documentGradeMatched: boolean;
      reviewNote: string;
    }
  ): Promise<void> {
    const subject = this.getSubjectById(subjectId);
    if (!subject) throw new Error('Unknown Grade 10 subject.');

    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) {
      throw new Error('Admin sign-in required.');
    }

    const updatedSource: Grade10OfficialSource = {
      ...subject.official_source,
      document_url: patch.documentUrl.trim(),
      document_title_as_returned: patch.documentTitleAsReturned.trim(),
      document_grade_matched: patch.documentGradeMatched,
    };

    const existingNotes = subject.review.notes || [];
    const nextNotes = patch.reviewNote.trim()
      ? [...existingNotes, patch.reviewNote.trim()]
      : existingNotes;

    const { error } = await supabase
      .from('curriculum_subjects')
      .update({
        official_source: updatedSource,
        document_grade_matched: patch.documentGradeMatched,
        review_notes: nextNotes,
        updated_at: new Date().toISOString(),
      })
      .eq('id', subjectId);

    if (error) throw new Error(error.message);

    await supabase.from('curriculum_review_audit_log').insert({
      entity_type: 'subject_source',
      entity_id: subjectId,
      subject_id: subjectId,
      action: patch.documentGradeMatched ? 'source_verified_grade_match' : 'source_flagged_mismatch',
      actor_id: userData.user.id,
      note: patch.reviewNote.trim() || 'Updated official source link metadata.',
      metadata: {
        document_url: updatedSource.document_url,
        document_title_as_returned: updatedSource.document_title_as_returned,
      },
    });
  },
};
