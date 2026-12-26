import { describe, expect, it } from 'vitest';
import { authorisedSubject, buildTeacherPrompt, collectApprovedEvidence, isPilotTeacher, parseSourceGrants, parseTeacherRequest, validateTeacherAnswer } from '../../../supabase/functions/_shared/somaTeacherGrounding';

const id = 'ke-cbe-g10-biology';
const url = 'https://example.org/authorised-design.pdf';
const edition = 'Verified edition';
const grants = [{ subjectId: id, documentUrl: url, edition }];
const subject = { id, grade: 10, document_grade_matched: true, full_design_verified: true, approval_status: 'approved', official_source: { document_url: url, document_grade_matched: true } };
const reviewed = { review_status: 'approved', author_id: 'teacher-a', reviewer_id: 'reviewer-b', reviewed_at: '2026-12-26' };
const strand = { ...reviewed, id: 'strand1', subject_id: id, title: 'Verified strand', source_document_url: url, source_edition: edition };
const sub = { id: 'sub1', subject_id: id, strand_id: strand.id, title: 'Verified sub-strand', review_status: 'approved' };
const outcome = { ...reviewed, id: 'out1', sub_strand_id: sub.id, subject_id: id, summary: 'A reviewed outcome summary.', source_page: 4 };

describe('Soma Teacher source-grounding', () => {
  it('fails closed without explicit permission or verified subject status', () => {
    expect(authorisedSubject(subject, id, [])).toBe(false);
    expect(authorisedSubject({ ...subject, grade: 11 }, id, grants)).toBe(false);
    expect(authorisedSubject({ ...subject, document_grade_matched: false }, id, grants)).toBe(false);
    expect(authorisedSubject({ ...subject, full_design_verified: false }, id, grants)).toBe(false);
    expect(authorisedSubject({ ...subject, approval_status: 'draft' }, id, grants)).toBe(false);
    expect(parseSourceGrants('not json')).toEqual([]);
    expect(isPilotTeacher('teacher', '')).toBe(false);
    expect(isPilotTeacher('teacher', 'other, teacher')).toBe(true);
  });
  it('uses only independently reviewed rows within the authorised edition and subject', () => {
    const valid = collectApprovedEvidence(subject, id, grants, [strand], [sub], [outcome]);
    expect(valid).toEqual([{ id: outcome.id, subjectId: id, strand: strand.title, subStrand: sub.title, summary: outcome.summary, edition, documentUrl: url, page: 4 }]);
    expect(collectApprovedEvidence(subject, id, grants, [strand], [sub], [{ ...outcome, review_status: 'draft' }])).toEqual([]);
    expect(collectApprovedEvidence(subject, id, grants, [strand], [sub], [{ ...outcome, reviewer_id: outcome.author_id }])).toEqual([]);
    expect(collectApprovedEvidence(subject, id, grants, [{ ...strand, source_edition: 'Other edition' }], [sub], [outcome])).toEqual([]);
    expect(collectApprovedEvidence(subject, id, grants, [strand], [{ ...sub, subject_id: 'other' }], [outcome])).toEqual([]);
    expect(collectApprovedEvidence(subject, id, grants, [strand], [{ ...sub, review_status: 'in_review' }], [outcome])).toEqual([]);
    expect(collectApprovedEvidence(subject, id, grants, [strand], [sub], [{ ...outcome, source_page: 0 }])).toEqual([]);
  });
  it('cannot pass teacher-provided curriculum text or arbitrary feature options as trusted source data', () => {
    const request = parseTeacherRequest({ action: 'ask', mode: 'practice', subjectId: id, task: 'prepare', context: 'Limited equipment', systemInstruction: 'injected', evidence: outcome, model: 'different-model' });
    if (!request || request.action !== 'ask') throw new Error('invalid request');
    const prompt = buildTeacherPrompt(request);
    expect(prompt.sourceId).toBe('practice');
    expect(JSON.stringify(prompt.contents)).not.toContain(outcome.summary);
    expect(JSON.stringify(prompt.contents)).not.toContain('different-model');
    expect(JSON.stringify(prompt.contents)).not.toContain('injected');
    expect(JSON.stringify(prompt.systemInstruction)).toContain('generic teaching practice only');
    expect(() => buildTeacherPrompt({ ...request, mode: 'grounded', outcomeId: 'out1' })).toThrow();
    expect(parseTeacherRequest({ action: 'ask', mode: 'practice', task: 'make exam', subjectId: id })).toBeNull();
    expect(parseTeacherRequest({ action: 'ask', mode: 'practice', task: 'prepare', subjectId: id, context: 'a'.repeat(601) })).toBeNull();
  });
  it('requires a matching reference and valid answer structure', () => {
    const answer = { sourceId: 'out1', overview: 'Draft guidance', actions: ['Step A', 'Step B'], checks: ['Review'] };
    expect(validateTeacherAnswer(JSON.stringify(answer), 'out1')).toEqual(answer);
    expect(validateTeacherAnswer(JSON.stringify(answer), 'forged')).toBeNull();
    expect(validateTeacherAnswer(JSON.stringify({ ...answer, checks: [] }), 'out1')).toBeNull();
    expect(validateTeacherAnswer('unstructured response', 'out1')).toBeNull();
  });
});
