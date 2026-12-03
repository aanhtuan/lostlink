# Feature Specification: Verified handover and reviewed account sanctions

**Feature Branch**: `feature/007-handover-code` (stacked task branches in tasks.md)
**Created**: 2026-12-03
**Status**: Implemented and verified locally (see evidence.md)
**Input**: Implement the handover operation and account sanctions discussed in this chat for LostLink across Da Nang; one named branch per task, switch before editing.

## User Scenarios & Testing

### User Story 1 - Confirm a real handover (Priority: P1)
The recipient reveals a one-use code only after holding and checking the item. The holder enters it and the return completes immediately. A holder without the code can report delivery, but the claim is visibly unverified.
**Why this priority**: Avoid a unilateral false delivery while removing the old two-button completion dependency.
**Independent Test**: Two approved participants accept an appointment; only the recipient obtains the code; correct holder entry completes both linked reports exactly once.
**Acceptance Scenarios**:
1. Given an accepted appointment, when the recipient generates a code, only that recipient sees its value; the holder sees an input and sharing instructions.
2. Given a current code, when the holder verifies it, both receive completion notifications; wrong, expired, canceled-meeting and outsider attempts cannot complete.
3. Given no code, when the holder reports delivery, the recipient is notified and can report nonreceipt; absence of a reply never completes or punishes automatically.
4. Given completion, when either party reports a problem, review remains available without making a returned item available for another claim.

### User Story 2 - Review before sanction and allow appeal (Priority: P1)
Both participants can provide statements in a dispute. An administrator reviews the parties, appointment/delivery events and statements, records findings and selects a proportionate account action. Affected users can see the reason and appeal even during suspension.
**Why this priority**: Consequences must apply to established misconduct rather than an allegation or silence.
**Independent Test**: A report alone has no account effect; an administrator with recorded findings can warn, restrict new claims or suspend for seven days; user can appeal and admin can revoke with an audit trail.
**Acceptance Scenarios**:
1. Given a pending case, both parties can submit statements; only those parties and active admins can read the case record. Ownership evidence and private chat are not opened to admins.
2. Given an allegation, a sanction requires an active admin, a case, a participant target, written findings/reason and explicit attestation that both parties were offered a chance to respond; an admin involved in the case cannot judge it.
3. Given a claim restriction, new claims fail on the server while existing coordination and appeal remain possible. A suspension denies operational access but preserves own case/appeal access. Sanctions expire automatically after seven days or can be revoked with a reason.
4. Given a completed case, an appeal is visible to admins, who can retain or revoke the action with a reason. No report count automatically escalates sanctions.

### Edge Cases
Lost response/retry; page reload; concurrent verification/dispute; brute force (five failures then ten-minute cooldown, including across code regeneration); code expiry; appointment replacement/cancellation; withdrawn/hidden/suspended state; existing completed claims; competing claim attempts after review; nonparticipants/admins seeking code; target is administrator; repeat decisions and repeat appeals.

## Requirements
### Functional Requirements
- **FR-001**: Codes belong to an accepted appointment, last ten minutes and are visible only on recipient generation. New codes invalidate old ones. Five failed entries impose a ten-minute cooldown that cannot be bypassed by generating another code. Codes are not stored in plaintext or diagnostics.
- **FR-002**: Only the approved holder can redeem a current code; completion is transactional and retry safe, updates both linked reports and rejects other pending claims. The legacy confirmation endpoint cannot bypass the code.
- **FR-003**: A holder-only delivery report is idempotent, not completion, and notifies the recipient. Reporting is available before and after verified completion; an unresolved case pauses completion. Completed reports remain reserved until explicit administrative reopening.
- **FR-004**: Review records identify both participants, allegations, responses, decisions and handover/appointment facts. Only involved parties and uninvolved active admins can access case data; private ownership evidence/chat stay private.
- **FR-005**: Only admins can impose `warning`, `claim_restriction` or `suspension` with written findings, reason, case, participant target and confirmation of opportunity to respond. Restriction and suspension last seven days; warning records history. Reports and silence alone have no automatic penalty.
- **FR-006**: Affected users can inspect their sanctions, appeal once per active sanction with text, and see an admin's reasoned retain/revoke decision. Admins can revoke mistaken actions. All decisions/reversals are audited and notified.
- **FR-007**: Policy text explains code sharing, unverified delivery, user reports, account consequences and appeals. No money, legal penalties, compulsory physical enforcement or unconfirmed city partnerships are implied.
- **FR-008**: Preserve prior data with forward migrations; existing completed returns remain complete. Sequential tasks each use their own named branch and local commit; main stays unchanged and publication needs a new instruction.

### Key Entities
Handover challenge, handover event, dispute case, participant statement, account sanction and appeal.

## Success Criteria
- **SC-001**: All authorization, expiry, cooldown, cancellation, concurrency and replay checks pass with no unauthorized completion or code exposure.
- **SC-002**: Two participants complete one accepted return with a single code redemption; a unilateral delivery report never marks it returned.
- **SC-003**: A reported user remains unrestricted until a reasoned admin decision; enforced restrictions, suspension, expiry and appeal paths pass integration checks.
- **SC-004**: Browser verification covers holder/recipient/admin, failed entry retry and completed-return reporting; no horizontal overflow at 375px or landscape.

## Assumptions and scope
An approved FOUND report's owner is the holder; claimant is the recipient. Email verification is the existing identity baseline, not government identity verification. Code is entered manually (QR scanning deferred). Ten-minute codes/cooldown and fixed seven-day sanctions are documented reversible product defaults. No automatic no-show detection, fines, city authority integration, monetary deposits or production deployment. Admin findings are a human judgment; the system records them but cannot establish real-world truth.
