# Feature Specification: LostLink MVP

**Feature Branch**: `codex/lostlink-mvp`
**Created**: 2026-11-30
**Status**: Accepted for implementation
**Input**: User-approved 12-week LostLink plan, Android/iOS/Web, pretrained retrieval, 500,000 VND/month ceiling.

## User Scenarios & Testing

### User Story 1 - Account and reports (Priority: P1)
A verified user publishes, searches, edits and archives lost/found reports.
**Why this priority**: Establishes useful discovery even during an AI outage.
**Independent Test**: Two accounts publish opposite reports; anonymous and suspended accounts cannot read details/photos.
**Acceptance Scenarios**:
1. Given a new email, registration requires verification; login, password reset and session restoration work.
2. Given a verified user, publishing accepts category, description, event time, approximate HCMC area and up to three normalized photos.
3. Given saved reports, keyword/category/kind/area filters work without AI; owners can edit/archive only their reports.

### User Story 2 - Private ownership and return (Priority: P1)
A claimant privately proves ownership, is approved, chats and schedules; the holder confirms delivery to complete the return.
**Why this priority**: Protects ownership and completes the core product journey.
**Independent Test**: Two participants complete a return; a third account is denied evidence/chat. Race two approvals and verify one winner.
**Acceptance Scenarios**:
1. Pending evidence is visible only to claimant and found-report owner, never search or AI.
2. Concurrent approvals produce at most one approved claim per found report.
3. Only approved parties chat and coordinate an accepted meeting, cancel/reschedule it or dispute the claim.
4. Holder confirmation atomically completes both linked reports without recipient confirmation. Recipient can report nonreceipt afterward; pre-completion disputes block completion until reviewed resolution.

### User Story 3 - AI discovery (Priority: P2)
Users receive up to five opposite-kind candidates and perform authenticated semantic search.
**Why this priority**: Improves discovery without delaying publication.
**Independent Test**: Queue revisioned work, process embeddings, edit while processing, verify stale results cannot commit; stop AI and use keyword search.
**Acceptance Scenarios**:
1. Saved reports enqueue durable background work, embeddings record model/version.
2. Retrieval combines category, area and time with pretrained image/text similarity; no ownership confidence is claimed.
3. Archive, edits, hide and return invalidate matches; failures retry with bounded backoff.
4. Evaluate keyword/image/combined retrieval on object-separated splits; target Recall@5 >= 80%, never pre-claim achievement.

### User Story 4 - Moderation and notifications (Priority: P2)
Users receive in-app updates and report abuse; administrators resolve disputes, hide reports and suspend accounts on Web.
**Why this priority**: Supports supervised MVP operations.
**Independent Test**: Outsider cannot administer; admin can resolve and audit moderation actions; notifications visible only to recipient.
**Acceptance Scenarios**:
1. Claim/chat/meeting/return events create recipient-only notifications; read state is user controlled.
2. Admin resolution is audited, users cannot grant themselves admin, suspended users lose operational interactions but retain own case/appeal access.

### Edge Cases
- Duplicate submissions use stable client request IDs and server uniqueness; retries do not duplicate messages/claims.
- Missing photos on lost reports, image failure, failed upload cleanup, offline errors, expired sessions.
- AI downtime, stale leases, revision changes during inference, cross-owner access, concurrent decisions.
- Meeting cancellation/rescheduling requires a newly accepted appointment; dispute serializes with holder completion.

## Requirements

### Functional Requirements
- **FR-001**: Verified email authentication, recovery, session restoration and logout across three platforms.
- **FR-002**: Authenticated report CRUD/archive, three sanitized photos maximum, keyword and kind/category/area filters.
- **FR-003**: All detail/media/interactions require authentication and active account; private evidence excluded from discovery and AI.
- **FR-004**: Atomic claim approval permits one approved claim per found report; chat only approved participants.
- **FR-005**: Meeting proposal/acceptance/cancellation and immediate holder-confirmed handover without code or recipient action; notify recipient with nonreceipt report path. Disputes freeze new completion with reviewed admin escalation, including reports after completion. See [007](../007-handover-accountability/spec.md).
- **FR-006**: Durable revisioned AI queue, versioned vectors, opposite-kind top-five suggestions, authenticated semantic search, fallback keyword discovery.
- **FR-007**: In-app notifications, Web admin abuse queue, hide/unhide, reviewed warnings/seven-day restrictions or suspension, audited decisions and appeals accessible during suspension.
- **FR-008**: Server-only secrets, RLS, EXIF removal, input/file validation and idempotent retries; test concurrent and outsider access.
- **FR-009**: Evaluation CLI for >=100 objects plus >=200 distractors, object-isolated calibration/test, Recall@5, MRR@5, latency and RAM.
- **FR-010**: Runnable source, CI, migration/setup/run/deploy instructions, APK profile/Web export/Expo Go, recorded acceptance evidence.

### Key Entities
Profiles; reports/photos; private claims/evidence; messages; meetings; return confirmations; notifications; abuse/moderation audit; revisioned embeddings/jobs/matches.

## Success Criteria

### Measurable Outcomes
- **SC-001**: Two verified users finish the complete demo journey; outsiders fail all private access attempts.
- **SC-002**: Concurrent approvals never produce two approved claims. Only the item holder can complete an approved return after both sides agree to the current appointment and while no dispute is open. Completion notifies the recipient, who can report nonreceipt.
- **SC-003**: APK, iPhone Expo Go and HTTPS Web pass recorded device checks; server demo independent of a developer machine.
- **SC-004**: Locked object-separated dataset meets Recall@5 >=80% target or reports measured shortfall honestly; CPU latency/RAM and <=500,000 VND/month infrastructure documented.

## Assumptions
- Vietnamese interface, HCMC demo defaults, internet required; no offline synchronization.
- Meetings use approximate public places and time, no live map. Both accept meeting before confirming return.
- Disputes may be resolved by admin reopening or rejecting a claim; no admin can fabricate either party's return confirmation.
- Found reports may omit photos, as may lost reports; ownership evidence text required, private image optional.
- No payments/rewards/delivery/chatbot/push/store publishing. No generative LLM; SigLIP2 pretrained only.
- External delivery needs project-specific Supabase credentials, VPS/HTTPS setup, physical devices and real object dataset. These remain explicit acceptance gates.

## Clarifications
2026-11-30: Detailed approved brief resolves material scope. Defaults above are implementation choices within authorization; no blocking question remains.
