import { describe, expect, it } from 'vitest';
import { createReadinessPlan, emptyReadinessDraft, READINESS_STEPS } from './somaTeacherReadiness';

describe('Soma Teacher readiness plan', () => {
  it('creates independent empty drafts', () => {
    const first = emptyReadinessDraft();
    first.completed.push('source');
    expect(emptyReadinessDraft().completed).toEqual([]);
  });
  it('exports only teacher-entered notes and a self-assessed checklist', () => {
    const plan = createReadinessPlan('Biology', 'STEM', {
      ...emptyReadinessDraft(), completed: ['source', 'resources'], preparation: 'Check equipment',
    }, true);
    expect(plan).toContain('Self-assessed progress: 2/' + READINESS_STEPS.length);
    expect(plan).toContain('[x] Locate the correct curriculum design');
    expect(plan).toContain('[ ] Interpret the learning outcomes');
    expect(plan).toContain('Check equipment');
    expect(plan).toContain('not a curriculum design or KICD approval');
    expect(plan).toContain('full verification is not implied');
  });
  it('preserves a grade mismatch warning even with all checks completed', () => {
    const plan = createReadinessPlan('Marine & Fisheries Technology', 'STEM', {
      ...emptyReadinessDraft(), completed: READINESS_STEPS.map(step => step.id),
    }, false);
    expect(plan).toContain('staged document grade mismatch');
    expect(plan).toContain('Self-assessed progress: ' + READINESS_STEPS.length + '/' + READINESS_STEPS.length);
    expect(plan).toContain('does not change curriculum verification');
  });
});
