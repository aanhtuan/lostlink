# Canonical data model
Identifiers are UUIDs; timestamps UTC; client renders local time. Sensitive mutations RPC-only.

## Profile
- Profile.id: auth user ID.
- Profile.display_name: 1..80 characters.
- Profile.suspended: legacy server-admin suspension boolean; reviewed timed sanctions now use AccountSanction.
Admin membership separate table, no client insert/update rights.
All other accounts are users; LOST/FOUND belongs to reports and does not create separate account roles.

## Report
- Report.kind: LOST | FOUND.
- Report.title: 3..120 chars.
- Report.description: 10..3000 chars, public-to-authenticated; never private ownership secrets.
- Report.category: electronics | documents | keys | bags | pets | other.
- Report.area: 2..120 chars; default TP.HCM.
- Report.occurred_at: required, not more than one day in future.
- Report.status: open | archived | returned. Only owner archives, return RPC completes.
- Report.hidden: admin-controlled. Report.revision: increasing server-controlled integer.
- Report.photos: max three normalized JPEG media rows; no publicly readable bucket.
- Report.ai_status: pending | ready | failed | disabled.

## Claim
- Claim.report_id: found report; optional Claim.lost_report_id: claimant-owned open lost report.
- Claim.evidence: 10..3000 chars; private, excluded from AI and reports.
- Claim.status: pending | approved | rejected | withdrawn | disputed | completed.
- Claim.request_id: UUID idempotency key unique per claimant.
- Claim.evidence_photo: optional private sanitized JPEG.
- One approved/disputed claim per found report; disputed reserves report until resolution.

## Message
- Message.body: 1..2000 chars, plain text.
- Message.request_id: UUID unique per sender; approved participants only.

## Meeting
- Meeting.place: 3..200 chars (public place recommended).
- Meeting.scheduled_at: future on proposal.
- Meeting.request_id: UUID unique per proposer for idempotent retry.
- Meeting.status: proposed | accepted | cancelled.
- The recipient of a proposal accepts; replacement/cancellation blocks completion until the current appointment is accepted.

## Confirmation
- Confirmation.claim_id + user_id unique, points to active accepted meeting.
- Historical records retained; no new completion through the old confirmation endpoint. Claim/report locks serialize holder completion/dispute.

## Handover / Reviewed case / AccountSanction
- Canonical fields and constraints: [007 data model](../007-handover-accountability/data-model.md).
- Holder-only `complete_handover` immediately completes the return after an accepted appointment; records delivered_at and delivery_confirmed actor/time event. Recipient receives a notification/report path and takes no confirmation action. Historical code fields/events remain preserved; code endpoints are retired.
- Cases support both-party statements and reasoned admin findings; no automatic penalty. Timed restrictions/suspension last seven days, with appeal and revocation.
- Completed reports remain returned during a complaint; only a reasoned explicit reopening releases them.

## Notification / Abuse / Audit
- Notification.recipient: private auth ID; read flag recipient controlled.
- Abuse.reason: 10..2000 chars; direct reads creator/admin-only; scoped case RPC allows both involved parties, even when suspended.
- Audit: append-only server side, admin-readable.

## Embedding / Job / Match
- Embedding.vector: normalized 768-dimensional SigLIP2 vector; image/text vectors retained separately and fused for combined retrieval.
- Embedding.revision, model_revision: required; only current, open, visible reports eligible.
- Job.status: queued | running | done | failed; attempts <=5; lease expiry enables crash recovery.
- Match: source/candidate revision and score, top five opposite-kind current visible open reports; score is similarity, never ownership probability.
