# Implementation Plan: Handover accountability

## Summary
The current T004 correction replaces recipient-held codes with immediate holder-confirmed completion and recipient nonreceipt reporting. Reviewed, appealable consequences remain. Each task has its own local branch; no change to main.

## Technical Context
Existing Expo 58/React Native 0.88 app, Supabase PostgreSQL transactional security-definer RPCs/RLS, FastAPI worker unchanged. No new packages. Current migrations 001–010; append 011 (handover) and 012 (moderation). Current local Supabase 56321/56322; retain stored users/reports. UI follows apps/mobile/DESIGN.md and existing components. Versioned Expo 58 docs fetched before editing.

## Constitution Check
I: User instruction and conversation map to FR-001–008. II: Reuse stack/RPCs without services. III: Real local DB, concurrency, browser and type/lint checks required. IV: No resets or secret publication; scoped moderator case data only. V: Update original flow docs and evidence to identify superseded confirmations. All gates pass before/after design; no deviations.

## Original Project Structure and Phases (T001–T003, historical)
T001: schema/RPC/guard triggers in supabase/migrations/202612030011_handover_code.sql; participant UI apps/mobile/src/Handover.tsx and claim route; supabase/tests/test_handover.py; adapt old workflow/browser expectations.
T002: reviewed cases/statements/sanctions/RPCs in migration 012; apps/mobile/src/Accountability.tsx and account/admin/claim integration; supabase/tests/test_accountability.py.
T003: integrated browser tests, documentation, typecheck/lint/backend checks, evidence and local runnable demo. Branches and commits recorded in tasks.md/evidence.md.

## Research and Design
See research.md, data-model.md and contracts/api.md. No unresolved technical questions. Requirement checklist passed prior to implementation; consistency review recorded in analysis.md. No conditional hooks or extensions registered.

## T004 correction plan
On `fix/007-holder-delivery-completion`, add forward migration 013 with `complete_handover`, holder/meeting/claim guards, transactional report updates, one actor/time event and notification/report link. Extend handover metadata with delivered_at; keep legacy verified_at/events as historical facts. Disable old code and unverified-report endpoints; clear unused challenges without changing old completed states. Simplify Handover.tsx and policy/event labels; update current flow docs. Replace obsolete code tests with authorization, immediate completion, duplicate/concurrent retry, state/meeting/sanction guards and historical preservation checks; adapt browser and existing regression tests. Run local DB, backend, browser, TypeScript, lint, Ruff and Web export. No new packages, reset, push or merge.

Constitution recheck: explicit user correction governs behavior (I); existing RPC stack (II); real DB/browser regression evidence (III); forward migration and unchanged privacy boundaries (IV); updated feature/parent docs and separate current evidence (V). No deviations.

## T005 single-record acceptance plan
On `chore/007-system-roundtrip`, add `tests/e2e/system-roundtrip.spec.ts` for SC-005, combining the current happy path and accountability loop on one claim linked to both reports. Create disposable confirmed participants through local Auth setup; all report/claim/chat/meeting/delivery/case/decision/appeal actions use three independent browser sessions. Read-only participant RPC/REST assertions verify statuses, absence of automatic sanctions, preserved delivery events and revocation. After admin explicitly reopens and revokes the sanction, schedule a new accepted meeting and complete the original claim again. Use unique titles/names, await persisted cross-session changes, and never reset or modify retained demo identities. No product or schema change is planned. Run the focused scenario then complete browser regression, TypeScript, mobile lint and focused formatting; record exact results and scope in evidence.md and docs/verification.md before a local task commit. Existing DB/backend checks are historical unless rerun. Constitution I–V remain satisfied without deviations or new services.
