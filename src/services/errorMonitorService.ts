import { trackAnalyticsEvent } from './analyticsEventService';

const MAX_REPORTS_PER_SESSION = 8;
const reportedMessages = new Set<string>();
let globalListenersAttached = false;

export interface ParsedSentryDsn {
  envelopeUrl: string;
  publicKey: string;
}

/**
 * Redacts sensitive tokens, emails, and Kenyan phone numbers from error text
 * before sending crash reports externally.
 */
export function sanitizeErrorMessage(input: unknown): string {
  const raw = input instanceof Error ? `${input.name}: ${input.message}` : String(input || 'Unknown error');
  return raw
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
    .replace(/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.?[A-Za-z0-9_-]*/g, '[JWT_REDACTED]')
    .replace(/[A-Za-z0-9_-]{24,}\.[A-Za-z0-9_-]{24,}/g, '[TOKEN_REDACTED]')
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[EMAIL_REDACTED]')
    .replace(/(?:\+?254|0)[17]\d{8}\b/g, '[PHONE_REDACTED]')
    .slice(0, 500);
}

/** Parses a Sentry DSN into its envelope endpoint and public key. */
export function parseSentryDsn(dsn?: string | null): ParsedSentryDsn | null {
  if (!dsn || typeof dsn !== 'string') return null;
  try {
    const parsed = new URL(dsn.trim());
    const publicKey = parsed.username;
    const projectId = parsed.pathname.replace(/^\/+|\/+$/g, '');
    if (!publicKey || !projectId || !/^https?:$/.test(parsed.protocol)) return null;
    const envelopeUrl = `${parsed.protocol}//${parsed.host}/api/${projectId}/envelope/`;
    return { envelopeUrl, publicKey };
  } catch {
    return null;
  }
}

export function resetErrorMonitorStateForTests(): void {
  reportedMessages.clear();
  globalListenersAttached = false;
}

export function reportClientError(
  error: unknown,
  context: { source?: string; componentStack?: string } = {}
): void {
  try {
    const sanitized = sanitizeErrorMessage(error);
    const dedupeKey = `${context.source || 'app'}::${sanitized}`;
    if (reportedMessages.has(dedupeKey) || reportedMessages.size >= MAX_REPORTS_PER_SESSION) {
      return;
    }
    reportedMessages.add(dedupeKey);

    const route = typeof window !== 'undefined' ? window.location.pathname : 'unknown';

    // Best-effort lightweight Sentry envelope transport (zero SDK bundle weight)
    const dsn = parseSentryDsn(import.meta.env.VITE_SENTRY_DSN);
    if (dsn && typeof fetch === 'function') {
      const eventId =
        typeof globalThis.crypto?.randomUUID === 'function'
          ? globalThis.crypto.randomUUID().replace(/-/g, '')
          : `${Date.now().toString(16)}${Math.random().toString(16).slice(2, 18)}`;
      const sentAt = new Date().toISOString();
      const header = JSON.stringify({ event_id: eventId, sent_at: sentAt, dsn: import.meta.env.VITE_SENTRY_DSN });
      const itemHeader = JSON.stringify({ type: 'event' });
      const eventBody = JSON.stringify({
        event_id: eventId,
        timestamp: Date.now() / 1000,
        level: 'error',
        platform: 'javascript',
        message: sanitized,
        tags: {
          source: context.source || 'app',
          route,
        },
        extra: context.componentStack
          ? { componentStack: context.componentStack.slice(0, 600) }
          : undefined,
      });

      const envelope = `${header}\n${itemHeader}\n${eventBody}`;
      void fetch(`${dsn.envelopeUrl}?sentry_version=7&sentry_key=${encodeURIComponent(dsn.publicKey)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-sentry-envelope' },
        body: envelope,
        keepalive: true,
      }).catch(() => undefined);
    }

    // Best-effort internal analytics beacon
    void Promise.resolve(
      trackAnalyticsEvent({
        eventType: 'FUNNEL',
        eventName: 'client_error',
        path: route,
        metadata: {
          source: context.source || 'app',
          message: sanitized,
        },
      })
    ).catch(() => undefined);
  } catch {
    // Monitoring must never break the learner app.
  }
}

export function initGlobalErrorMonitoring(): void {
  if (globalListenersAttached || typeof window === 'undefined') return;
  globalListenersAttached = true;

  window.addEventListener('error', (event) => {
    reportClientError(event.error || event.message, { source: 'window.error' });
  });

  window.addEventListener('unhandledrejection', (event) => {
    reportClientError(event.reason, { source: 'unhandledrejection' });
  });
}
