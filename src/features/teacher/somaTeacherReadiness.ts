export const READINESS_STEPS = [
  { id: 'source', title: 'Locate the correct curriculum design', description: 'Confirm Grade 10, the subject, edition and the relevant official pages.' },
  { id: 'outcomes', title: 'Interpret the learning outcomes', description: 'Identify what learners should be able to demonstrate, using the original design.' },
  { id: 'sequence', title: 'Plan the teaching sequence', description: 'Map the verified strands and sub-strands to your school timetable and scheme of work.' },
  { id: 'resources', title: 'Prepare learning experiences and resources', description: 'Plan practical tasks, accessible materials and adaptations appropriate to your class.' },
  { id: 'assessment', title: 'Prepare assessment evidence', description: 'Choose how learners will demonstrate competency and how feedback will be given.' },
  { id: 'support', title: 'Identify readiness gaps', description: 'Discuss unresolved questions, training needs and resource gaps with your department.' },
] as const;

export type ReadinessStepId = typeof READINESS_STEPS[number]['id'];

export interface ReadinessDraft {
  completed: ReadinessStepId[];
  sourceReference: string;
  preparation: string;
  questions: string;
}

export const emptyReadinessDraft = (): ReadinessDraft => ({
  completed: [], sourceReference: '', preparation: '', questions: '',
});

export function createReadinessPlan(subject: string, pathway: string, draft: ReadinessDraft, stagedGradeMatched: boolean): string {
  const done = READINESS_STEPS.filter(step => draft.completed.includes(step.id)).length;
  return [
    'SOMA TEACHER — GRADE 10 READINESS AND IMPLEMENTATION',
    'Personal teacher planning draft — not a curriculum design or KICD approval.',
    'Subject: ' + subject,
    'Pathway: ' + pathway,
    'Self-assessed progress: ' + done + '/' + READINESS_STEPS.length,
    stagedGradeMatched
      ? 'Source status: staged document title matches; full verification is not implied.'
      : 'Source status: staged document grade mismatch. Obtain the correct Grade 10 design before relying on it.',
    '',
    'READINESS CHECKLIST',
    ...READINESS_STEPS.map(step => (draft.completed.includes(step.id) ? '[x] ' : '[ ] ') + step.title),
    '',
    'SOURCE EDITION / PAGE REFERENCE',
    draft.sourceReference.trim() || 'Not recorded',
    '',
    'PREPARATION ACTIONS',
    draft.preparation.trim() || 'Not recorded',
    '',
    'QUESTIONS / SUPPORT NEEDED',
    draft.questions.trim() || 'Not recorded',
    '',
    'Verify the authorised KICD design and applicable school guidance. Self-assessment does not change curriculum verification, assessment-generation or learner-publishing permissions.',
  ].join('\n');
}
