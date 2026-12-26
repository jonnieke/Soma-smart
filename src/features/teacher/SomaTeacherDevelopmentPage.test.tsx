import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { DevelopmentWorkspace } from './SomaTeacherDevelopmentPage';
import { DEVELOPMENT_MODULES } from './somaTeacherDevelopmentCurriculum';

vi.mock('../../context/AppContext', () => ({ useApp: () => ({ role: 'GUEST', userId: null, teacherProfile: null }) }));
afterEach(() => { cleanup(); window.localStorage.clear(); });

const show = (storageKey?: string) => render(<MemoryRouter><DevelopmentWorkspace storageKey={storageKey} /></MemoryRouter>);

describe('Soma Teacher development workspace', () => {
  it('records a baseline only after all six choices, and keeps follow-up locked until training', () => {
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Start baseline readiness check' }));
    expect((screen.getByRole('button', { name: 'Submit readiness check' }) as HTMLButtonElement).disabled).toBe(true);
    DEVELOPMENT_MODULES.forEach(m => {
      const group = screen.getByRole('group', { name: m.baseline.prompt });
      fireEvent.click(within(group).getByRole('radio', { name: m.baseline.options[m.baseline.correct] }));
    });
    fireEvent.click(screen.getByRole('button', { name: 'Submit readiness check' }));
    expect(screen.getByText('6 of 6 recommended responses')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Follow-up', exact: true }));
    expect(screen.getByText('Complete the baseline and pass all six module checks to unlock the follow-up.', { exact: false })).toBeTruthy();
  });
  it('restores device-scoped challenge selections without merging separate accounts', () => {
    const first = show('development-test-account-one');
    fireEvent.click(screen.getByRole('button', { name: 'Pilot insights' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Practical materials and equipment' }));
    expect(JSON.parse(window.localStorage.getItem('development-test-account-one') || '{}').challenges).toEqual(['resources']);
    first.unmount();
    const second = show('development-test-account-one');
    fireEvent.click(screen.getByRole('button', { name: 'Pilot insights' }));
    expect((screen.getByRole('checkbox', { name: 'Practical materials and equipment' }) as HTMLInputElement).checked).toBe(true);
    second.unmount();
    show('development-test-account-two');
    fireEvent.click(screen.getByRole('button', { name: 'Pilot insights' }));
    expect((screen.getByRole('checkbox', { name: 'Practical materials and equipment' }) as HTMLInputElement).checked).toBe(false);
  });
});
