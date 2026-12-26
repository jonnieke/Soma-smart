import { describe, expect, it } from 'vitest';
import { DEVELOPMENT_MODULES } from './somaTeacherDevelopmentCurriculum';
import { aggregatePilotReports, buildPilotReport, canTakeFollowUp, completedModules, diagnosticScore, emptyDevelopmentState,
  mergePilotReports, MODULE_COUNT, parsePilotReport, recommendedModules, restoreDevelopmentState, submitDiagnostic,
  submitModuleAttempt, toggleChallenge } from './somaTeacherDevelopment';

const id = 'pilot-report-00000001';
const baseline = Object.fromEntries(DEVELOPMENT_MODULES.map(m => [m.id, m.baseline.correct]));
const followUp = Object.fromEntries(DEVELOPMENT_MODULES.map(m => [m.id, m.followUp.correct]));
const initial = () => emptyDevelopmentState(id);
const complete = () => {
  let state = submitDiagnostic(initial(), 'baseline', baseline);
  for (const module of DEVELOPMENT_MODULES) state = submitModuleAttempt(state, module.id, module.checks.map(q => q.correct), true);
  return state;
};

describe('Soma Teacher professional development', () => {
  it('starts with no fabricated scores or completion and requires complete baseline answers', () => {
    const state = initial();
    expect(completedModules(state)).toEqual([]);
    expect(diagnosticScore(state.baseline, 'baseline')).toBeNull();
    expect(submitDiagnostic(state, 'baseline', { orientation: 1 })).toBe(state);
    expect(submitDiagnostic(state, 'followUp', followUp)).toBe(state);
    expect(submitModuleAttempt(state, DEVELOPMENT_MODULES[0].id, [0, 1], true)).toBe(state);
  });
  it('recommends missed baseline domains and requires practice and a passing module check', () => {
    const m = DEVELOPMENT_MODULES[1];
    const state = submitDiagnostic(initial(), 'baseline', { ...baseline, [m.id]: (m.baseline.correct + 1) % 3 });
    expect(diagnosticScore(state.baseline, 'baseline')).toBe(MODULE_COUNT - 1);
    expect(recommendedModules(state)[0]).toBe(m.id);
    expect(submitDiagnostic(state, 'baseline', baseline)).toBe(state);
    expect(submitModuleAttempt(state, m.id, m.checks.map(q => q.correct), false)).toBe(state);
    const failed = submitModuleAttempt(state, m.id, m.checks.map(q => (q.correct + 1) % 3), true);
    expect(completedModules(failed)).toEqual([]);
    const passed = submitModuleAttempt(failed, m.id, m.checks.map(q => q.correct), true);
    expect(completedModules(passed)).toEqual([m.id]);
    expect(passed.results[m.id].attempts).toBe(2);
    const retake = submitModuleAttempt(passed, m.id, m.checks.map(q => (q.correct + 1) % 3), true);
    expect(completedModules(retake)).toEqual([m.id]);
  });
  it('unlocks distinct follow-up only after all six checks and restores consistent device state', () => {
    const state = complete();
    expect(canTakeFollowUp(state)).toBe(true);
    const final = submitDiagnostic(state, 'followUp', followUp);
    expect(diagnosticScore(final.followUp, 'followUp')).toBe(MODULE_COUNT);
    expect(restoreDevelopmentState(JSON.parse(JSON.stringify(final)), id)).toEqual(final);
    expect(restoreDevelopmentState({ ...initial(), followUp, results: final.results }, id).followUp).toBeNull();
    expect(restoreDevelopmentState({ ...final, version: 999 }, id)).toEqual(initial());
  });
  it('exports only pseudonymous fixed report fields, rejects malformed reports and deduplicates revisions', () => {
    const state = toggleChallenge(complete(), 'resources');
    const first = buildPilotReport(state);
    const final = buildPilotReport(toggleChallenge(submitDiagnostic(state, 'followUp', followUp), 'training-support'));
    expect(Object.keys(final).sort()).toEqual(['version', 'reportId', 'revision', 'baselineCorrect', 'followUpCorrect', 'completedModules', 'challenges'].sort());
    expect(parsePilotReport(final)).toEqual(final);
    expect(parsePilotReport({ ...final, teacherName: 'personal identifier' })).toBeNull();
    expect(parsePilotReport({ ...final, challenges: ['unknown'] })).toBeNull();
    expect(parsePilotReport({ ...final, baselineCorrect: 99 })).toBeNull();
    expect(parsePilotReport({ ...final, completedModules: [] })).toBeNull();
    expect(mergePilotReports([final], [first, final])).toEqual([final]);
    const another = buildPilotReport(toggleChallenge(emptyDevelopmentState('pilot-report-00000002'), 'resources'));
    const summary = aggregatePilotReports([first, final, another]);
    expect(summary.count).toBe(2);
    expect(summary.pairedCount).toBe(1);
    expect(summary.baselinePercent).toBe(100);
    expect(summary.followUpPercent).toBe(100);
    expect(summary.completedAll).toBe(1);
    expect(summary.challenges.find(c => c.id === 'resources')?.count).toBe(2);
    expect(aggregatePilotReports([another]).baselinePercent).toBeNull();
  });
});
