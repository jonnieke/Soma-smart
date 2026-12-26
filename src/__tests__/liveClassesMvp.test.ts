import { describe, expect, it } from 'vitest';
import {
  calculateLiveClassSplit,
  formatLiveClassWhatsAppInvite,
  generateLiveInviteCode,
  generateRoomSlug,
  getAudioCapturePreset,
  resolveAcquisitionSource,
} from '../services/liveClassService';

describe('Live Classes, Special Programs & 1-on-1 Tuition MVP', () => {
  it('calculates 15% BYO and 20% marketplace commission splits accurately', () => {
    for (const amount of [200, 1000, 1500, 4000]) {
      const byo = calculateLiveClassSplit(amount, 'BYO_INVITE');
      expect(byo.feeRate).toBe(0.15);
      expect(byo.platformFeeKes + byo.teacherNetKes).toBe(amount);

      const mkt = calculateLiveClassSplit(amount, 'MARKETPLACE');
      expect(mkt.feeRate).toBe(0.2);
      expect(mkt.platformFeeKes + mkt.teacherNetKes).toBe(amount);
    }

    expect(calculateLiveClassSplit(1000, 'BYO_INVITE').teacherNetKes).toBe(850);
    expect(calculateLiveClassSplit(1000, 'MARKETPLACE').teacherNetKes).toBe(800);
    expect(calculateLiveClassSplit(0, 'BYO_INVITE').teacherNetKes).toBe(0);
  });

  it('resolves acquisition source from invite URL query string', () => {
    expect(resolveAcquisitionSource('?source=marketplace')).toBe('MARKETPLACE');
    expect(resolveAcquisitionSource('?source=MARKETPLACE&ref=abc')).toBe('MARKETPLACE');
    expect(resolveAcquisitionSource('')).toBe('BYO_INVITE');
    expect(resolveAcquisitionSource('?ref=teacher')).toBe('BYO_INVITE');
  });

  it('generates Crockford Base32 invite codes without ambiguous 0/1/I/O characters', () => {
    for (let i = 0; i < 20; i++) {
      const code = generateLiveInviteCode();
      expect(code).toMatch(/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8}$/);
      expect(code).not.toMatch(/[01IO]/);
    }
    const slug = generateRoomSlug('Grade 10 Piano & Theory!');
    expect(slug).toMatch(/^soma-grade-10-piano-theory-[a-z0-9]{6}$/);
  });

  it('disables voice processing in Studio Music Audio Mode', () => {
    expect(getAudioCapturePreset(true)).toEqual({
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
    });
    expect(getAudioCapturePreset(false)).toEqual({
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    });
  });

  it('formats a complete Kenyan WhatsApp invite message with kit list and link', () => {
    const msg = formatLiveClassWhatsAppInvite(
      {
        title: 'Beginner Piano Foundations',
        teacher_name: 'Mwalimu Grace',
        invite_code: 'ABCD2345',
        price_kes: 2500,
        pricing_model: 'PACK_4',
        schedule_summary: 'Sat 10:00 AM EAT',
        required_kit: '61-key keyboard or acoustic piano',
        music_audio_mode: true,
      },
      'https://www.somaai.co.ke'
    );

    expect(msg).toContain('Beginner Piano Foundations');
    expect(msg).toContain('Mwalimu Grace');
    expect(msg).toContain('KES 2,500');
    expect(msg).toContain('4-Lesson Pack');
    expect(msg).toContain('61-key keyboard or acoustic piano');
    expect(msg).toContain('Studio Music Mode enabled');
    expect(msg).toContain('https://www.somaai.co.ke/live/ABCD2345');
  });
});
