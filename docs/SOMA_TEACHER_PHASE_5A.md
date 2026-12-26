# Phase 5A — Demonstration readiness

## Separate rehearsal, not a live pilot

The static demo builds from the production pure readiness, learning, curriculum-catalogue labels and cohort aggregation modules. It never imports the app's Supabase/Gemini clients, auth context, analytics or external fonts. Content Security Policy blocks external connections. No production routing, env vars, migration or source authorisation changes.

The teacher and coordinator are **fictional roles**, not authenticated accounts. Questions and module checks really score through Phase 3 functions. Coach guidance and lesson structure are prepared general-pedagogy examples, explicitly not live AI or official Grade 10 outcomes. The fictional completed checkpoint calls the real learning functions with synthetic answers, which saves time during a meeting. The coordinator view uses the Phase 4 aggregate and suppression function with invented inputs and optional manual snapshot sharing. No results represent actual teachers, school, productivity improvement or KICD affiliation.

The demo catalogue includes only staged subject/pathway labels and grade-match metadata, never draft topic maps or official design content. Source-grounded mode is unavailable. The export headers state fictional data and no evaluation claims.

## Run and deploy

- Requires Node 22.13+; run `node scripts/build-soma-teacher-demo.mjs` in the repo. This generates `dist-soma-teacher-demo/` with standalone HTML, CSS and JS; no dependency install or connected service needed for the build.
- Serve the output via an HTTP static host, e.g. `python3 -m http.server 4174 --directory dist-soma-teacher-demo`, then open localhost:4174. A separate preview host may serve the same output files, with the provided CSP and noindex headers. Never upload the full app or its env/config; only the generated demo output.
- Test `npm ci`, `npx playwright install --with-deps chromium`, `npx playwright test --config playwright.demo.config.ts` in CI or a development machine.
- Rehearsal session memory resets on page refresh or confirmation. Downloads are local. No email invitations, API writes, or real school records. Do not share exports as actual pilot evidence. No real teacher should enter personal or learner details.

## 15-minute meeting run of show

| Time | Demonstrate |
| --- | --- |
| 2 min | Select Biology / STEM, show readiness checklist and full-design verification warning, download a fictional planning draft. |
| 3 min | Choose the limited materials question, show the explicitly prepared pedagogical example, then the general Biology lesson structure. |
| 4 min | Answer a readiness scenario, display modules, and use the labelled synthetic completed checkpoint to show the follow-up. |
| 2 min | Join a fictional invitation by ticking consent; select a challenge and explicitly share the progress snapshot. |
| 3 min | Open coordinator view, explain synthetic aggregate counts, paired scores and suppression, export the sample report. Optionally withdraw and show the count decrease. |
| 1 min | Propose an agreed field evaluation. KICD designs the curriculum; Soma Teacher supports implementation. |

## Before a live trial with actual accounts

The prior Phase 1–4 PR passed its final Quality and database checks and has been merged. This PR is independent of the live product and does not verify whether merged code is deployed or backend migrations are applied.

A separate *actual application staging environment* remains necessary for authenticated end-to-end smoke testing: confirm environment ownership and isolated database, use synthetic Auth accounts, apply approved migrations and stage the verified Edge Functions, check JWT/teacher/admin separation and RLS, exercise source-authorisation denial and consent/withdrawal, and only then seek agreement for a real pilot. Never use production data or create accounts there just for the rehearsal. See `docs/SOMA_TEACHER_PHASE_4.md`. Unset source grants and collection flag until approval. Review teacher privacy, retention, and school support arrangements before real data collection; no real productivity measure yet.

No custom domain/DNS change, KICD communication, accreditation claim or deployment of the main app is part of this demonstration PR.
