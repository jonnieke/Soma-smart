# Soma Teacher Phase 2 — source-grounded assistance

The assistant runs inside the existing authenticated teacher workspace and uses the existing Gemini proxy / teacher_ai plan controls. It has two modes:

- **General teaching practice:** requires a signed-in teacher (or server-verified administrator). It gives AI draft advice without curriculum evidence or official Grade 10 requirements.
- **Verified curriculum guidance:** requires both an explicitly enrolled pilot user and an explicit authorised source grant. It uses one independently reviewed outcome at a time. It rechecks the source and parent records on every generation. No full design documents are copied or retrieved, and no model-created URLs are trusted.

## Deploy / pilot checklist

1. Run the repository quality checks. Deploy the updated frontend and gemini-proxy Edge Function together in a test environment first. No schema migration or new secret key is needed. Do not deploy over a live proxy without a regression smoke test of existing functions.
2. Leave the two optional server-only variables unset until KICD or the relevant rights holder permits the intended AI use and the pilot teacher access. Verify all existing review records against the actual source, especially records created before the review-scope fix in this PR. For the grounded pilot, set these through the project's existing Supabase secrets workflow, never in VITE variables:
   - SOMA_TEACHER_PILOT_USER_IDS: comma-separated Supabase Auth user IDs of participating teachers, admins included only if enrolled.
   - SOMA_TEACHER_AUTHORISED_SOURCES: JSON array of exact authorised source grants, for example [{"subjectId":"ke-cbe-g10-example","documentUrl":"https://example.org/authorised-design.pdf","edition":"Exact authorised edition"}]. This is an example, not a live source or grant. A grant must match the approved subject document URL AND strand edition.
3. Mark the subject grade matched, full design verified and subject approved through the existing review workflow. Independently review the strand and learning outcome (author and reviewer must differ; review timestamp required), approve the parent sub-strand, and record the page, edition and URL. A source grant alone cannot enable generation.
4. Smoke-test a signed-in teacher, guest/learner denial, empty pilot/source configuration, incorrect grade/source/edition, unapproved outcomes, authorised outcome selection, and source revocation before generation. Verify that assessment and learner publishing controls remain unchanged. General guidance is never described as approved curriculum.
5. Capture pilot feedback and review AI-generated suggestions for fidelity before using them in class. The module does not create exam questions, assessments, schemes automatically, publish to learners, store conversations, or issue certificates. Source citations are backend metadata; they do not prove every AI suggestion is correct.

Remove the source grant or pilot ID to revoke the source-grounded workflow. A deployment is required before this module works on the live site.
