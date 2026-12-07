# Local verification

Use retained .env files and Supabase local instance (56321/56322); never reset the database. Apply migration up --local. Start Web 8081 and API 8008 using existing runbook. Credentials stay in ignored accound.md.

Run `RUN_LOSTLINK_INTEGRATION=1 uv run --project services/ai pytest supabase/tests/test_handover.py supabase/tests/test_accountability.py -q`, then existing suite and `npm run test:e2e`. Run typecheck, mobile lint and check:ai.

As two demo identities: approve a claim and accept an appointment. Only holder sees “Xác nhận đã giao đồ”; clicking completes immediately, closes both linked reports and notifies recipient, without recipient action/code. Recipient opens Notifications → Xem cập nhật → reports nonreceipt if needed. Report alone preserves returned inventory and applies no sanction. Failed network requests remain retryable; duplicate successful calls have one effect.

As admin: open case, read both statements and safe delivery facts, record findings/reason, attest to response opportunity, then apply a seven-day claim restriction or suspension. Target inspects own case from Account and appeals; admin can retain/revoke with reason. Verify no restriction before decision and no access for outsiders. See evidence.md for executed results and limits.
