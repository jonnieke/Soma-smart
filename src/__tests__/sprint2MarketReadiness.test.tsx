import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import {
  parseSentryDsn,
  reportClientError,
  resetErrorMonitorStateForTests,
  sanitizeErrorMessage,
} from '../services/errorMonitorService';
import { PrivacyPolicyPage } from '../pages/PrivacyPolicyPage';
import { TermsOfServicePage } from '../pages/TermsOfServicePage';
import { RegistrationModal } from '../components/RegistrationModal';

vi.mock('../services/analyticsEventService', () => ({
  trackAnalyticsEvent: vi.fn(() => Promise.resolve()),
}));

const registerStudentMock = vi.fn(async () => ({ success: true, data: 'SOMA-ABCD-2345' }));

vi.mock('../context/AppContext', () => ({
  useApp: () => ({
    registerStudent: registerStudentMock,
    registerSchool: vi.fn(),
    registerTeacher: vi.fn(),
    studentCode: 'SOMA-ABCD-2345',
  }),
}));

vi.mock('canvas-confetti', () => ({ default: vi.fn() }));

describe('Sprint 2 — Telemetry, Kenya DPA legal pages & parental consent', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetErrorMonitorStateForTests();
  });

  it('redacts tokens, emails, and Kenyan phone numbers from error messages', () => {
    const raw =
      'Failed Bearer eyJhbGciOiJIUzI1NiJ9.abcdefg12345 for parent@example.co.ke phone 0712345678 and +254712345679';
    const clean = sanitizeErrorMessage(raw);
    expect(clean).not.toContain('eyJhbGciOi');
    expect(clean).not.toContain('parent@example.co.ke');
    expect(clean).not.toContain('0712345678');
    expect(clean).not.toContain('254712345679');
    expect(clean).toContain('[REDACTED]');
    expect(clean).toContain('[EMAIL_REDACTED]');
    expect(clean).toContain('[PHONE_REDACTED]');
  });

  it('parses valid Sentry DSNs and rejects invalid ones', () => {
    expect(parseSentryDsn('https://abc123@o456.ingest.sentry.io/789')).toEqual({
      envelopeUrl: 'https://o456.ingest.sentry.io/api/789/envelope/',
      publicKey: 'abc123',
    });
    expect(parseSentryDsn('')).toBeNull();
    expect(parseSentryDsn('not-a-url')).toBeNull();
    expect(parseSentryDsn('https://missing-project.sentry.io/')).toBeNull();
  });

  it('deduplicates repeated client error reports', async () => {
    const { trackAnalyticsEvent } = await import('../services/analyticsEventService');
    reportClientError(new Error('ChunkLoadError: boom'), { source: 'ErrorBoundary' });
    reportClientError(new Error('ChunkLoadError: boom'), { source: 'ErrorBoundary' });
    expect(trackAnalyticsEvent).toHaveBeenCalledTimes(1);
  });

  it('renders Privacy Policy with Kenya DPA Section 33 and ODPC rights', () => {
    render(
      <HelmetProvider>
        <MemoryRouter>
          <PrivacyPolicyPage />
        </MemoryRouter>
      </HelmetProvider>
    );
    expect(screen.getByText(/Section 33 of Kenya's Data Protection Act, 2019/i)).toBeTruthy();
    expect(screen.getByText(/Office of the Data Protection Commissioner \(ODPC\)/i)).toBeTruthy();
    expect(screen.getByText(/parent or guardian consent/i)).toBeTruthy();
  });

  it('renders Terms of Service with KICD/KNEC independence notice and Pesapal terms', () => {
    render(
      <HelmetProvider>
        <MemoryRouter>
          <TermsOfServicePage />
        </MemoryRouter>
      </HelmetProvider>
    );
    expect(screen.getByText(/KICD & KNEC Independence Notice/i)).toBeTruthy();
    expect(screen.getByText(/Pesapal/i)).toBeTruthy();
    expect(screen.getByText(/60% creator \/ 40% platform/i)).toBeTruthy();
  });

  it('requires parental consent checkbox for Senior/Junior student signup', async () => {
    render(
      <MemoryRouter>
        <RegistrationModal
          isOpen
          onClose={vi.fn()}
          onSuccess={vi.fn()}
          onSwitchToLogin={vi.fn()}
          initialRole="STUDENT"
        />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /Senior/i }));
    fireEvent.change(screen.getByPlaceholderText(/e\.g\. Jane Wanjiku/i), {
      target: { value: 'Amina Otieno' },
    });
    const gradeSelect = screen.getByRole('combobox');
    fireEvent.change(gradeSelect, { target: { value: 'Grade 10 (CBC Senior)' } });
    fireEvent.change(screen.getByPlaceholderText(/4 digits/i), {
      target: { value: '1234' },
    });
    fireEvent.change(screen.getByPlaceholderText(/0712 345 678/i), {
      target: { value: '0712345678' },
    });

    expect(screen.getByRole('link', { name: 'Privacy Policy' }).getAttribute('href')).toBe(
      '/privacy'
    );
    expect(screen.getByRole('link', { name: 'Terms of Service' }).getAttribute('href')).toBe(
      '/terms'
    );

    fireEvent.submit(screen.getByPlaceholderText(/e\.g\. Jane Wanjiku/i).closest('form')!);
    expect(
      await screen.findByText(/confirm parent or guardian consent under Kenya's Data Protection Act/i)
    ).toBeTruthy();
    expect(registerStudentMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.submit(screen.getByPlaceholderText(/e\.g\. Jane Wanjiku/i).closest('form')!);
    expect(registerStudentMock).toHaveBeenCalledTimes(1);
  });
});
