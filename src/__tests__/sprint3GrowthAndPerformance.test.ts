import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  appendReferralParam,
  buildReferralCode,
  captureReferralFromUrl,
  clearPendingReferralCode,
  getPendingReferralCode,
} from '../services/referralAttribution';
import {
  formatAkiliAnswerForWhatsApp,
  formatQuizResultForWhatsApp,
  formatStudyNoteForWhatsApp,
} from '../services/whatsappService';
import {
  GRADE10_TOP10_PRIORITY_IDS,
  grade10CurriculumStaging,
  isGrade10PrioritySubject,
} from '../data/grade10CurriculumStaging';
import {
  RateLimitError as BaseRateLimitError,
  SystemQuotaError as BaseSystemQuotaError,
} from '../services/aiErrors';
import { RateLimitError, SystemQuotaError } from '../services/geminiService';

describe('Sprint 3 — Viral WhatsApp referrals, code-splitting & Grade 10 Top-10 priority', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useRealTimers();
  });

  it('builds collision-free referral codes for modern 8-char and legacy 4-digit IDs', () => {
    const a = buildReferralCode('SOMA-L9VN-6PKU');
    const b = buildReferralCode('SOMA-K4TP-9M2W');
    expect(a).toBe('SOMO-L9VN6PKU');
    expect(b).toBe('SOMO-K4TP9M2W');
    expect(a).not.toBe(b);
    expect(buildReferralCode('SOMA-1234')).toBe('SOMO-1234');
    expect(buildReferralCode('SS-WXYZ-6789')).toBe('SOMO-WXYZ6789');
  });

  it('captures, validates, expires (14 days), and clears pending referral codes', () => {
    expect(captureReferralFromUrl('?foo=bar')).toBeNull();
    expect(captureReferralFromUrl('?ref=bad<script>')).toBeNull();

    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-26T10:00:00Z'));
    expect(captureReferralFromUrl('?ref=somo-l9vn6pku')).toBe('SOMO-L9VN6PKU');
    expect(getPendingReferralCode()).toBe('SOMO-L9VN6PKU');

    // Still valid after 13 days
    vi.setSystemTime(new Date('2027-01-08T10:00:00Z'));
    expect(getPendingReferralCode()).toBe('SOMO-L9VN6PKU');

    // Expired after 15 days
    vi.setSystemTime(new Date('2027-01-10T10:00:00Z'));
    expect(getPendingReferralCode()).toBeNull();

    // Explicit clear
    vi.useRealTimers();
    captureReferralFromUrl('?ref=SOMO-1234');
    clearPendingReferralCode();
    expect(getPendingReferralCode()).toBeNull();
  });

  it('appends viral ref + utm_source=whatsapp only when a referralCode is provided', () => {
    expect(appendReferralParam('https://somaai.co.ke/learner', 'SOMO-L9VN6PKU')).toBe(
      'https://somaai.co.ke/learner?ref=SOMO-L9VN6PKU&utm_source=whatsapp'
    );
    expect(appendReferralParam('https://somaai.co.ke/learner', 'SOMO-FRIEND')).toBe(
      'https://somaai.co.ke/learner'
    );

    const noteClean = formatStudyNoteForWhatsApp({
      id: 'n1',
      title: 'Photosynthesis',
      content: 'Plants convert sunlight into food.',
      subject: 'Biology',
      grade: 'Grade 10',
      topic: 'Photosynthesis',
      source: 'ai_answer',
      masteryStatus: 'new',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    expect(noteClean).not.toContain('ref=');

    const noteRef = formatStudyNoteForWhatsApp(
      {
        id: 'n1',
        title: 'Photosynthesis',
        content: 'Plants convert sunlight into food.',
        subject: 'Biology',
        grade: 'Grade 10',
        topic: 'Photosynthesis',
        source: 'ai_answer',
        masteryStatus: 'new',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      'SOMO-L9VN6PKU'
    );
    expect(noteRef).toContain('ref=SOMO-L9VN6PKU&utm_source=whatsapp');

    const akiliRef = formatAkiliAnswerForWhatsApp({
      topic: 'Soil erosion',
      explanation: 'Soil erosion removes fertile topsoil through water or wind.',
      referralCode: 'SOMO-L9VN6PKU',
    });
    expect(akiliRef).toContain('ref=SOMO-L9VN6PKU&utm_source=whatsapp');

    const quizRef = formatQuizResultForWhatsApp({
      topic: 'Fractions',
      score: 90,
      referralCode: 'SOMO-L9VN6PKU',
    });
    expect(quizRef).toContain('ref=SOMO-L9VN6PKU&utm_source=whatsapp');
  });

  it('defines 10 valid, grade-matched Grade 10 launch priority subjects', () => {
    expect(GRADE10_TOP10_PRIORITY_IDS).toHaveLength(10);
    expect(new Set(GRADE10_TOP10_PRIORITY_IDS).size).toBe(10);

    for (const id of GRADE10_TOP10_PRIORITY_IDS) {
      const subject = grade10CurriculumStaging.subjects.find((s) => s.id === id);
      expect(subject).toBeDefined();
      expect(subject!.official_source.document_grade_matched).toBe(true);
      expect(isGrade10PrioritySubject(id)).toBe(true);
    }

    expect(isGrade10PrioritySubject('ke-cbe-g10-marine-and-fisheries-technology')).toBe(false);
  });

  it('keeps geminiService error classes strictly identical to lightweight aiErrors', () => {
    expect(RateLimitError).toBe(BaseRateLimitError);
    expect(SystemQuotaError).toBe(BaseSystemQuotaError);
  });
});
