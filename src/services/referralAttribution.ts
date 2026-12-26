const PENDING_REFERRAL_KEY = 'soma_pending_referral_code';
const REFERRAL_TTL_MS = 14 * 24 * 60 * 60 * 1000;
const REFERRAL_CODE_REGEX = /^[A-Z0-9-]{4,24}$/;

/**
 * Builds a collision-free referral code from a student's code (supports both
 * modern 8-char Base32 `SOMA-L9VN-6PKU` -> `SOMO-L9VN6PKU` and legacy 4-digit
 * `SOMA-1234` -> `SOMO-1234`).
 */
export function buildReferralCode(studentCode?: string | null, userId?: string | null): string {
  const cleanedCode = String(studentCode || '')
    .trim()
    .toUpperCase()
    .replace(/^(SOMA|SOM|SS)-?/i, '')
    .replace(/[^A-Z0-9]/g, '');

  if (cleanedCode.length >= 4) {
    return `SOMO-${cleanedCode}`;
  }

  const cleanedUid = String(userId || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);

  if (cleanedUid.length >= 4) {
    return `SOMO-${cleanedUid}`;
  }

  return 'SOMO-FRIEND';
}

export function captureReferralFromUrl(search: string): string | null {
  try {
    const params = new URLSearchParams(search || '');
    const raw = (params.get('ref') || '').trim().toUpperCase();
    if (!raw || !REFERRAL_CODE_REGEX.test(raw)) return null;
    localStorage.setItem(
      PENDING_REFERRAL_KEY,
      JSON.stringify({ code: raw, capturedAt: Date.now() })
    );
    return raw;
  } catch {
    return null;
  }
}

export function getPendingReferralCode(): string | null {
  try {
    const raw = localStorage.getItem(PENDING_REFERRAL_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { code?: string; capturedAt?: number };
    if (!parsed?.code || typeof parsed.capturedAt !== 'number') {
      localStorage.removeItem(PENDING_REFERRAL_KEY);
      return null;
    }
    if (Date.now() - parsed.capturedAt > REFERRAL_TTL_MS) {
      localStorage.removeItem(PENDING_REFERRAL_KEY);
      return null;
    }
    return REFERRAL_CODE_REGEX.test(parsed.code) ? parsed.code : null;
  } catch {
    return null;
  }
}

export function clearPendingReferralCode(): void {
  try {
    localStorage.removeItem(PENDING_REFERRAL_KEY);
  } catch {
    // ignore storage errors
  }
}

export function appendReferralParam(url: string, referralCode?: string | null): string {
  const code = String(referralCode || '').trim().toUpperCase();
  if (!code || code === 'SOMO-FRIEND' || !REFERRAL_CODE_REGEX.test(code)) {
    return url;
  }
  const separator = url.includes('?') ? '&' : '?';
  return `${url}${separator}ref=${encodeURIComponent(code)}&utm_source=whatsapp`;
}
