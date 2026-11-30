# Contracts
Auth: Supabase JWT verified by Auth server; unverified/suspended users denied. Errors contain safe message; no token logging.

## Supabase RPCs
`save_report(p_id, p_kind, p_title, p_description, p_category, p_area, p_occurred_at)` owner-only create/update, revision increment and enqueue.
`archive_report(p_report_id)` owner-only; invalidate embedding/matches.
`submit_claim(p_report_id,p_evidence,p_lost_report_id,p_request_id)` private claim idempotency.
`decide_claim(p_claim_id,p_approve)` found owner, report lock, unique active claim.
`send_message(p_claim_id,p_body,p_request_id)` approved party only, idempotent.
`claim_participants(p_claim_id)` active claim party only; returns only the two participant IDs and display names, never email or other profile fields. Unrelated users and non-participant administrators are denied.
`propose_meeting(p_claim_id,p_place,p_scheduled_at,p_request_id)`, `answer_meeting(p_meeting_id,p_accept)` approved parties.
`confirm_return(p_claim_id)` requires accepted meeting; two distinct parties; idempotent.
`dispute_claim(p_claim_id,p_reason)` approved party, freezes completion and escalates.
`withdraw_claim(p_claim_id)` claimant, pending/approved only; resets coordination.
`admin_action(p_action,p_target,p_note)` admin-only hide/unhide/suspend/restore/resolve_reopen/resolve_reject; audited.
`mark_notification(p_id)` recipient-only.
`get_suggestions(p_report_id)` authenticated current top-five, no private fields.

## FastAPI
- GET /health: no secrets, model readiness not assumed.
- POST /search multipart: text optional, photo optional, kind/category/area optional; bearer token required; max five results; image <=8MiB; at least text or image. 503 if model unavailable; app keyword discovery remains usable.
- POST /media multipart: report_id OR claim_id and file, max8MiB; normalize/strip EXIF; verify ownership and max3 under report lock. Evidence only claimant before decision.
- GET /media/{id}: bearer token, DB authorization and private streamed JPEG, Cache-Control private,no-store.
- DELETE /media/{id}: owner-only authorized, database revision update then private object cleanup.

Worker: internal service-only RPC lease/complete/fail; never client accessible. Authenticated clients cannot mutate queue/vector/matches directly.
