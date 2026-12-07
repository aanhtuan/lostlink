# Data model

## Handover (T004 current flow)
Handover.claim_id primary key -> claims; meeting_id -> meetings; delivered_at nullable timestamp marks holder-confirmed completion. New completion records actor/time in HandoverEvent.event=delivery_confirmed and completes claim/reports atomically. Existing verified_at and code_issued/delivery_reported/verified/invalidated events remain historical, never relabelled as a new holder action. Legacy code_hash/salt/expires_at/attempts/blocked_until are cleared/retired; no code endpoints are callable. reported_at remains historical unverified reporting metadata.
Public clients read safe metadata under participant RLS; no direct writes or secret-column grants. HandoverEvent includes delivery_confirmed alongside historical event values, remains append-only through server operations and scoped case reads. Retry does not add events/notifications or change completion time. Reopened cases clear handover metadata through the existing reviewed operation and require a fresh accepted appointment before holder confirmation.

## Case (existing abuse_reports extended)
Case.subject_id profile participant; resolution text nullable; findings text nullable; reviewed_by profile nullable; resolved_at timestamp; resolved existing boolean. One unresolved complaint per creator/claim; clients mutate through RPC only. Completed claim stays completed during review; otherwise disputed. Reopen explicitly resets returned reports and clears handover data; closing confirms completed or rejects uncompleted claim.
Statement.case_id/user_id composite key, body trimmed 10..2000; updated_at. Both parties can give/update one statement, even if operationally suspended; edits stop once resolved.

## Sanction
Sanction.id uuid; case_id -> abuse_reports; user_id -> profiles; action warning/claim_restriction/suspension; reason 10..2000; findings 10..2000 recorded in case; expires_at null for warning, now+7 days otherwise; revoked_at/revocation_reason nullable; appeal 10..2000 nullable; appeal_status none/pending/upheld/revoked; appeal_response nullable. One sanction per decided case. Admin must not be a participant or target an admin. Accounts remain able to read own review/sanction records and appeal, including legacy suspended profiles. No direct client writes.
