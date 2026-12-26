import { supabase } from '../lib/supabase';
import { getStudentAuthHeaders } from './studentAuthHeaders';

export type LiveProgramType = 'GROUP_CLASS' | 'SPECIAL_PROGRAM' | 'ONE_ON_ONE';

export type LiveProgramCategory =
  | 'ACADEMICS'
  | 'MUSIC'
  | 'ART'
  | 'CODING'
  | 'LANGUAGES'
  | 'CHESS_LIFE_SKILLS'
  | 'OTHER';

export type LivePricingModel = 'PER_SESSION' | 'WEEKLY' | 'MONTHLY' | 'PACK_4' | 'PACK_8';

export type LiveProgramStatus = 'DRAFT' | 'ACTIVE' | 'PAUSED' | 'ARCHIVED';

export type LiveAcquisitionSource = 'BYO_INVITE' | 'MARKETPLACE';

export type LiveSettlementStatus =
  | 'UNPAID'
  | 'ESCROW_HELD'
  | 'RELEASED_TO_WALLET'
  | 'DISPUTED'
  | 'REFUNDED';

export interface LiveProgram {
  id: string;
  teacher_id: string;
  teacher_name: string;
  invite_code: string;
  title: string;
  description: string;
  program_type: LiveProgramType;
  category: LiveProgramCategory;
  subject_or_skill: string;
  grade_or_level: string;
  pricing_model: LivePricingModel;
  price_kes: number;
  max_students: number;
  schedule_summary: string;
  next_session_at: string | null;
  duration_minutes: number;
  required_kit: string | null;
  music_audio_mode: boolean;
  parent_observer_allowed: boolean;
  room_provider: 'LIVEKIT' | 'EXTERNAL_LINK';
  livekit_room_name: string;
  byo_commission_rate: number;
  marketplace_commission_rate: number;
  is_listed_in_marketplace: boolean;
  status: LiveProgramStatus;
  rating_avg: number;
  rating_count: number;
  created_at: string;
  updated_at: string;
}

export interface LiveTeacherSlot {
  id?: string;
  program_id?: string;
  teacher_id?: string;
  day_of_week: number; // 0 = Sun .. 6 = Sat
  start_time_eat: string; // HH:MM
  end_time_eat: string; // HH:MM
  is_active: boolean;
}

export interface LiveEnrollment {
  id: string;
  program_id: string;
  teacher_id: string;
  student_profile_id: string | null;
  learner_name: string;
  learner_phone: string | null;
  parent_phone: string | null;
  parental_consent_accepted: boolean;
  acquisition_source: LiveAcquisitionSource;
  preferred_slot_note: string | null;
  payment_reference: string | null;
  gross_amount_kes: number;
  platform_fee_rate: number;
  platform_fee_kes: number;
  teacher_net_kes: number;
  payment_status: 'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED';
  settlement_status: LiveSettlementStatus;
  access_code: string;
  sessions_attended: number;
  last_joined_at: string | null;
  student_rating: number | null;
  student_review: string | null;
  paid_at: string | null;
  released_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface LiveClassSplit {
  grossKes: number;
  feeRate: number;
  platformFeeKes: number;
  teacherNetKes: number;
}

export type JoinTokenResponse =
  | {
      mode: 'LIVEKIT';
      livekitUrl: string;
      token: string;
      roomName: string;
      musicAudioMode: boolean;
      role: 'teacher' | 'student' | 'parent_observer';
      programTitle: string;
      teacherName: string;
    }
  | {
      mode: 'EXTERNAL_FALLBACK';
      externalMeetingUrl: string;
      roomName: string;
      musicAudioMode: boolean;
      role: 'teacher' | 'student' | 'parent_observer';
      programTitle: string;
      teacherName: string;
    }
  | {
      mode: 'LIVEKIT_PENDING_SETUP';
      roomName: string;
      musicAudioMode: boolean;
      role?: 'teacher' | 'student' | 'parent_observer';
      programTitle?: string;
      teacherName?: string;
      message: string;
    };

export const DAY_OF_WEEK_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export const PROGRAM_TYPE_LABELS: Record<LiveProgramType, string> = {
  GROUP_CLASS: 'Group Live Class',
  SPECIAL_PROGRAM: 'Special Program',
  ONE_ON_ONE: '1-on-1 Tuition',
};

export const PROGRAM_CATEGORY_LABELS: Record<LiveProgramCategory, string> = {
  ACADEMICS: 'Academics (CBC / KCSE)',
  MUSIC: 'Music (Piano, Guitar, Voice)',
  ART: 'Art & Design',
  CODING: 'Coding & Robotics',
  LANGUAGES: 'Languages',
  CHESS_LIFE_SKILLS: 'Chess & Life Skills',
  OTHER: 'Other',
};

export const PRICING_MODEL_LABELS: Record<LivePricingModel, string> = {
  PER_SESSION: 'Per Session',
  WEEKLY: 'Per Week',
  MONTHLY: 'Per Month',
  PACK_4: '4-Lesson Pack',
  PACK_8: '8-Lesson Pack',
};

const CROCKFORD_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

function randomChars(length: number): string {
  const bytes = new Uint8Array(length);
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let out = '';
  for (let i = 0; i < length; i++) {
    out += CROCKFORD_ALPHABET[bytes[i] % CROCKFORD_ALPHABET.length];
  }
  return out;
}

/** Generates an 8-character uppercase Crockford Base32 invite code (no 0/1/I/O). */
export function generateLiveInviteCode(): string {
  return randomChars(8);
}

/** Generates a URL-safe unique LiveKit room name. */
export function generateRoomSlug(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32) || 'class';
  return `soma-${base}-${randomChars(6).toLowerCase()}`;
}

/**
 * Calculates tuition revenue split between Soma AI and the teacher.
 * - Teacher-invited BYO learners: default 15% Soma AI / 85% teacher
 * - Marketplace-discovered learners: default 20% Soma AI / 80% teacher
 */
export function calculateLiveClassSplit(
  grossKes: number,
  source: LiveAcquisitionSource,
  byoRate = 0.15,
  marketplaceRate = 0.2
): LiveClassSplit {
  const safeGross = Number.isFinite(grossKes) && grossKes > 0 ? Math.round(grossKes * 100) / 100 : 0;
  const rawRate = source === 'MARKETPLACE' ? marketplaceRate : byoRate;
  const feeRate = Math.min(0.5, Math.max(0, Number.isFinite(rawRate) ? rawRate : 0.15));
  const platformFeeKes = Math.round(safeGross * feeRate * 100) / 100;
  const teacherNetKes = Math.round((safeGross - platformFeeKes) * 100) / 100;
  return {
    grossKes: safeGross,
    feeRate,
    platformFeeKes,
    teacherNetKes,
  };
}

/** Resolves whether a learner came from the Soma Marketplace or a direct teacher invite link. */
export function resolveAcquisitionSource(search: string): LiveAcquisitionSource {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  return params.get('source')?.trim().toLowerCase() === 'marketplace'
    ? 'MARKETPLACE'
    : 'BYO_INVITE';
}

/**
 * Returns WebRTC/LiveKit audio capture options.
 * When Music Mode is enabled, echo cancellation, noise suppression, and AGC are
 * disabled so piano, guitar, and vocal harmonics are not clipped.
 */
export function getAudioCapturePreset(musicMode: boolean): {
  echoCancellation: boolean;
  noiseSuppression: boolean;
  autoGainControl: boolean;
} {
  return {
    echoCancellation: !musicMode,
    noiseSuppression: !musicMode,
    autoGainControl: !musicMode,
  };
}

/** Formats a shareable Kenyan English WhatsApp invite message for parents and learners. */
export function formatLiveClassWhatsAppInvite(
  program: Pick<
    LiveProgram,
    | 'title'
    | 'teacher_name'
    | 'invite_code'
    | 'price_kes'
    | 'pricing_model'
    | 'schedule_summary'
    | 'required_kit'
    | 'music_audio_mode'
  >,
  origin = 'https://www.somaai.co.ke'
): string {
  const safeOrigin = origin.replace(/\/+$/, '');
  const inviteUrl = `${safeOrigin}/live/${program.invite_code}`;
  const priceLabel = `KES ${Number(program.price_kes).toLocaleString('en-KE')} (${
    PRICING_MODEL_LABELS[program.pricing_model] || program.pricing_model
  })`;

  const lines = [
    `*${program.title}* — Live on Soma AI`,
    `Teacher: ${program.teacher_name}`,
    `Schedule: ${program.schedule_summary}`,
    `Fee: ${priceLabel}`,
  ];

  if (program.required_kit?.trim()) {
    lines.push(`What you need: ${program.required_kit.trim()}`);
  }
  if (program.music_audio_mode) {
    lines.push(`Audio: Studio Music Mode enabled`);
  }

  lines.push('', `Tap to enroll & pay securely via M-Pesa:`, inviteUrl);
  return lines.join('\n');
}

export async function listPublicLivePrograms(filters?: {
  programType?: LiveProgramType | 'ALL';
  category?: LiveProgramCategory | 'ALL';
}): Promise<LiveProgram[]> {
  let query = supabase
    .from('live_programs')
    .select('*')
    .eq('status', 'ACTIVE')
    .eq('is_listed_in_marketplace', true)
    .order('created_at', { ascending: false });

  if (filters?.programType && filters.programType !== 'ALL') {
    query = query.eq('program_type', filters.programType);
  }
  if (filters?.category && filters.category !== 'ALL') {
    query = query.eq('category', filters.category);
  }

  const { data, error } = await query;
  if (error) throw error;
  return (data || []) as LiveProgram[];
}

export async function getLiveProgramByInviteCode(inviteCode: string): Promise<LiveProgram | null> {
  const normalized = inviteCode.trim().toUpperCase();
  if (!normalized) return null;
  const { data, error } = await supabase
    .from('live_programs')
    .select('*')
    .eq('invite_code', normalized)
    .maybeSingle();
  if (error) throw error;
  return (data as LiveProgram | null) || null;
}

export async function getLiveProgramById(programId: string): Promise<LiveProgram | null> {
  const { data, error } = await supabase
    .from('live_programs')
    .select('*')
    .eq('id', programId)
    .maybeSingle();
  if (error) throw error;
  return (data as LiveProgram | null) || null;
}

export async function getTeacherLivePrograms(teacherId: string): Promise<LiveProgram[]> {
  const { data, error } = await supabase
    .from('live_programs')
    .select('*')
    .eq('teacher_id', teacherId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data || []) as LiveProgram[];
}

export interface CreateLiveProgramInput {
  teacherId: string;
  teacherName: string;
  title: string;
  description: string;
  programType: LiveProgramType;
  category: LiveProgramCategory;
  subjectOrSkill: string;
  gradeOrLevel: string;
  pricingModel: LivePricingModel;
  priceKes: number;
  maxStudents: number;
  scheduleSummary: string;
  nextSessionAt?: string | null;
  durationMinutes: number;
  requiredKit?: string | null;
  musicAudioMode: boolean;
  parentObserverAllowed: boolean;
  roomProvider: 'LIVEKIT' | 'EXTERNAL_LINK';
  externalMeetingUrl?: string | null;
  isListedInMarketplace: boolean;
  slots?: Array<{ day_of_week: number; start_time_eat: string; end_time_eat: string }>;
}

export async function createLiveProgram(input: CreateLiveProgramInput): Promise<LiveProgram> {
  const inviteCode = generateLiveInviteCode();
  const roomName = generateRoomSlug(input.title);

  const { data, error } = await supabase
    .from('live_programs')
    .insert({
      teacher_id: input.teacherId,
      teacher_name: input.teacherName.trim() || 'Mwalimu',
      invite_code: inviteCode,
      title: input.title.trim(),
      description: input.description.trim(),
      program_type: input.programType,
      category: input.category,
      subject_or_skill: input.subjectOrSkill.trim(),
      grade_or_level: input.gradeOrLevel.trim() || 'All Levels',
      pricing_model: input.pricingModel,
      price_kes: Number(input.priceKes),
      max_students: Number(input.maxStudents),
      schedule_summary: input.scheduleSummary.trim(),
      next_session_at: input.nextSessionAt || null,
      duration_minutes: Number(input.durationMinutes) || 60,
      required_kit: input.requiredKit?.trim() || null,
      music_audio_mode: input.musicAudioMode,
      parent_observer_allowed: input.parentObserverAllowed,
      room_provider: input.roomProvider,
      livekit_room_name: roomName,
      is_listed_in_marketplace: input.isListedInMarketplace,
      status: 'ACTIVE',
    })
    .select('*')
    .single();

  if (error) throw error;
  const program = data as LiveProgram;

  if (input.externalMeetingUrl?.trim()) {
    await saveTeacherProgramAccessConfig(
      program.id,
      input.teacherId,
      input.externalMeetingUrl.trim()
    );
  }

  if (input.programType === 'ONE_ON_ONE' && input.slots && input.slots.length > 0) {
    await replaceTeacherSlots(program.id, input.teacherId, input.slots);
  }

  return program;
}

export async function updateLiveProgramStatus(
  programId: string,
  status: LiveProgramStatus
): Promise<void> {
  const { error } = await supabase
    .from('live_programs')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', programId);
  if (error) throw error;
}

export async function saveTeacherProgramAccessConfig(
  programId: string,
  teacherId: string,
  externalMeetingUrl: string
): Promise<void> {
  const { error } = await supabase.from('live_program_access_config').upsert(
    {
      program_id: programId,
      teacher_id: teacherId,
      external_meeting_url: externalMeetingUrl || null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'program_id' }
  );
  if (error) throw error;
}

export async function getTeacherProgramAccessConfig(
  programId: string
): Promise<{ external_meeting_url: string | null } | null> {
  const { data, error } = await supabase
    .from('live_program_access_config')
    .select('external_meeting_url')
    .eq('program_id', programId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function replaceTeacherSlots(
  programId: string,
  teacherId: string,
  slots: Array<{ day_of_week: number; start_time_eat: string; end_time_eat: string }>
): Promise<void> {
  const { error: delError } = await supabase
    .from('live_teacher_slots')
    .delete()
    .eq('program_id', programId)
    .eq('teacher_id', teacherId);
  if (delError) throw delError;

  if (slots.length === 0) return;

  const { error: insError } = await supabase.from('live_teacher_slots').insert(
    slots.map((slot) => ({
      program_id: programId,
      teacher_id: teacherId,
      day_of_week: slot.day_of_week,
      start_time_eat: slot.start_time_eat,
      end_time_eat: slot.end_time_eat,
      is_active: true,
    }))
  );
  if (insError) throw insError;
}

export async function getTeacherProgramSlots(programId: string): Promise<LiveTeacherSlot[]> {
  const { data, error } = await supabase
    .from('live_teacher_slots')
    .select('*')
    .eq('program_id', programId)
    .eq('is_active', true)
    .order('day_of_week', { ascending: true })
    .order('start_time_eat', { ascending: true });
  if (error) throw error;
  return (data || []) as LiveTeacherSlot[];
}

export async function getTeacherEnrollments(programId?: string): Promise<LiveEnrollment[]> {
  let query = supabase
    .from('live_class_enrollments')
    .select('*')
    .order('created_at', { ascending: false });
  if (programId) query = query.eq('program_id', programId);
  const { data, error } = await query;
  if (error) throw error;
  return (data || []) as LiveEnrollment[];
}

export async function createEnrollment(input: {
  programId: string;
  learnerName: string;
  learnerPhone: string;
  parentPhone?: string;
  parentalConsentAccepted: boolean;
  acquisitionSource: LiveAcquisitionSource;
  preferredSlotNote?: string;
}): Promise<{
  enrollmentId: string;
  accessCode: string;
  grossAmountKes: number;
  platformFeeKes: number;
  teacherNetKes: number;
  platformFeeRate: number;
}> {
  const headers = await getStudentAuthHeaders();
  const { data, error } = await supabase.functions.invoke('live-classes/create-enrollment', {
    body: input,
    headers,
  });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
  return data;
}

export async function requestJoinToken(input: {
  programId: string;
  enrollmentId?: string;
  accessCode?: string;
  participantName?: string;
  role?: 'teacher' | 'student' | 'parent_observer';
}): Promise<JoinTokenResponse> {
  const headers = await getStudentAuthHeaders();
  const { data, error } = await supabase.functions.invoke('live-classes/join-token', {
    body: input,
    headers,
  });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
  return data as JoinTokenResponse;
}

export async function releaseEnrollmentEscrow(enrollmentId: string): Promise<{
  success: boolean;
  teacherNetKes?: number;
}> {
  const { data, error } = await supabase.functions.invoke('live-classes/release-escrow', {
    body: { enrollmentId },
  });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
  return data;
}

export async function submitLiveRating(input: {
  enrollmentId?: string;
  accessCode?: string;
  rating: number;
  review?: string;
}): Promise<{ success: boolean }> {
  const headers = await getStudentAuthHeaders();
  const { data, error } = await supabase.functions.invoke('live-classes/rate', {
    body: input,
    headers,
  });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
  return data;
}

export async function lookupEnrollment(params: {
  programId?: string;
  accessCode?: string;
  paymentReference?: string;
}): Promise<{
  enrollment: {
    enrollmentId: string;
    learnerName: string;
    paymentStatus: 'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED';
    settlementStatus: LiveSettlementStatus;
    accessCode: string;
    studentRating: number | null;
    studentReview: string | null;
    sessionsAttended: number;
  } | null;
}> {
  const { data, error } = await supabase.functions.invoke('live-classes/lookup-enrollment', {
    body: params,
  });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
  return data;
}
