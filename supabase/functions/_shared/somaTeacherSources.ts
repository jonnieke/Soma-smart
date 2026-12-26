import { authorisedSubject, collectApprovedEvidence, isPilotTeacher, parseSourceGrants, type TeacherEvidence } from './somaTeacherGrounding.ts';

// All reads are limited to a subject, are read-only, and require an explicitly
// authorised source edition plus a pilot teacher. The caller authenticates first.
export async function loadTeacherEvidence(supabase: any, userId: string, subjectId: string,
  pilotIds: string, sourceGrants: string, selectedId?: string): Promise<TeacherEvidence[]> {
  if (!isPilotTeacher(userId, pilotIds)) return [];
  const grants = parseSourceGrants(sourceGrants);
  if (!grants.some(grant => grant.subjectId === subjectId)) return [];
  const { data: subject, error: subjectError } = await supabase.from('curriculum_subjects')
    .select('id,grade,document_grade_matched,full_design_verified,approval_status,official_source')
    .eq('id', subjectId).eq('grade', 10).maybeSingle();
  if (subjectError) throw new Error('Curriculum verification is temporarily unavailable.');
  if (!authorisedSubject(subject, subjectId, grants)) return [];
  let query = supabase.from('curriculum_official_outcomes')
    .select('id,subject_id,sub_strand_id,summary,source_page,review_status,author_id,reviewer_id,reviewed_at')
    .eq('subject_id', subjectId).eq('review_status', 'approved');
  if (selectedId) query = query.eq('id', selectedId);
  const { data: outcomes, error: outcomeError } = await query.order('id').limit(selectedId ? 1 : 100);
  if (outcomeError) throw new Error('Curriculum verification is temporarily unavailable.');
  if (!outcomes?.length) return [];
  const subIds = [...new Set(outcomes.map((o: { sub_strand_id: string }) => o.sub_strand_id))];
  const { data: subs, error: subError } = await supabase.from('curriculum_official_sub_strands')
    .select('id,subject_id,strand_id,title,review_status')
    .eq('subject_id', subjectId).eq('review_status', 'approved').in('id', subIds);
  if (subError) throw new Error('Curriculum verification is temporarily unavailable.');
  if (!subs?.length) return [];
  const strandIds = [...new Set(subs.map((s: { strand_id: string }) => s.strand_id))];
  const { data: strands, error: strandError } = await supabase.from('curriculum_official_strands')
    .select('id,subject_id,title,review_status,source_document_url,source_edition,author_id,reviewer_id,reviewed_at')
    .eq('subject_id', subjectId).eq('review_status', 'approved').in('id', strandIds);
  if (strandError) throw new Error('Curriculum verification is temporarily unavailable.');
  return collectApprovedEvidence(subject, subjectId, grants, strands || [], subs, outcomes);
}
