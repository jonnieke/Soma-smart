import { supabase } from '../lib/supabase';

export const STUDENT_TOKEN_KEY = 'soma_student_token';
export const ACTIVE_STUDENT_KEY = 'soma_active_student';
export const LEGACY_STUDENT_PIN_KEY = 'soma_active_student_pin';

export function getStoredStudentToken(): string {
  try {
    return localStorage.getItem(STUDENT_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setStoredStudentToken(token: string): void {
  try {
    if (token) {
      localStorage.setItem(STUDENT_TOKEN_KEY, token);
    } else {
      localStorage.removeItem(STUDENT_TOKEN_KEY);
    }
    // Always remove legacy plaintext PIN whenever managing signed tokens.
    localStorage.removeItem(LEGACY_STUDENT_PIN_KEY);
  } catch {
    // Ignore storage errors in restricted WebViews.
  }
}

export function clearStoredStudentToken(): void {
  try {
    localStorage.removeItem(STUDENT_TOKEN_KEY);
    localStorage.removeItem(LEGACY_STUDENT_PIN_KEY);
  } catch {
    // Ignore storage errors in restricted WebViews.
  }
}

/**
 * Builds authenticated headers for Edge Function proxy calls.
 * Sends Supabase JWT when available and signed `x-student-token` for student-code sessions.
 * Never reads or sends any plaintext PIN.
 */
export async function getStudentAuthHeaders(
  baseHeaders: Record<string, string> = {}
): Promise<Record<string, string>> {
  const headers: Record<string, string> = { ...baseHeaders };

  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (session?.access_token) {
      headers['Authorization'] = `Bearer ${session.access_token}`;
    }
  } catch {
    // Continue with student token if Supabase session lookup fails offline.
  }

  const studentToken = getStoredStudentToken();
  if (studentToken) {
    headers['x-student-token'] = studentToken;
  }

  try {
    const studentCode = localStorage.getItem(ACTIVE_STUDENT_KEY) || '';
    if (studentCode) {
      headers['x-student-code'] = studentCode;
    }
  } catch {
    // Ignore storage errors.
  }

  return headers;
}
