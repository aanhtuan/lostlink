# Tasks: LostLink MVP
Dependencies: Phase 1 → 2 → US1 → US2; US3/US4 follow database foundation. Tests explicitly requested by approved brief.

## Phase 1: Setup
- [x] T001 Create Expo Router app and environment templates in apps/mobile/ and root package.json.
- [x] T002 Create Python 3.12 service, lock and Docker configuration in services/ai/.
## Phase 2: Foundation
- [x] T003 Implement schema/RLS/private storage in supabase/migrations/ per data-model.md Profile.display_name, Profile.suspended, Report.kind, Report.title, Report.description, Report.category, Report.area, Report.occurred_at, Report.status, Report.hidden, Report.revision, Report.photos, Report.ai_status.
- [x] T004 Add database integration/security/concurrency tests in supabase/tests/.
## Phase 3: US1 Accounts and reports
- [x] T005 [US1] Implement auth/session/recovery in apps/mobile/src/session.tsx and apps/mobile/app/auth.tsx (FR-001).
- [x] T006 [US1] Implement report editor, discovery and detail in apps/mobile/app/ per data-model.md Report.kind, Report.title, Report.description, Report.category, Report.area, Report.occurred_at, Report.photos.
- [x] T007 [US1] Implement validated private media API in services/ai/lostlink_ai/media.py per data-model.md Report.photos and Claim.evidence_photo.
## Phase 4: US2 Private claims and return
- [x] T008 [US2] Implement atomic workflow RPCs in supabase/migrations/ per data-model.md Claim.report_id, Claim.lost_report_id, Claim.evidence, Claim.status, Claim.request_id, Message.body, Message.request_id, Meeting.place, Meeting.scheduled_at, Meeting.status, Meeting.request_id, Confirmation.claim_id.
- [x] T009 [US2] Implement claim/evidence/chat/meeting/dispute/return UI in apps/mobile/app/claim/[id].tsx (FR-004/005).
## Phase 5: US3 AI
- [x] T010 [US3] Implement SigLIP2 adapter and authenticated search in services/ai/lostlink_ai/ per data-model.md Embedding.vector, Embedding.revision, Embedding.model_revision and Match.
- [x] T011 [US3] Implement revisioned durable worker and retries in services/ai/lostlink_ai/worker.py per data-model.md Job.status and Job.attempts.
- [x] T012 [US3] Implement evaluation/CPU benchmark and tests in services/ai/lostlink_ai/evaluate.py and tests/ (FR-009).
## Phase 6: US4 Moderation
- [x] T013 [US4] Implement admin/abuse/notifications UI and RPCs in apps/mobile/app/admin.tsx and notifications.tsx per data-model.md Abuse.reason and Notification.recipient.
## Phase 7: Verification and delivery
- [x] T014 Add CI and setup/deploy/acceptance docs in .github/workflows/ and docs/.
- [x] T015 Run database/API tests, typecheck, Web export and browser journey; record in docs/verification.md.
- [ ] T016 Validate APK, iPhone Expo Go, hosted HTTPS and VPS in docs/verification.md (SC-003; external environment required).
- [ ] T017 Run locked >=100-object/200-distractor evaluation and verify RAM/latency/budget in docs/ai-evaluation.md (SC-004; real dataset required).

## Phase 8: Convergence
Assessment 2026-11-30: 10 FR, 4 SC and 13 acceptance scenarios checked; 6 architecture phases and 5 constitution principles checked. No remaining core local-code contradiction identified. Four partial external acceptance findings: 3 HIGH, 1 MEDIUM. These tasks refine outstanding T016/T017 and are not local completion claims.

- [ ] T018 Validate Android APK on a physical device and iPhone Expo Go including camera/library, auth callbacks, session and network failures; record evidence in docs/verification.md per SC-003/FR-010 (partial, HIGH; device access required).
- [ ] T019 Provision the authorized LostLink Supabase Cloud/VPS/HTTPS environment using docs/deployment.md, run the full two-user journey independently of a developer machine, and record evidence in docs/verification.md per SC-003/FR-010 (partial, HIGH; project-specific infrastructure required).
- [ ] T020 Collect and lock the real >=100-object/200-distractor dataset, measure keyword/image/combined Recall@5/MRR@5 and production metadata reranking, and report measured target shortfall or attainment in docs/ai-evaluation.md per FR-009/SC-004 (partial, HIGH; dataset required).
- [ ] T021 Measure complete API/worker RAM, latency, queue behavior and monthly provider prices on the selected VPS, confirming or revising the 4GB hypothesis within <=500,000 VND/month in docs/deployment.md per SC-004 (partial, MEDIUM; VPS and quote required).
