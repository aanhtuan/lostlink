# Evidence: Private claim and return
Local implementation and verification: test_private_evidence_and_chat; test_concurrent_approvals; test_two_independent_confirmations; test_cancel_and_dispute_clear_confirmations; test_meeting_retry_does_not_clear_confirmation; full two-user browser journey.
Current results and limitations: [verification](../../docs/verification.md).
Local counts apply to the integrated suite, not additive per group. Parent external gates remain unchecked. Cross-artifact review: no scope/stack contradiction with parent or constitution; references resolve to current shared implementation.

## 2026-11-30: Account names and appointments in chat

- Messages show participant account names and mark the current sender with `(bạn)`. The conversation subtitle names the other participant.
- Appointment proposals, the latest appointment card, acceptance, replacement, and cancellation are inside the conversation. The form opens on demand, retains its draft after a failed request, and clears after success. Canceled appointments remain visible.
- Migration `202611300010_claim_participants.sql` was applied to local Supabase. Its RPC returns only the two participants' IDs and names; general profile RLS remains unchanged. Outsiders, unrelated administrators, anonymous users, and suspended participants cannot use it to read those names.
- Selected local database integration checks: **5 passed, 8 deselected**. Coverage includes participant-name privacy, private chat/evidence, independent completion confirmations, cancellation/dispute, and meeting retries.
- Expanded two-user browser journey: **1 passed**. Verified two-way Realtime messages, account names, failed-proposal retry with preserved draft, replacement, acceptance, cancellation, a new appointment, two-party completion, and outsider denial.
- Responsive browser checks passed at **375×812** and **844×390**, with reduced motion enabled for the claimant context. Screenshots: `artifacts/chat-meeting-375.png` and `artifacts/chat-meeting-844.png`.
- Typecheck, Prettier, and Ruff passed. Mobile lint returned **0 errors and 9 existing hook dependency warnings**.
- The original live An/Minh demo retains its four messages. Minh proposed a pending demo appointment at the school reception for **2026-12-01 15:00 Asia/Ho_Chi_Minh**; it remains pending so the user can try the actions. Screenshot: `artifacts/chat-with-names-and-meeting.png`.
- Verification scope: local Web and Supabase only. No native APK rebuild, physical-device acceptance, Cloud deployment, commit, or push was performed.
