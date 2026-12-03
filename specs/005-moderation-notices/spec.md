# Feature Specification: Moderation and notifications
**Created**: 2026-11-30 | **Status**: Implemented locally; external acceptance remains tracked in parent feature.
**Input**: Bounded group extracted from the user-approved LostLink MVP brief. This is a maintained group view of the accepted integration specification, not a claim of a separate earlier implementation run.

## User Scenarios & Testing
### User Story 1 (Priority P1)
Recipients receive private in-app updates; administrators supervise abuse and disputes on Web.
**Independent Test**: test_suspend_and_hidden_report; test_private_evidence_and_chat includes admin evidence/notification denial; test_accountability.py covers reviewed sanctions, statement privacy and appeals; browser outsider administration denial.
**Acceptance Scenarios**: Each functional requirement below must hold for a participant and fail for an unauthorized outsider where applicable.

## Requirements
- **FR-001**: Only notification recipient reads/marks their notifications.
- **FR-002**: No user can self-grant admin or bypass RLS; admin does not gain ownership evidence access.
- **FR-003**: Audit hide/unhide, reviewed sanctions/appeals and dispute resolution per [007](../007-handover-accountability/spec.md); admin never confirms a return on behalf of a party.

## Key Entities
Canonical field constraints and transitions: [shared data model](../001-lostlink-mvp/data-model.md). Shared RLS/transactional implementation avoids duplicating tables across features.

## Success Criteria
- All group requirements have executable local checks mapped in evidence.md.
- Parent SC-003/004 physical-device, Cloud and real-dataset acceptance remains incomplete until verified.

## Assumptions / Clarifications
Vietnamese UI, HCMC approximate area; inherited approved exclusions and budget. No additional blocking scope question. Global authority: [constitution](../../.specify/memory/constitution.md).
