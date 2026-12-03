# Tasks: Handover accountability

One task per branch, sequential stacked commits. Branch naming follows the user's `<type>/<short-kebab-description>` rule; create/switch BEFORE edits. No edits on main, no push/merge without a separate request.

## Phase 1: Verified handover (US1)
- [x] T001 [US1] On `feature/007-handover-code`, specify this feature and implement migration `supabase/migrations/202612030011_handover_code.sql`, `apps/mobile/src/Handover.tsx` and `apps/mobile/app/claim/[id].tsx`; write `supabase/tests/test_handover.py` and adapt existing confirmation tests in `supabase/tests/test_workflow.py` and `tests/e2e/journey.spec.ts`. Enforce [data-model.md](data-model.md) Handover.claim_id/meeting_id/code_hash/salt/expires_at/attempts/blocked_until/reported_at/verified_at and HandoverEvent.event. Verify privacy, expiry, cooldown, cancellation, races and retry.

## Phase 2: Reviewed consequences (US2)
- [x] T002 [US2] On `feature/007-reviewed-sanctions` based on T001, implement `supabase/migrations/202612030012_reviewed_sanctions.sql`, `apps/mobile/src/Accountability.tsx`, account/admin/claim integration and `supabase/tests/test_accountability.py`. Enforce [data-model.md](data-model.md) Case.subject_id/resolution/findings/reviewed_by/resolved_at/resolved, Statement.case_id/user_id/body, and Sanction.id/case_id/user_id/action/reason/expires_at/revoked_at/revocation_reason/appeal/appeal_status/appeal_response. Verify allegation alone has no effect, role guards, sanctions, expiry, statements, appeal/revocation and no private chat/evidence disclosure.

## Phase 3: Integrated acceptance
- [x] T003 On `chore/007-handover-verification` based on T002, add `tests/e2e/accountability.spec.ts`, update `README.md`, `docs/verification.md`, `specs/003-private-return/spec.md` and parent contracts/data-model; run local DB/backend/browser/type/lint checks; capture responsive evidence in ignored `artifacts/` and record results/limits in `evidence.md`.

## Dependencies and execution
T001 -> T002 -> T003. No parallel agent execution; each task includes its own tests before local commit. Branches are stacked so final checkout contains all tasks while previous branch tips remain reviewable. No PR or Cloud deployment in scope.

## Phase 4: Holder-confirmed delivery (user correction)
- [x] T004 [US1] On `fix/007-holder-delivery-completion` based on T003, replace the code flow with immediate holder confirmation in `supabase/migrations/202612030013_holder_delivery.sql` and `apps/mobile/src/Handover.tsx`; add Handover.delivered_at and delivery_confirmed actor/time event per data-model.md. Disable superseded endpoints, preserve historical completion, keep recipient notification/report and reviewed sanctions. Update claim/policy/event labels, current contracts/docs, `supabase/tests/test_handover.py`, affected workflow/accountability tests and browser journeys. Verify authorization, meeting/state guards, atomic completion, retries/concurrency, historical data, notification/nonreceipt report and full sanction regression; record evidence, then commit locally. This task supersedes the active code/unverified-report behavior of T001/T003 without rewriting their historical results.
