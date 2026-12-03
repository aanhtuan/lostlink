# Implementation Plan: Handover accountability

## Summary
Replace future independent confirmations with a recipient-held code, preserve unilateral delivery as an unverified fact, and add reviewed, appealable account consequences. Three stacked local task branches; no change to main.

## Technical Context
Existing Expo 58/React Native 0.88 app, Supabase PostgreSQL transactional security-definer RPCs/RLS, FastAPI worker unchanged. No new packages. Current migrations 001–010; append 011 (handover) and 012 (moderation). Current local Supabase 56321/56322; retain stored users/reports. UI follows apps/mobile/DESIGN.md and existing components. Versioned Expo 58 docs fetched before editing.

## Constitution Check
I: User instruction and conversation map to FR-001–008. II: Reuse stack/RPCs without services. III: Real local DB, concurrency, browser and type/lint checks required. IV: No resets or secret publication; scoped moderator case data only. V: Update original flow docs and evidence to identify superseded confirmations. All gates pass before/after design; no deviations.

## Project Structure and Phases
T001: schema/RPC/guard triggers in supabase/migrations/202612030011_handover_code.sql; participant UI apps/mobile/src/Handover.tsx and claim route; supabase/tests/test_handover.py; adapt old workflow/browser expectations.
T002: reviewed cases/statements/sanctions/RPCs in migration 012; apps/mobile/src/Accountability.tsx and account/admin/claim integration; supabase/tests/test_accountability.py.
T003: integrated browser tests, documentation, typecheck/lint/backend checks, evidence and local runnable demo. Branches and commits recorded in tasks.md/evidence.md.

## Research and Design
See research.md, data-model.md and contracts/api.md. No unresolved technical questions. Requirement checklist passed prior to implementation; consistency review recorded in analysis.md. No conditional hooks or extensions registered.
