// Shared HMAC-signed student session token, PIN hashing, and Kenyan phone/code normalization helpers.

export interface StudentTokenPayload {
  uid: string;
  code: string;
  exp: number;
  v: 1;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

const getSigningSecret = (): string => {
  const secret =
    Deno.env.get('STUDENT_SESSION_SECRET') ||
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ||
    '';
  if (!secret) {
    throw new Error('Student session signing secret is not configured');
  }
  return secret;
};

const toBase64Url = (bytes: Uint8Array): string => {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const fromBase64Url = (input: string): Uint8Array => {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
};

const constantTimeEqual = (a: string, b: string): boolean => {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
};

const importHmacKey = async (secret: string): Promise<CryptoKey> =>
  crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );

const hmacSha256Base64Url = async (data: string, secret: string): Promise<string> => {
  const key = await importHmacKey(secret);
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(data));
  return toBase64Url(new Uint8Array(sig));
};

export async function signStudentToken(params: {
  uid: string;
  code: string;
  ttlSeconds?: number;
}): Promise<string> {
  const secret = getSigningSecret();
  const payload: StudentTokenPayload = {
    uid: params.uid,
    code: params.code,
    exp: Math.floor(Date.now() / 1000) + (params.ttlSeconds ?? 2_592_000),
    v: 1,
  };
  const encodedPayload = toBase64Url(encoder.encode(JSON.stringify(payload)));
  const signature = await hmacSha256Base64Url(encodedPayload, secret);
  return `${encodedPayload}.${signature}`;
}

export async function verifyStudentToken(token: string | null | undefined): Promise<StudentTokenPayload | null> {
  if (!token || typeof token !== 'string') return null;
  const parts = token.trim().split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, signature] = parts;
  if (!encodedPayload || !signature) return null;

  try {
    const secret = getSigningSecret();
    const expectedSig = await hmacSha256Base64Url(encodedPayload, secret);
    if (!constantTimeEqual(signature, expectedSig)) return null;

    const payload = JSON.parse(decoder.decode(fromBase64Url(encodedPayload))) as StudentTokenPayload;
    if (!payload?.uid || !payload?.code || payload.v !== 1) return null;
    if (typeof payload.exp !== 'number' || payload.exp <= Math.floor(Date.now() / 1000)) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

const sha256Hex = async (input: string): Promise<string> => {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(input));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
};

export async function hashPin(pin: string, salt?: string): Promise<string> {
  const randomBytes = crypto.getRandomValues(new Uint8Array(16));
  const usedSalt =
    salt ||
    Array.from(randomBytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  const hash = await sha256Hex(`soma-pin-v1:${usedSalt}:${pin.trim()}`);
  return `v1:${usedSalt}:${hash}`;
}

export async function verifyPin(
  pin: string,
  storedHash?: string | null,
  legacyPlainPin?: string | null
): Promise<{ matched: boolean; needsUpgrade: boolean }> {
  const trimmed = String(pin || '').trim();
  if (!/^\d{4,6}$/.test(trimmed)) {
    return { matched: false, needsUpgrade: false };
  }

  if (storedHash && storedHash.startsWith('v1:')) {
    const parts = storedHash.split(':');
    if (parts.length === 3) {
      const expected = await hashPin(trimmed, parts[1]);
      return { matched: constantTimeEqual(expected, storedHash), needsUpgrade: false };
    }
  }

  if (legacyPlainPin && constantTimeEqual(trimmed, String(legacyPlainPin).trim())) {
    return { matched: true, needsUpgrade: true };
  }

  return { matched: false, needsUpgrade: false };
}

export function normalizeKenyanPhoneVariants(raw?: string | null): string[] {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits || digits.length < 9) return [];

  let core9 = '';
  if (digits.startsWith('254') && digits.length >= 12) {
    core9 = digits.slice(3, 12);
  } else if (digits.startsWith('0') && digits.length >= 10) {
    core9 = digits.slice(1, 10);
  } else if (digits.length === 9) {
    core9 = digits;
  } else {
    return [digits, `+${digits}`];
  }

  return [`254${core9}`, `+254${core9}`, `0${core9}`, core9];
}

export function studentCodeVariants(raw?: string | null): string[] {
  const cleaned = String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
  if (!cleaned) return [];

  const compact = cleaned.replace(/-/g, '');
  const variants = new Set<string>([cleaned, compact]);

  // New 8-char Crockford Base32 format: SOMA-XXXX-XXXX or SS-XXXX-XXXX
  const modernMatch = compact.match(/^(SOMA|SOM|SS)([2-9A-HJ-NP-Z]{8})$/);
  if (modernMatch) {
    const prefix = modernMatch[1];
    const body = modernMatch[2];
    const grouped = `${body.slice(0, 4)}-${body.slice(4, 8)}`;
    variants.add(`${prefix}-${grouped}`);
    variants.add(`${prefix}-${body}`);
    variants.add(`${prefix}${body}`);
    if (prefix === 'SOM' || prefix === 'SOMA') {
      variants.add(`SOMA-${grouped}`);
      variants.add(`SOMA${body}`);
    }
    return Array.from(variants);
  }

  // Legacy 4-digit numeric codes: SOMA-1234, SOM-1234, SS-1234
  const legacyDigits = cleaned.match(/^(?:SOMA|SOM|SS)?-?(\d{4,6})$/)?.[1];
  if (legacyDigits) {
    variants.add(`SOMA-${legacyDigits}`);
    variants.add(`SOM-${legacyDigits}`);
    variants.add(`SOMA${legacyDigits}`);
    variants.add(`SOM${legacyDigits}`);
    variants.add(`SS-${legacyDigits}`);
    variants.add(`SS${legacyDigits}`);
  }

  return Array.from(variants);
}

export async function sha256CacheKey(input: string): Promise<string> {
  return sha256Hex(input);
}
