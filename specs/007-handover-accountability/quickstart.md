# Local verification

Use retained .env files and Supabase local instance (56321/56322); never reset the database. Apply migration up --local. Start Web 8081 and API 8008 using existing runbook. Credentials stay in ignored accound.md.

Run `RUN_LOSTLINK_INTEGRATION=1 uv run --project services/ai pytest supabase/tests/test_handover.py supabase/tests/test_accountability.py -q`, then existing suite and `npm run test:e2e`. Run typecheck, mobile lint and check:ai.

As two demo identities: approve a claim, accept an appointment, holder reports delivered, recipient sees unverified warning and can dispute. On a separate approved claim, recipient generates code only after receiving item; holder enters it, completion is immediate. Wrong code preserves input/error and can be retried. Report remains possible after completion.

As admin: open case, read both statements and safe delivery facts, record findings/reason, attest to response opportunity, then apply a seven-day claim restriction or suspension. Target inspects own case from Account and appeals; admin can retain/revoke with reason. Verify no restriction before decision and no access for outsiders. See evidence.md for executed results and limits.
