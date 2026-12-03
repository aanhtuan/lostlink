# Contracts
Auth: Supabase JWT verified by Auth server; unverified/suspended users denied operational access; verified suspended users retain own case/appeal access. Errors contain safe message; no token logging.

## Supabase RPCs
`save_report(p_id, p_kind, p_title, p_description, p_category, p_area, p_occurred_at)` owner-only create/update, revision increment and enqueue.
`archive_report(p_report_id)` owner-only; invalidate embedding/matches.
`submit_claim(p_report_id,p_evidence,p_lost_report_id,p_request_id)` private claim idempotency.
`decide_claim(p_claim_id,p_approve)` found owner, report lock, unique active claim.
`send_message(p_claim_id,p_body,p_request_id)` approved party only, idempotent.
`claim_participants(p_claim_id)` active claim party only; returns only the two participant IDs and display names, never email or other profile fields. Unrelated users and non-participant administrators are denied.
`propose_meeting(p_claim_id,p_place,p_scheduled_at,p_request_id)`, `answer_meeting(p_meeting_id,p_accept)` approved parties.
`confirm_return(p_claim_id)` is disabled for new completions; retained only to reject legacy bypass attempts. `issue_handover_code`, `verify_handover_code` and `report_delivery` are also retired. `complete_handover` implements immediate holder-confirmed completion without recipient action; see [handover contracts](../../007-handover-accountability/contracts/api.md).
`dispute_claim(p_claim_id,p_reason)` participant of approved/disputed/completed return; freezes new completion and opens review. A completed report remains returned until explicitly reopened.
`withdraw_claim(p_claim_id)` claimant, pending/approved only; resets coordination.
`admin_action(p_action,p_target,p_note)` admin-only hide/unhide/legacy restore/general report closure; audited. Direct suspension and legacy claim resolution are disabled; use reviewed `review_case`, `case_record`, `submit_case_statement`, `my_accountability`, `appeal_sanction` and `resolve_sanction_appeal` from [007](../../007-handover-accountability/contracts/api.md).
`mark_notification(p_id)` recipient-only.
`get_suggestions(p_report_id)` authenticated current top-five, no private fields.

## FastAPI
- GET /health: no secrets, model readiness not assumed.
- POST /search multipart: text optional, photo optional, kind/category/area optional; bearer token required; max five results; image <=8MiB; at least text or image. 503 if model unavailable; app keyword discovery remains usable.
- POST /media multipart: report_id OR claim_id and file, max8MiB; normalize/strip EXIF; verify ownership and max3 under report lock. Evidence only claimant before decision.
- GET /media/{id}: bearer token, DB authorization and private streamed JPEG, Cache-Control private,no-store.
- DELETE /media/{id}: owner-only authorized, database revision update then private object cleanup.

Worker: internal service-only RPC lease/complete/fail; never client accessible. Authenticated clients cannot mutate queue/vector/matches directly.
