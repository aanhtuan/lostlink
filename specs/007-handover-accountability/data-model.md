# Data model

## Handover
Handover.claim_id primary key -> claims; meeting_id -> meetings; code_hash bytea nullable, salt uuid, expires_at timestamp, attempts integer 0..5, blocked_until timestamp, reported_at/verified_at timestamp nullable. Public clients can select only safe metadata columns under participant RLS; hash/salt have no grants. Codes only returned to recipient; challenge expires in 10 minutes; five failures block for 10 minutes. Meeting changes invalidate unverified challenge/report metadata.
HandoverEvent.event in code_issued/delivery_reported/verified/invalidated; actor_id nullable for system invalidation; claim_id/meeting_id; created_at. Append-only through server operations, participant read. Case RPC shares safe events with assigned review context.

## Case (existing abuse_reports extended)
Case.subject_id profile participant; resolution text nullable; findings text nullable; reviewed_by profile nullable; resolved_at timestamp; resolved existing boolean. One unresolved complaint per creator/claim; clients mutate through RPC only. Completed claim stays completed during review; otherwise disputed. Reopen explicitly resets returned reports and clears handover data; closing confirms completed or rejects uncompleted claim.
Statement.case_id/user_id composite key, body trimmed 10..2000; updated_at. Both parties can give/update one statement, even if operationally suspended; edits stop once resolved.

## Sanction
Sanction.id uuid; case_id -> abuse_reports; user_id -> profiles; action warning/claim_restriction/suspension; reason 10..2000; findings 10..2000 recorded in case; expires_at null for warning, now+7 days otherwise; revoked_at/revocation_reason nullable; appeal 10..2000 nullable; appeal_status none/pending/upheld/revoked; appeal_response nullable. One sanction per decided case. Admin must not be a participant or target an admin. Accounts remain able to read own review/sanction records and appeal, including legacy suspended profiles. No direct client writes.
