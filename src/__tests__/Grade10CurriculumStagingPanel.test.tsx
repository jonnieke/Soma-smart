import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Grade10CurriculumStagingPanel } from '../components/Grade10CurriculumStagingPanel';
import { grade10CurriculumService } from '../services/grade10CurriculumService';

vi.spyOn(grade10CurriculumService, 'fetchLiveSubjectStatuses');
vi.spyOn(grade10CurriculumService, 'fetchOfficialStrands');

describe('Grade10CurriculumStagingPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(grade10CurriculumService.fetchLiveSubjectStatuses).mockResolvedValue({});
    vi.mocked(grade10CurriculumService.fetchOfficialStrands).mockResolvedValue([]);
  });

  it('shows staging banner, KPI counts, and Marine & Fisheries Grade 11 mismatch alert', async () => {
    render(<Grade10CurriculumStagingPanel mode="admin" />);

    expect(
      screen.getByText(/Staging Index Only — Draft topics are not official KICD curriculum/i)
    ).toBeTruthy();
    expect(screen.getByText('39')).toBeTruthy();
    expect(screen.getByText('136')).toBeTruthy();
    expect(screen.getByText('479')).toBeTruthy();
    expect(screen.getByText(/0\/39 published to learners/i)).toBeTruthy();

    expect(screen.getByRole('alert').textContent).toContain('Marine and Fisheries Technology');
    expect(screen.getByRole('alert').textContent).toContain(
      'Marine & Fisheries Technology Grade 11 - July 2025.pdf'
    );

    await waitFor(() =>
      expect(grade10CurriculumService.fetchLiveSubjectStatuses).toHaveBeenCalled()
    );
  });

  it('filters by pathway and shows the correct pathway mathematics rule', async () => {
    render(<Grade10CurriculumStagingPanel mode="teacher" />);

    const pathwaySelect = screen.getByLabelText(/Filter by Grade 10 pathway/i);
    fireEvent.change(pathwaySelect, { target: { value: 'stem' } });
    expect(screen.getByText(/Core Mathematics/i, { selector: 'strong' })).toBeTruthy();

    fireEvent.change(pathwaySelect, { target: { value: 'social_sciences' } });
    expect(screen.getByText(/Essential Mathematics/i, { selector: 'strong' })).toBeTruthy();
  });

  it('labels provisional draft topics clearly and blocks official strand entry for mismatched source', async () => {
    render(<Grade10CurriculumStagingPanel mode="teacher" />);

    expect(screen.getByText('DRAFT — NOT OFFICIAL')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Inspect flagged record/i }));
    await waitFor(() =>
      expect(
        screen.getByText(/Grade 11 title mismatch — official strand submission blocked/i)
      ).toBeTruthy()
    );

    const submitButton = screen.getByRole('button', {
      name: /Submit Official Source-Cited Strand/i,
    }) as HTMLButtonElement;
    expect(submitButton.disabled).toBe(true);
  });
});
