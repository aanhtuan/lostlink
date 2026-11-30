# Tasks: Private claim and return
Group view of completed parent tasks. Checkboxes record local implementation, not external product acceptance.
## Phase 1: Shared foundation
- [x] T001 Review shared field constraints and apply schema/RLS in supabase/migrations/ per ../001-lostlink-mvp/data-model.md.
## Phase 2: User story
- [x] T002 [US1] Implement group requirement behavior in apps/mobile/app/claim/[id].tsx; canonical constrained fields remain cited by parent tasks T003/T007/T008/T010/T011.
- [x] T003 [US1] Implement group requirement behavior in apps/mobile/app/claims.tsx; canonical constrained fields remain cited by parent tasks T003/T007/T008/T010/T011.
- [x] T004 [US1] Implement group requirement behavior in supabase/migrations/202611300001_core.sql; canonical constrained fields remain cited by parent tasks T003/T007/T008/T010/T011.
- [x] T005 [US1] Implement group requirement behavior in supabase/migrations/202611300003_integrity.sql; canonical constrained fields remain cited by parent tasks T003/T007/T008/T010/T011.
- [x] T006 [US1] Implement group requirement behavior in supabase/migrations/202611300006_meeting_retry.sql; canonical constrained fields remain cited by parent tasks T003/T007/T008/T010/T011.

## Phase 3: Verification
- [x] T101 Add participant-name RPC with party-only authorization and regression coverage.
- [x] T102 Show account names in messages and move meeting proposal/card/actions into the conversation.
- [x] T103 Verify chat and meeting lifecycle, full private-return journey, responsive layout, lint/typecheck, and record evidence.
- [x] T099 [US1] Record mapped executable local checks in evidence.md.
- [ ] T100 Record applicable physical-device/Cloud/real-dataset acceptance in ../001-lostlink-mvp/tasks.md T016/T017; do not infer it from local builds.
