# Feature Specification: Holder-confirmed handover and reviewed account sanctions

**Feature Branch**: `chore/007-system-roundtrip` (T005; earlier stacked task branches in tasks.md)
**Created**: 2026-12-03
**Status**: T001–T005 complete; current local acceptance recorded in evidence.md
**Input**: Implement the handover operation and account sanctions discussed in this chat for LostLink across Da Nang; one named branch per task, switch before editing.

## User Scenarios & Testing

### User Story 1 - Holder confirms delivery (Priority: P1)
After an accepted appointment, the holder confirms that the item was handed over. The system immediately completes the return and notifies the recipient; no code or recipient confirmation is required. The recipient can report nonreceipt from that notification's claim link.
**Why this priority**: The user explicitly removed the six-digit-code flow and requested the previously discussed delivery-service pattern: holder confirmation, immediate completion, recipient complaint if incorrect.
**Independent Test**: With an approved claim and accepted appointment, holder confirms once; both linked reports become returned and the recipient gets a notification with a report path, without taking any action.
**Acceptance Scenarios**:
1. Given an accepted appointment, only the holder sees the completion action; the recipient sees that the holder will confirm delivery, with no code generation or input.
2. Given an approved claim, holder confirmation completes it atomically, notifies both parties and records who confirmed and when. Repeat/concurrent calls do not duplicate effects.
3. Given an outsider, recipient, inactive holder, canceled/unaccepted appointment, hidden/withdrawn report or unresolved pre-completion case, completion is denied. Old code and unverified-report endpoints cannot complete anything.
4. Given completion, either party can report a problem. A recipient's nonreceipt report reaches review without reopening returned inventory, undoing the holder's event or automatically punishing anyone.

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
Lost response/retry; page reload; concurrent completion/dispute; canceled or replaced appointment; hidden/withdrawn/suspended state; existing completed claims including old code returns; old clients calling code/report endpoints; competing claim attempts after review; nonparticipants/admins trying to confirm; target is administrator; repeat decisions and appeals.

## Requirements
### Functional Requirements
- **FR-001**: Remove code generation/input, expiry and cooldown from the active user flow. Only the approved holder may confirm delivery after an accepted appointment. Existing completed returns and historical events remain intact.
- **FR-002**: Holder confirmation immediately and transactionally completes the claim and both linked reports, rejects other pending claims, records actor/time and notifies both parties. It needs no recipient action, code or waiting period. Retry/concurrent calls have one effect. Legacy code, confirmation and unverified-delivery endpoints cannot bypass the new action.
- **FR-003**: The recipient notification explicitly states holder confirmation and directs them to report nonreceipt from the claim. Reporting is available before and after completion; an unresolved pre-completion case pauses completion. Completed reports remain returned until explicit administrative reopening. A complaint or silence alone never punishes an account.
- **FR-004**: Review records identify both participants, allegations, responses, decisions and handover/appointment facts. Only involved parties and uninvolved active admins can access case data; private ownership evidence/chat stay private.
- **FR-005**: Only admins can impose `warning`, `claim_restriction` or `suspension` with written findings, reason, case, participant target and confirmation of opportunity to respond. Restriction and suspension last seven days; warning records history. Reports and silence alone have no automatic penalty.
- **FR-006**: Affected users can inspect their sanctions, appeal once per active sanction with text, and see an admin's reasoned retain/revoke decision. Admins can revoke mistaken actions. All decisions/reversals are audited and notified.
- **FR-007**: Policy explains immediate holder-confirmed completion, reporting nonreceipt, reviewed account consequences and appeals. Do not describe holder confirmation as independent proof of receipt. No money, legal penalties, compulsory physical enforcement or unconfirmed city partnerships are implied.
- **FR-008**: Preserve prior data with forward migrations; existing completed returns remain complete. Each task uses its own named branch and local commit; main stays unchanged and publication needs a new instruction.

### Key Entities
Handover record, handover event, dispute case, participant statement, account sanction and appeal.

## Success Criteria
- **SC-001**: Authorization, meeting/state guards, concurrency, retry and legacy endpoint rejection checks pass with no unauthorized completion.
- **SC-002**: One holder action completes both linked reports and notifies the recipient without recipient confirmation or a code.
- **SC-003**: A reported user remains unrestricted until a reasoned admin decision; enforced restrictions, suspension, expiry and appeal paths continue to pass integration checks.
- **SC-004**: Browser verification covers holder/recipient/admin, immediate completion, recipient notification/report and reviewed sanctions; no horizontal overflow at 375px or landscape.
- **SC-005**: A single browser scenario uses the same claim and linked LOST/FOUND reports from publication, private evidence, approval, named two-way chat and accepted appointment through holder completion, notification/nonreceipt reporting, both statements, admin reopening with reviewed suspension, appeal/revocation, a fresh accepted appointment and a second completion. Inventory and preserved history agree at each transition; all business actions use the UI with isolated synthetic participants.

## Assumptions and scope
An approved FOUND report's owner is the holder; claimant is the recipient. Accepted appointments remain required, as in the existing coordination flow. Email verification is the existing identity baseline, not government identity verification. This implements the user-described delivery-service pattern, not a claim about every current GrabFood policy. Seven-day sanctions remain documented product defaults. No codes, automatic no-show detection, fines, city authority integration, monetary deposits or production deployment. Admin findings are a human judgment; the system records them but cannot establish real-world truth.

## User correction — T004 (2026-12-03)
The user explicitly removed the six-digit code and asked for holder confirmation followed by immediate completion and recipient reporting if not received. This supersedes T001/T003's code behavior and their historical evidence. T002's reviewed sanctions and appeal rules remain in force.
