/** Shared, versioned wire contract. No learner data, raw responses, or local report IDs. */
export const PILOT_CONSENT_VERSION = 1;
export const PILOT_MIN_GROUP = 5;
export const PILOT_MODULE_IDS = ['orientation','outcomes','active','inclusion','assessment','responsible-ai'] as const;
export const PILOT_CHALLENGE_IDS = ['source-access','outcome-interpretation','planning-time','resources','inclusion','assessment','training-support','digital-access'] as const;
export type PilotSnapshot = {
  version: 1;
  baselineCorrect: number | null;
  followUpCorrect: number | null;
  completedModules: string[];
  challenges: string[];
};
export type PilotStatus = 'invited' | 'active' | 'withdrawn' | 'revoked';
export type PilotCohort = { id: string; title: string; institution: string; status: 'open' | 'closed'; created_at: string };
export type PilotMembership = { cohort_id: string; status: PilotStatus; consent_at: string | null; shared_at: string | null; revision: number; cohort: PilotCohort; snapshot: PilotSnapshot | null };
export type PilotMemberSummary = { teacher_id: string; status: PilotStatus };
export type PilotSummary = {
  invited: number; active: number; withdrawn: number; revoked: number; shared: number;
  pairedCount: number; baselinePercent: number | null; followUpPercent: number | null;
  completedAll: number | null;
  modules: { id: string; count: number | null }[];
  challenges: { id: string; count: number | null }[];
};
export type PilotOverview = { cohort: PilotCohort; members: PilotMemberSummary[]; summary: PilotSummary };

export const isUuid = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export const isRevision = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 && v < 2147483647;
const record = (v: unknown): Record<string, unknown> => v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {};
const validScore = (v: unknown): v is number | null => v === null || typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= PILOT_MODULE_IDS.length;
function validList(v: unknown, allowed: readonly string[]): v is string[] {
  return Array.isArray(v) && v.length <= allowed.length && v.every(x => typeof x === 'string' && allowed.includes(x)) && new Set(v).size === v.length;
}
export function parsePilotSnapshot(value: unknown): PilotSnapshot | null {
  const r = record(value);
  const keys = ['version','baselineCorrect','followUpCorrect','completedModules','challenges'];
  if (Object.keys(r).length !== keys.length || !keys.every(k => Object.prototype.hasOwnProperty.call(r,k)) ||
      r.version !== 1 || !validScore(r.baselineCorrect) || !validScore(r.followUpCorrect) ||
      !validList(r.completedModules,PILOT_MODULE_IDS) || !validList(r.challenges,PILOT_CHALLENGE_IDS) ||
      (r.completedModules.length > 0 && r.baselineCorrect === null) ||
      (r.followUpCorrect !== null && (r.baselineCorrect === null || r.completedModules.length !== PILOT_MODULE_IDS.length)) ||
      (r.baselineCorrect === null && r.challenges.length === 0)) return null;
  return { version:1, baselineCorrect:r.baselineCorrect, followUpCorrect:r.followUpCorrect, completedModules:[...r.completedModules], challenges:[...r.challenges] };
}
type StoredMember = { status: PilotStatus; snapshot: unknown };
/** One row per account per cohort. Never mix cohorts or count revoked/withdrawn snapshots. */
export function summarisePilot(members: readonly StoredMember[]): PilotSummary {
  const reports = members.filter(m => m.status === 'active').map(m => parsePilotSnapshot(m.snapshot)).filter((r): r is PilotSnapshot => r !== null);
  const paired = reports.filter(r => r.baselineCorrect !== null && r.followUpCorrect !== null);
  // Suppress small samples; suppress rare categories AND their small complements.
  const safeCount = (n: number) => reports.length >= PILOT_MIN_GROUP && n >= 3 && reports.length - n >= 3 ? n : null;
  const avg = (k: 'baselineCorrect'|'followUpCorrect') => paired.length >= PILOT_MIN_GROUP
    ? Math.round(100 * paired.reduce((sum,r) => sum + (r[k] ?? 0),0) / (paired.length * PILOT_MODULE_IDS.length)) : null;
  return {
    invited: members.filter(m=>m.status==='invited').length,
    active: members.filter(m=>m.status==='active').length,
    withdrawn: members.filter(m=>m.status==='withdrawn').length,
    revoked: members.filter(m=>m.status==='revoked').length,
    shared: reports.length, pairedCount: paired.length, baselinePercent: avg('baselineCorrect'), followUpPercent: avg('followUpCorrect'),
    completedAll: safeCount(reports.filter(r=>r.completedModules.length===PILOT_MODULE_IDS.length).length),
    modules: PILOT_MODULE_IDS.map(id=>({id,count:safeCount(reports.filter(r=>r.completedModules.includes(id)).length)})),
    challenges: PILOT_CHALLENGE_IDS.map(id=>({id,count:safeCount(reports.filter(r=>r.challenges.includes(id)).length)})),
  };
}
