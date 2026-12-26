import { CHALLENGE_CATEGORIES, DEVELOPMENT_MODULES } from './somaTeacherDevelopmentCurriculum';

export const DEVELOPMENT_VERSION = 1;
export const MODULE_COUNT = DEVELOPMENT_MODULES.length;
export type ChallengeId = typeof CHALLENGE_CATEGORIES[number]['id'];
export type DiagnosticStage = 'baseline' | 'followUp';
export type Answers = Record<string, number>;
export interface ModuleResult { attempts: number; bestScore: number; latestScore: number }
export interface DevelopmentState {
  version: 1;
  reportId: string;
  revision: number;
  baseline: Answers | null;
  followUp: Answers | null;
  results: Record<string, ModuleResult>;
  challenges: ChallengeId[];
}
export interface PilotReport {
  version: 1;
  reportId: string;
  revision: number;
  baselineCorrect: number | null;
  followUpCorrect: number | null;
  completedModules: string[];
  challenges: ChallengeId[];
}
const moduleIds = DEVELOPMENT_MODULES.map(m => m.id);
const challengeIds: readonly string[] = CHALLENGE_CATEGORIES.map(c => c.id);
const isOption = (value: unknown): value is number => Number.isInteger(value) && Number(value) >= 0 && Number(value) <= 2;
const isReportId = (value: unknown): value is string => typeof value === 'string' && /^[a-z0-9-]{16,64}$/i.test(value);
const isRevision = (value: unknown): value is number => Number.isInteger(value) && Number(value) >= 0 && Number(value) <= 1000000;
const isScore = (value: unknown): value is number => Number.isInteger(value) && Number(value) >= 0 && Number(value) <= MODULE_COUNT;
const obj = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
const challengesFrom = (value: unknown): ChallengeId[] => Array.isArray(value) ? CHALLENGE_CATEGORIES.filter(c => value.includes(c.id)).map(c => c.id) : [];

export function emptyDevelopmentState(reportId: string): DevelopmentState {
  return { version: DEVELOPMENT_VERSION, reportId, revision: 0, baseline: null, followUp: null, results: {}, challenges: [] };
}

export function diagnosticAnswers(value: unknown): Answers | null {
  const input = obj(value);
  if (Object.keys(input).length !== MODULE_COUNT || !moduleIds.every(id => isOption(input[id]))) return null;
  return Object.fromEntries(moduleIds.map(id => [id, input[id] as number]));
}

export function diagnosticScore(answers: Answers | null, stage: DiagnosticStage): number | null {
  if (!diagnosticAnswers(answers)) return null;
  return DEVELOPMENT_MODULES.filter(module => answers?.[module.id] === module[stage].correct).length;
}

export function completedModules(state: DevelopmentState): string[] {
  return DEVELOPMENT_MODULES.filter(module => state.results[module.id]?.bestScore === module.checks.length).map(module => module.id);
}
export function canTakeFollowUp(state: DevelopmentState): boolean {
  return Boolean(state.baseline) && completedModules(state).length === MODULE_COUNT;
}

export function submitDiagnostic(state: DevelopmentState, stage: DiagnosticStage, value: Answers): DevelopmentState {
  const answers = diagnosticAnswers(value);
  if (!answers || state[stage] || (stage === 'followUp' && !canTakeFollowUp(state))) return state;
  return { ...state, [stage]: answers, revision: state.revision + 1 };
}
export function submitModuleAttempt(state: DevelopmentState, moduleId: string, answers: readonly number[], practiceConfirmed: boolean): DevelopmentState {
  const module = DEVELOPMENT_MODULES.find(item => item.id === moduleId);
  if (!state.baseline || !module || !practiceConfirmed || answers.length !== module.checks.length || !answers.every(isOption)) return state;
  const score = module.checks.filter((question, index) => answers[index] === question.correct).length;
  const previous = state.results[moduleId];
  return {
    ...state, revision: state.revision + 1,
    results: { ...state.results, [moduleId]: { attempts: (previous?.attempts || 0) + 1, latestScore: score, bestScore: Math.max(previous?.bestScore || 0, score) } },
  };
}
export function toggleChallenge(state: DevelopmentState, challengeId: ChallengeId): DevelopmentState {
  if (!challengeIds.includes(challengeId)) return state;
  return {
    ...state, revision: state.revision + 1,
    challenges: CHALLENGE_CATEGORIES.filter(category => category.id === challengeId ? !state.challenges.includes(category.id) : state.challenges.includes(category.id)).map(category => category.id),
  };
}
export function recommendedModules(state: DevelopmentState): string[] {
  const done = new Set(completedModules(state));
  if (!state.baseline) return [...moduleIds];
  // Missed follow-up questions come first, then incomplete modules where the
  // baseline identified a gap. Completed, understood modules remain reviewable.
  const followUpGaps = DEVELOPMENT_MODULES.filter(m => state.followUp && state.followUp[m.id] !== m.followUp.correct).map(m => m.id);
  const baselineGaps = DEVELOPMENT_MODULES.filter(m => !done.has(m.id) && state.baseline?.[m.id] !== m.baseline.correct).map(m => m.id);
  return [...new Set([...followUpGaps, ...baselineGaps, ...moduleIds.filter(id => !done.has(id))])];
}

export function restoreDevelopmentState(value: unknown, fallbackId: string): DevelopmentState {
  const raw = obj(value);
  if (raw.version !== DEVELOPMENT_VERSION || !isReportId(raw.reportId) || !isRevision(raw.revision)) return emptyDevelopmentState(fallbackId);
  const state: DevelopmentState = {
    ...emptyDevelopmentState(raw.reportId), revision: raw.revision,
    baseline: diagnosticAnswers(raw.baseline), challenges: challengesFrom(raw.challenges),
  };
  if (!state.baseline) return state;
  const storedResults = obj(raw.results);
  for (const m of DEVELOPMENT_MODULES) {
    const r = obj(storedResults[m.id]);
    if (typeof r.attempts !== 'number' || !Number.isInteger(r.attempts) || r.attempts < 1 ||
        !isOption(r.bestScore) || !isOption(r.latestScore) || r.latestScore > r.bestScore) continue;
    state.results[m.id] = { attempts: r.attempts, bestScore: r.bestScore, latestScore: r.latestScore };
  }
  if (canTakeFollowUp(state)) state.followUp = diagnosticAnswers(raw.followUp);
  return state;
}

export function buildPilotReport(state: DevelopmentState): PilotReport {
  return {
    version: DEVELOPMENT_VERSION, reportId: state.reportId, revision: state.revision,
    baselineCorrect: diagnosticScore(state.baseline, 'baseline'),
    followUpCorrect: diagnosticScore(state.followUp, 'followUp'),
    completedModules: completedModules(state), challenges: [...state.challenges],
  };
}

export function parsePilotReport(value: unknown): PilotReport | null {
  const r = obj(value);
  const keys = ['version', 'reportId', 'revision', 'baselineCorrect', 'followUpCorrect', 'completedModules', 'challenges'];
  if (Object.keys(r).length !== keys.length || !keys.every(k => Object.prototype.hasOwnProperty.call(r, k)) ||
      r.version !== DEVELOPMENT_VERSION || !isReportId(r.reportId) || !isRevision(r.revision) ||
      (r.baselineCorrect !== null && !isScore(r.baselineCorrect)) ||
      (r.followUpCorrect !== null && !isScore(r.followUpCorrect)) ||
      !Array.isArray(r.completedModules) || !r.completedModules.every(id => typeof id === 'string' && moduleIds.includes(id)) ||
      !Array.isArray(r.challenges) || !r.challenges.every(id => typeof id === 'string' && challengeIds.includes(id))) return null;
  const completed = [...new Set(r.completedModules as string[])];
  const challenges = challengesFrom(r.challenges);
  if (completed.length !== r.completedModules.length || challenges.length !== r.challenges.length ||
      (completed.length > 0 && r.baselineCorrect === null) ||
      (r.followUpCorrect !== null && (r.baselineCorrect === null || completed.length !== MODULE_COUNT))) return null;
  return { version: DEVELOPMENT_VERSION, reportId: r.reportId, revision: r.revision,
    baselineCorrect: isScore(r.baselineCorrect) ? r.baselineCorrect : null,
    followUpCorrect: isScore(r.followUpCorrect) ? r.followUpCorrect : null,
    completedModules: completed, challenges };
}
export function mergePilotReports(existing: readonly PilotReport[], incoming: readonly PilotReport[]): PilotReport[] {
  const byId = new Map<string, PilotReport>();
  for (const candidate of [...existing, ...incoming]) {
    const report = parsePilotReport(candidate);
    if (!report) continue;
    const previous = byId.get(report.reportId);
    if (!previous || previous.revision < report.revision) byId.set(report.reportId, report);
  }
  return [...byId.values()];
}
export function aggregatePilotReports(reports: readonly PilotReport[]) {
  const unique = mergePilotReports([], reports);
  const paired = unique.filter(r => r.baselineCorrect !== null && r.followUpCorrect !== null);
  const average = (key: 'baselineCorrect' | 'followUpCorrect') => paired.length ?
    Math.round(paired.reduce((total, r) => total + (r[key] || 0), 0) / (paired.length * MODULE_COUNT) * 100) : null;
  return {
    count: unique.length, pairedCount: paired.length,
    baselinePercent: average('baselineCorrect'), followUpPercent: average('followUpCorrect'),
    modules: DEVELOPMENT_MODULES.map(m => ({ id: m.id, title: m.title, count: unique.filter(r => r.completedModules.includes(m.id)).length })),
    challenges: CHALLENGE_CATEGORIES.map(c => ({ id: c.id, label: c.label, count: unique.filter(r => r.challenges.includes(c.id)).length })).sort((a, b) => b.count - a.count),
    completedAll: unique.filter(r => r.completedModules.length === MODULE_COUNT).length,
  };
}
