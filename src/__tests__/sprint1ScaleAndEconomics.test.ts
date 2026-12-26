import { beforeEach, describe, expect, it } from 'vitest';
import {
  AI_FAIR_USE_LIMITS,
  ELEVENLABS_SAFE_CHAR_LIMITS,
  WHATSAPP_DAILY_LIMITS,
  estimateElevenLabsKes,
} from '../config/aiEconomics';
import {
  LEGACY_STUDENT_PIN_KEY,
  STUDENT_TOKEN_KEY,
  clearStoredStudentToken,
  getStudentAuthHeaders,
  setStoredStudentToken,
} from '../services/studentAuthHeaders';
import {
  generateStudentCode,
  normalizeKenyanPhone,
  studentCodeVariants,
} from '../utils/studentCode';

describe('Sprint 1 — 100k+ student codes, signed auth headers & AI unit economics', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('generates collision-free 8-char Crockford Base32 student codes (no 0/1/I/O)', () => {
    const generated = new Set<string>();
    for (let i = 0; i < 5000; i++) {
      const code = generateStudentCode('SOMA');
      expect(code).toMatch(/^SOMA-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/);
      const body = code.replace(/^SOMA-/, '');
      expect(body).not.toMatch(/[01IO]/);
      generated.add(code);
    }
    expect(generated.size).toBe(5000);

    const schoolCode = generateStudentCode('SS');
    expect(schoolCode).toMatch(/^SS-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/);
  });

  it('supports both legacy 4-digit and modern 8-char student code variants', () => {
    expect(studentCodeVariants('soma-1234')).toEqual(
      expect.arrayContaining(['SOMA-1234', 'SOM-1234', 'SOMA1234', 'SS-1234'])
    );
    expect(studentCodeVariants('somaabcd2345')).toEqual(
      expect.arrayContaining(['SOMA-ABCD-2345', 'SOMAABCD2345'])
    );
    expect(studentCodeVariants('ss-wxyz-6789')).toEqual(
      expect.arrayContaining(['SS-WXYZ-6789', 'SSWXYZ6789'])
    );
  });

  it('normalizes Kenyan phone numbers cleanly', () => {
    expect(normalizeKenyanPhone('0712345678')).toBe('254712345678');
    expect(normalizeKenyanPhone('+254 712 345 678')).toBe('254712345678');
    expect(normalizeKenyanPhone('0112345678')).toBe('254112345678');
    expect(normalizeKenyanPhone('712345678')).toBe('254712345678');
  });

  it('stores signed student tokens and purges legacy plaintext PINs', async () => {
    localStorage.setItem(LEGACY_STUDENT_PIN_KEY, '1234');
    localStorage.setItem('soma_active_student', 'SOMA-ABCD-2345');

    setStoredStudentToken('eyPayload.sig');
    expect(localStorage.getItem(STUDENT_TOKEN_KEY)).toBe('eyPayload.sig');
    expect(localStorage.getItem(LEGACY_STUDENT_PIN_KEY)).toBeNull();

    const headers = await getStudentAuthHeaders({ 'Content-Type': 'application/json' });
    expect(headers['x-student-token']).toBe('eyPayload.sig');
    expect(headers['x-student-code']).toBe('SOMA-ABCD-2345');
    expect(headers['Content-Type']).toBe('application/json');

    clearStoredStudentToken();
    expect(localStorage.getItem(STUDENT_TOKEN_KEY)).toBeNull();
  });

  it('enforces margin-safe AI, ElevenLabs, and WhatsApp daily economics', () => {
    // No 99,999,999 unlimited traps on KES 20 daily pass
    for (const limit of Object.values(AI_FAIR_USE_LIMITS.DAILY)) {
      expect(limit).toBeLessThan(200);
    }

    // FREE tier uses browser speechSynthesis (KES 0)
    expect(ELEVENLABS_SAFE_CHAR_LIMITS.FREE.listen_and_learn_voice).toBe(0);
    expect(ELEVENLABS_SAFE_CHAR_LIMITS.FREE.listen_and_learn_podcast).toBe(0);
    expect(ELEVENLABS_SAFE_CHAR_LIMITS.FREE.conversational_voice).toBe(0);

    // Worst-case DAILY (KES 20 pass) ElevenLabs cost must stay strictly under KES 20
    const dailyMaxChars =
      ELEVENLABS_SAFE_CHAR_LIMITS.DAILY.listen_and_learn_voice +
      ELEVENLABS_SAFE_CHAR_LIMITS.DAILY.listen_and_learn_podcast +
      ELEVENLABS_SAFE_CHAR_LIMITS.DAILY.conversational_voice;
    expect(estimateElevenLabsKes(dailyMaxChars)).toBeLessThan(20);

    // WhatsApp daily caps
    expect(WHATSAPP_DAILY_LIMITS.FREE).toBeGreaterThan(0);
    expect(WHATSAPP_DAILY_LIMITS.FREE).toBeLessThan(WHATSAPP_DAILY_LIMITS.PAID);
  });
});
