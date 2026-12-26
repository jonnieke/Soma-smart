import { describe, expect, it } from 'vitest';
import {
  EXPECTED_MARINE_MISMATCH_ID,
  evaluateGrade10PublishGate,
  getGrade10PathwayProgramme,
  getMismatchedGrade10Sources,
  grade10CurriculumStaging,
  validateGrade10StagingDataset,
  type Grade10StagingDataset,
} from '../data/grade10CurriculumStaging';

describe('Grade 10 CBE staging curriculum dataset & gates', () => {
  it('contains exact staging counts and keeps all subjects blocked from publishing', () => {
    expect(grade10CurriculumStaging.dataset_id).toBe('soma-ai-ke-cbe-grade-10-2026-12');
    expect(grade10CurriculumStaging.data_version).toBe('0.1.0-draft');
    expect(grade10CurriculumStaging.dataset_status).toBe('draft_catalogue_and_candidate_topics');
    expect(grade10CurriculumStaging.subjects).toHaveLength(39);

    const groupIds = new Set<string>();
    const topicIds = new Set<string>();
    const subjectIds = new Set<string>();

    for (const subject of grade10CurriculumStaging.subjects) {
      expect(subjectIds.has(subject.id)).toBe(false);
      subjectIds.add(subject.id);

      expect(subject.review.learner_publish_allowed).toBe(false);
      expect(subject.review.assessment_generation_status).toBe('blocked_until_reviewed');
      expect(subject.official_curriculum.strands).toHaveLength(0);

      for (const group of subject.draft_topic_map.groups) {
        expect(groupIds.has(group.id)).toBe(false);
        groupIds.add(group.id);
        for (const topic of group.topics) {
          expect(topicIds.has(topic.id)).toBe(false);
          topicIds.add(topic.id);
        }
      }
    }

    expect(groupIds.size).toBe(136);
    expect(topicIds.size).toBe(479);
  });

  it('preserves the Marine & Fisheries Grade 11 source mismatch flag', () => {
    const mismatched = getMismatchedGrade10Sources();
    expect(mismatched).toHaveLength(1);
    expect(mismatched[0].id).toBe(EXPECTED_MARINE_MISMATCH_ID);
    expect(mismatched[0].official_source.document_title_as_returned).toContain('Grade 11');
    expect(mismatched[0].secondary_sources.length).toBeGreaterThanOrEqual(1);
  });

  it('rejects tampered datasets in validateGrade10StagingDataset', () => {
    const clone = (): Grade10StagingDataset =>
      JSON.parse(JSON.stringify(grade10CurriculumStaging)) as Grade10StagingDataset;

    const badStatus = clone();
    badStatus.dataset_status = 'approved_release';
    expect(() => validateGrade10StagingDataset(badStatus)).toThrow(/dataset status/i);

    const flippedPublish = clone();
    flippedPublish.subjects[0].review.learner_publish_allowed = true;
    expect(() => validateGrade10StagingDataset(flippedPublish)).toThrow(/learner_publish_allowed/i);

    const flippedAi = clone();
    flippedAi.subjects[0].review.assessment_generation_status = 'approved_for_generation';
    expect(() => validateGrade10StagingDataset(flippedAi)).toThrow(/assessment_generation_status/i);

    const missingSubject = clone();
    missingSubject.subjects.pop();
    expect(() => validateGrade10StagingDataset(missingSubject)).toThrow(/subject count/i);
  });

  it('maps pathway core mathematics and filters school-offered electives accurately', () => {
    const stem = getGrade10PathwayProgramme('stem');
    expect(stem.mathematicsSubject.id).toBe('ke-cbe-g10-core-mathematics');
    expect(stem.coreSubjects.map((s) => s.id)).toEqual([
      'ke-cbe-g10-english',
      'ke-cbe-g10-kiswahili',
      'ke-cbe-g10-community-service-learning',
    ]);
    expect(stem.supportSubjects.map((s) => s.id)).toEqual([
      'ke-cbe-g10-physical-education',
      'ke-cbe-g10-ict',
    ]);

    const social = getGrade10PathwayProgramme('social_sciences');
    expect(social.mathematicsSubject.id).toBe('ke-cbe-g10-essential-mathematics');

    const arts = getGrade10PathwayProgramme('arts_sports_science');
    expect(arts.mathematicsSubject.id).toBe('ke-cbe-g10-essential-mathematics');

    const filteredStem = getGrade10PathwayProgramme('stem', [
      'ke-cbe-g10-agriculture',
      'ke-cbe-g10-biology',
    ]);
    expect(filteredStem.electiveSubjects.map((s) => s.id).sort()).toEqual([
      'ke-cbe-g10-agriculture',
      'ke-cbe-g10-biology',
    ]);
  });

  it('enforces strict publish & AI generation gates', () => {
    const agriculture = grade10CurriculumStaging.subjects.find(
      (s) => s.id === 'ke-cbe-g10-agriculture'
    )!;
    const marine = grade10CurriculumStaging.subjects.find(
      (s) => s.id === EXPECTED_MARINE_MISMATCH_ID
    )!;

    expect(evaluateGrade10PublishGate(agriculture, 0).learnerPublishAllowed).toBe(false);
    expect(evaluateGrade10PublishGate(agriculture, 5).assessmentGenerationAllowed).toBe(false);

    // Mismatched subject blocked even if someone flipped review flags
    expect(
      evaluateGrade10PublishGate(
        {
          official_source: { ...marine.official_source, full_design_verified: true },
          review: {
            ...marine.review,
            approval_status: 'approved',
            learner_publish_allowed: true,
          },
        },
        3
      ).learnerPublishAllowed
    ).toBe(false);

    // Approved + grade matched + verified + outcome count > 0 passes
    const approvedGate = evaluateGrade10PublishGate(
      {
        official_source: {
          ...agriculture.official_source,
          document_grade_matched: true,
          full_design_verified: true,
        },
        review: {
          ...agriculture.review,
          approval_status: 'approved',
          learner_publish_allowed: true,
          assessment_generation_status: 'approved_for_generation',
        },
      },
      2
    );
    expect(approvedGate.learnerPublishAllowed).toBe(true);
    expect(approvedGate.assessmentGenerationAllowed).toBe(true);
  });
});
