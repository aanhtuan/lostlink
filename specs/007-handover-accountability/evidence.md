# Evidence: Handover accountability

## T001 — feature/007-handover-code (2026-12-03)
Migration 011 applied locally with migration up; no reset. Eight handover DB checks passed: code privacy/role/legacy bypass, atomic completion/retry, expiry/regeneration, persisted five-attempt cooldown, cancellation, unilateral report, post-completion dispute, concurrent verification. Updated two-user browser journey passed (1 test). TypeScript passed; mobile lint 0 errors and 9 existing dependency warnings. No Cloud/native-device verification or publication.

## T002 — feature/007-reviewed-sanctions (2026-12-03)
Migration 012 applied locally without reset. Nine accountability DB checks passed; combined T001/T002 suite: 17 passed. Covers scoped records/no private evidence or chat, both-party statements, decision prerequisites/role/targets, legacy bypass denial, enforced restriction/suspension, expiry, appeal while suspended, retain/revoke, completed-case close/reopen, concurrent decision idempotency, involved-admin denial. Existing three account-role browser tests passed. TypeScript passed; mobile lint 0 errors and 9 existing warnings. New admin/statement/sanction UI uses preview before saving consequential decisions. Full UI acceptance belongs to T003.

## T003 — chore/007-handover-verification (2026-12-03)

Stacked local branch tips before this verification commit: T001 `72374ef`, T002 `9c41f50`. T003 contains the integrated acceptance tests and documentation; its final commit is the tip of `chore/007-handover-verification`. Main remains `82c4616`; no push, merge or deployment this turn.

- `npm run test:db`: **31 passed**, including Auth/RLS/media/search regression, 8 handover tests and 9 accountability tests. Historical direct-suspension test now verifies denial of the bypass and preservation/restoration of legacy suspension. Test identity repr redacts credentials on failure.
- `npm run test:ai`: **12 passed**, with the existing Starlette TestClient/httpx deprecation warning.
- `npm run test:e2e -- --reporter=list`: **9 passed (48.8s)**. New synthetic-user tests cover unverified report → complaint → both statements → previewed admin suspension → suspended Account/appeal → admin revocation → restored access; incorrect code retained → correct code → completion → post-completion report while inventory stays returned. Existing two-user chat/meeting journey and account/other regressions also pass.
- `npm run typecheck`, `npm run check:ai`, `npm run export:web`: **PASS**. `npm run lint -w apps/mobile`: **0 errors / 9 existing warnings**.
- Responsive checks at 375×812 and 844×390: no horizontal overflow. Screenshots inspected: `artifacts/accountability-375.png`, `artifacts/accountability-844.png`, `artifacts/handover-completed-report.png`. Logs/screenshots remain ignored.
- Updated README, runbook, demo script, UI design, verification and parent feature contracts/specs to mark the historical two-confirmation flow as superseded.

Verification used retained local Supabase with forward migrations 011/012, Expo Web 8081 and API 8008; no database reset. Browser sanctions use unique synthetic accounts, not retained demo accounts. No native build/device, text scaling, screen reader, dark-theme or Cloud acceptance was run. Fixed seven-day sanctions and ten-minute codes/cooldown are documented product defaults. The system records human findings; it does not establish real-world truth, impose fines or claim legal/city enforcement.

## Original convergence assessment (T001–T003; superseded by T004)

Spec Kit prerequisites passed for this feature. Assessed 8 FRs, 8 user-story acceptance scenarios, 4 buildable success criteria, the documented edge cases, all 3 tasks, 6 plan obligations (existing stack/RPCs, forward migrations/data retention, scoped privacy, branch isolation, shared UI controls, local verification), and all 5 constitution principles. Source inspection and the integration/browser evidence above cover the resulting behavior. Findings: **0 missing, 0 partial, 0 contradicts, 0 unrequested**; no severity findings. Outcome: **converged**, no appended tasks and no further implementation pass required within this scope. Convergence left the completed tasks file unchanged. No extension hooks registered. Physical-world truth and the explicitly deferred device/Cloud/legal integrations remain outside this acceptance claim.

Final `git diff --check`, focused TSX/E2E Prettier check and Ruff: **PASS**.

## T004 — fix/007-holder-delivery-completion (2026-12-03)

User correction supersedes the code flow above: holder confirmation now immediately completes the claim and both linked reports, without a code or recipient confirmation. Both parties are notified; recipient can open the notification and report nonreceipt. A complaint retains completed inventory and does not automatically sanction anyone. Reviewed seven-day sanctions and appeal access remain unchanged.

Migration 013 applied locally with migration up, no reset. It adds delivered_at and delivery_confirmed actor/time history, retires code/unverified-report endpoints, clears unused challenge material and preserves historical code-completed returns/events. Stale unverified-report clients get a reload error instead of silently completing. Only active holder/current accepted appointment/eligible claim can complete; active recipient suspension also blocks new completion. Repeat/concurrent completion is read-only after the first success.

- Local DB suite: **32 passed (12.85s)**, including 9 current handover checks and 9 reviewed-accountability checks. Covers recipient/outsider/admin/anonymous denial, retired endpoint denial, no direct client writes, atomic linked-report completion/pending rejection, one event/notification on retry, actor/time, accepted/cancelled/proposed meetings, hidden/inactive/withdrawn/disputed guards, retired cooldown metadata, nonreceipt report without automatic penalty, completion/dispute race and historical completed returns.
- Backend: **12 passed**, existing Starlette TestClient/httpx deprecation warning.
- New browser acceptance: **2 passed (22.8s)**. Holder confirms → recipient reports nonreceipt → both statements → reviewed holder suspension → own appeal → admin revocation. Second case covers transient completion failure/retry, absence of code controls, recipient notification → claim → nonreceipt report, no automatic sanction.
- Initial browser runs exposed stale case records when refreshing a completed claim and a subscribe/fetch gap at initial navigation. Claim refresh now refreshes case records, and Realtime readiness refetches current claim state. Final tests await persisted cross-session decisions before refreshing, rather than racing the admin request.
- TypeScript, Ruff, Web export and focused Prettier/diff checks: **PASS**. Mobile lint: **0 errors / 9 existing warnings**. React Best Practices review: confirmation handled in event callback, no code timers/subscriptions/ephemeral secret state, shared accessible controls, server-enforced permission checks; no new packages.
- Viewport checks: 375×812 and 844×390, no horizontal overflow. Current screenshots: `artifacts/holder-delivery-375.png`, `artifacts/holder-delivery-844.png`; Account policy/appeal images refreshed at `artifacts/accountability-375.png` and `artifacts/accountability-844.png`. Logs/screenshots remain ignored.

Local Expo Web/API/Supabase only. No native/device, screen reader, Cloud or legal/city integration acceptance. Main stays `82c4616`; no push, merge or deployment. T004 is a separate local commit on its named branch, stacked on T003 `90314fd`.

Final complete browser regression run: **9 passed (53.8s)**, including all account-role and prior chat/meeting/upload/session/AI-outage journeys.

### T004 convergence
Reassessed the corrected 8 FRs, 8 acceptance scenarios, 4 success criteria, 6 amended plan obligations, all 5 constitution principles and all 4 tasks as a corrective chain. Findings: **0 missing / 0 partial / 0 contradicts / 0 unrequested** (no severity findings); outcome **converged**. No tasks appended; convergence leaves the completed tasks file unchanged. No extension hooks registered. The current implementation/evidence, rather than superseded T001/T003 code assumptions, defines completion.
