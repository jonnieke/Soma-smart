export const CROCKFORD_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

/**
 * Generates a collision-resistant student code formatted `<PREFIX>-XXXX-XXXX`
 * (~1.09 trillion combinations per prefix using crypto RNG; no ambiguous 0/O/1/I chars).
 */
export function generateStudentCode(prefix: 'SOMA' | 'SS' | string = 'SOMA'): string {
  const cleanPrefix = prefix.replace(/[^A-Za-z0-9]/g, '').toUpperCase() || 'SOMA';
  const bytes = new Uint8Array(8);
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 8; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let body = '';
  for (let i = 0; i < 8; i++) {
    body += CROCKFORD_ALPHABET[bytes[i] % CROCKFORD_ALPHABET.length];
  }
  return `${cleanPrefix}-${body.slice(0, 4)}-${body.slice(4, 8)}`;
}

/**
 * Returns normalized lookup variants supporting both legacy 4-digit codes
 * (`SOMA-1234`, `SOM-1234`, `SS-1234`) and new 8-character Base32 codes.
 */
export function studentCodeVariants(raw?: string | null): string[] {
  const cleaned = String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
  if (!cleaned) return [];

  const compact = cleaned.replace(/-/g, '');
  const variants = new Set<string>([cleaned, compact]);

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

/** Normalizes Kenyan phone numbers (`07XX`, `01XX`, `+254...`) to `254XXXXXXXXX`. */
export function normalizeKenyanPhone(raw?: string | null): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('254')) return digits;
  if (digits.startsWith('0')) return `254${digits.slice(1)}`;
  if (digits.length === 9) return `254${digits}`;
  return digits;
}
