# Evidence: Accounts and reports
Local implementation and verification: supabase/tests/test_auth_email.py; test_anonymous_and_direct_writes_denied; test_media_limits_and_private_evidence; browser photo-retry/edit/archive and session tests.
Current results and limitations: [verification](../../docs/verification.md).
Local counts apply to the integrated suite, not additive per group. Parent external gates remain unchecked. Cross-artifact review: no scope/stack contradiction with parent or constitution; references resolve to current shared implementation.

## Account role clarification — 2026-11-30

- FR-004: account details now load the current profile and server `is_admin` result on focus. The only role labels are “Người dùng” and “Quản trị viên”; only Web administrators see the administration link. Existing server membership and report/claim permissions remain authoritative.
- The local demo seeder uses plain participant names. Normalization changed six exact legacy fields across three existing synthetic identities in one transaction. A second run changed zero fields; the private credential file's SHA-256 and mode 0600 were unchanged. Customized names are excluded by exact old-name matching.
- PASS: `npm run typecheck`; `npm run lint -w apps/mobile` (zero errors, nine existing warnings in other routes); Ruff check and formatting for `scripts/seed_demo.py`; Prettier for the changed TypeScript files.
- PASS: `tests/e2e/account.spec.ts`, three real local browser cases. Both participant accounts display the user role, contain no lost/found name suffix, can select both report types, and are denied direct administration access. The administrator displays the admin role and opens the real panel. Account role text and layout are checked at 375×812 and 844×390; no horizontal overflow or page errors. Log: `artifacts/account-test.log`; screenshots: `artifacts/account-{owner,claimant,admin}-{375,844}.png`.
- Browser verification used the installed Playwright runner; `agent-browser` CLI was unavailable. The targeted UI UX Pro Max search had no terminology-specific match; the role wording follows the explicit user requirement and existing server data model.
- NOT RUN: rebuilt APK, physical-device acceptance and Cloud deployment. Earlier integration-suite results remain historical; this change reran the focused account checks only.
