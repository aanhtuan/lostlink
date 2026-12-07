# Research decisions

## Current user correction (T004)
- Holder confirms delivered; completion is immediate without code/recipient action. Recipient notification explicitly attributes the confirmation and links to reporting. This is the user-requested operational choice; prior code security assumptions below are historical and superseded.
- Use a new completion RPC; retire old report_delivery rather than silently changing a stale client action labelled unverified into completion. Keep existing historical records and scoped review/appeal.

## Original decisions (historical; code decisions superseded)

- Decision: recipient-generated one-use code; rationale: records cooperation at transfer without trusting unilateral delivery. Alternatives: old independent confirmations (easy to forget), automatic completion after silence (cannot establish receipt), payment deposits (out of scope).
- Decision: hashed code in a private table, explicit safe metadata projection, failure counters committed on rejected verification through structured results. Rationale: prevent code disclosure and exception rollback resetting brute-force counters.
- Decision: dispute on a completed return leaves reports returned until reasoned reopen; unresolved dispute blocks new verification. Rationale: preserve history and avoid double allocation.
- Decision: sanctions separate from legacy profiles.suspended; use server checks and fixed expiry. Rationale: preserve old manual suspensions, allow automatic expiry and own appeals despite operational restrictions.
- Decision: moderators see complaint/response and handover facts through a scoped case RPC, never private chat or ownership evidence. No external research agents required because existing stack and code resolve all technical choices.
