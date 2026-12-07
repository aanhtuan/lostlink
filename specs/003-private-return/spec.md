# Feature Specification: Private claim and return
**Created**: 2026-11-30 | **Status**: Implemented locally; external acceptance remains tracked in parent feature.
**Input**: Bounded group extracted from the user-approved LostLink MVP brief. This is a maintained group view of the accepted integration specification, not a claim of a separate earlier implementation run.

## User Scenarios & Testing
### User Story 1 (Priority P1)
Two parties privately verify ownership and coordinate a return that completes immediately when the holder confirms delivery. No recipient code or confirmation is needed. Historical independent/code confirmations remain preserved.
**Independent Test**: test_private_evidence_and_chat; test_concurrent_approvals; test_legacy_confirmations_cannot_bypass_handover; test_cancel_and_dispute_block_delivery; test_meeting_retry_does_not_invalidate_handover; test_handover.py; test_accountability.py; full two-user browser journey.
**Acceptance Scenarios**: Each functional requirement below must hold for a participant and fail for an unauthorized outsider where applicable.

## Requirements
- **FR-001**: Evidence remains visible only to claimant and found-report owner; no AI access.
- **FR-002**: At most one approved/disputed claim per found report, serialized under concurrent requests.
- **FR-003**: Approved-party chat, accepted/cancelled meetings, immediate holder-confirmed delivery, recipient nonreceipt reports and dispute freeze with reviewed, audited admin resolution. See [007](../007-handover-accountability/spec.md).
- **FR-004**: Chat messages show the sender's current account display name, with “(bạn)” for the current user. Participant names are available only to the two parties of that claim; unrelated users and non-participant administrators do not gain this access.
- **FR-005**: Approved users propose a return meeting directly inside the conversation. A meeting card shows who proposed it, place, local date/time and status. The other participant can accept or propose a replacement; either participant can cancel. The form opens on request, preserves failed submissions and closes after success. Replacement/cancellation requires acceptance of the current appointment before holder completion.

## Key Entities
Canonical field constraints and transitions: [shared data model](../001-lostlink-mvp/data-model.md). Shared RLS/transactional implementation avoids duplicating tables across features.

## Success Criteria
- All group requirements have executable local checks mapped in evidence.md.
- Parent SC-003/004 physical-device, Cloud and real-dataset acceptance remains incomplete until verified.

## Assumptions / Clarifications
Vietnamese UI, user-provided approximate area across Da Nang; inherited approved exclusions and budget. No additional blocking scope question. Global authority: [constitution](../../.specify/memory/constitution.md).
