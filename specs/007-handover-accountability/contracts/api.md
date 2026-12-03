# RPC contract

All operations authenticate a verified identity. All writes are transactional server operations with explicit grants; helpers are not publicly callable.
- complete_handover(p_claim_id) -> boolean true; active holder-only, approved claim, accepted appointment, visible/open report, operational participants, no unresolved pre-completion case. Atomically marks both linked reports returned and claim completed, rejects other pending claims, records delivery_confirmed and delivered_at, notifies both parties. Authorized retries of completed claims are read-only success, including during a post-completion complaint. Recipient takes no action.
- handover_status(p_claim_id) -> safe meeting_id/reported_at/verified_at/delivered_at metadata or null; party-only. verified_at describes historical code completion, delivered_at describes current holder confirmation.
- issue_handover_code / verify_handover_code: disabled and execute grants revoked. No code flow remains.
- report_delivery: retired; rejects stale clients rather than silently turning an old unverified action into completion. confirm_return remains retired.
- dispute_claim(p_claim_id,p_reason) -> void; party-only, approved/disputed/completed. Repeated unresolved complaint updates reason without duplicate case. No completion while an unresolved pre-completion case exists; post-completion reporting preserves returned inventory.
- case_record(p_case_id) -> scoped case, participants, statements, meetings, events; party or uninvolved active admin; no private evidence/messages/code data.
- submit_case_statement(p_case_id,p_body) -> void; either party, verified identity, unresolved case.
- review_case(p_case_id,p_resolution,p_target,p_action,p_reason,p_findings,p_heard_both) -> void; uninvolved active admin. Resolution reopen/close; action none/warning/claim_restriction/suspension. Idempotent repeated decision. Required findings, reason, heard_both=true for sanctions; target participant and not an admin.
- my_accountability() -> display_name, is_admin, operational suspended state, own sanctions and involved cases; verified identity, allowed during suspension.
- appeal_sanction(p_sanction_id,p_body) -> void; target only, once while effective, retry safe.
- resolve_sanction_appeal(p_sanction_id,p_revoke,p_reason) -> void; uninvolved active admin, pending appeal or proactive revocation; audits and notifies.
- admin_action legacy suspend/restore: new suspension must use reviewed case; restore remains for legacy suspensions. Legacy case resolution cannot bypass review_case.
- confirm_return legacy: disabled for new completions; historical confirmation rows retained.
