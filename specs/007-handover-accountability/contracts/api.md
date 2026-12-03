# RPC contract

All operations authenticate a verified identity. All writes are transactional server operations with explicit grants; helpers are not publicly callable.
- issue_handover_code(p_claim_id) -> {code, expires_at}; claimant-only, accepted meeting, approved and operational participants, no open case. Code not read back later; regeneration invalidates previous value.
- verify_handover_code(p_claim_id,p_code) -> {ok,error?,completed?}; owner-only. Rejections for incorrect/expired/cooldown return ok=false to preserve counters; unauthorized operations raise 42501. Completed verification retries by holder return ok=true without duplicate events.
- report_delivery(p_claim_id) -> void; owner-only, accepted meeting, approved; repeated calls do not duplicate notifications.
- dispute_claim(p_claim_id,p_reason) -> void; party-only, approved/disputed/completed. Repeated unresolved complaint updates reason without duplicate case; invalidates unverified code. No completion while open.
- case_record(p_case_id) -> scoped case, participants, statements, meetings, events; party or uninvolved active admin; no private evidence/messages/code data.
- submit_case_statement(p_case_id,p_body) -> void; either party, verified identity, unresolved case.
- review_case(p_case_id,p_resolution,p_target,p_action,p_reason,p_findings,p_heard_both) -> void; uninvolved active admin. Resolution reopen/close; action none/warning/claim_restriction/suspension. Idempotent repeated decision. Required findings, reason, heard_both=true for sanctions; target participant and not an admin.
- my_accountability() -> display_name, is_admin, operational suspended state, own sanctions and involved cases; verified identity, allowed during suspension.
- appeal_sanction(p_sanction_id,p_body) -> void; target only, once while effective, retry safe.
- resolve_sanction_appeal(p_sanction_id,p_revoke,p_reason) -> void; uninvolved active admin, pending appeal or proactive revocation; audits and notifies.
- admin_action legacy suspend/restore: new suspension must use reviewed case; restore remains for legacy suspensions. Legacy case resolution cannot bypass review_case.
- confirm_return legacy: disabled for new completions; historical confirmation rows retained.
