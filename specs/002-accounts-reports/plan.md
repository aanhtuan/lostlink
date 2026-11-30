# Implementation Plan: Accounts and reports
**Date**: 2026-11-30 | **Branch**: codex/lostlink-mvp | **Spec**: [spec.md](spec.md)
## Summary
Verified users publish and discover lost/found reports while details and photos require login.
## Technical Context
Same accepted Expo/TypeScript, Supabase RLS/PostgreSQL/private Storage and Python FastAPI/worker stack as [integration plan](../001-lostlink-mvp/plan.md). See shared data-model and contracts for canonical RPC signatures; no additional service or model.
## Constitution Check
Outcome specified; simple shared architecture; high-risk checks mapped; private credentials ignored; local evidence distinguished from external gates. PASS at group-document review.
## Project Structure
- `apps/mobile/app/auth.tsx`
- `apps/mobile/app/report/new.tsx`
- `apps/mobile/app/report/[id].tsx`
- `services/ai/lostlink_ai/media.py`
- `supabase/migrations/202611300001_core.sql`

## Dependencies and Research
See [research](../001-lostlink-mvp/research.md), [contracts](../001-lostlink-mvp/contracts/api.md) and [quickstart](../001-lostlink-mvp/quickstart.md). Scope/stack intentionally unchanged.

## Account role clarification (2026-11-30)
Read the current profile and existing `is_admin` RPC when account details gain focus. Show only the user/admin distinction and gate the administration link with that result; retain server authorization. Normalize only exact legacy names of the existing local synthetic accounts by matching ID, email and old name in one database transaction. Preserve credentials, customized names, reports and memberships. No schema change is needed. Verify both participant accounts can select either report type and ordinary users still cannot enter administration.
