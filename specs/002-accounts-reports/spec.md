# Feature Specification: Accounts and reports
**Created**: 2026-11-30 | **Status**: Implemented locally; external acceptance remains tracked in parent feature.
**Input**: Bounded group extracted from the user-approved LostLink MVP brief. This is a maintained group view of the accepted integration specification, not a claim of a separate earlier implementation run.

## User Scenarios & Testing
### User Story 1 (Priority P1)
Verified users publish and discover lost/found reports while details and photos require login.
**Independent Test**: supabase/tests/test_auth_email.py; test_anonymous_and_direct_writes_denied; test_media_limits_and_private_evidence; browser photo-retry/edit/archive and session tests.
**Acceptance Scenarios**: Each functional requirement below must hold for a participant and fail for an unauthorized outsider where applicable.

## Requirements
- **FR-001**: Register/verify/login/recover and restore sessions.
- **FR-002**: Create/edit/archive LOST or FOUND reports with category, approximate area, local date/time and up to three sanitized photos.
- **FR-003**: Search keywords and filters during AI outage; owners can edit only their own reports.
- **FR-004**: Account roles are only “Người dùng” and “Quản trị viên”, with administration determined by server-side membership. Losing/finding describes an individual report, never an account role; the same user can publish both types. Account details show the current profile name and expose the Web administration link only to administrators. Synthetic demo names must not include lost/found role labels.

## Key Entities
Canonical field constraints and transitions: [shared data model](../001-lostlink-mvp/data-model.md). Shared RLS/transactional implementation avoids duplicating tables across features.

## Success Criteria
- All group requirements have executable local checks mapped in evidence.md.
- Parent SC-003/004 physical-device, Cloud and real-dataset acceptance remains incomplete until verified.

## Assumptions / Clarifications
Vietnamese UI, HCMC approximate area; inherited approved exclusions and budget. No additional blocking scope question. Global authority: [constitution](../../.specify/memory/constitution.md).
