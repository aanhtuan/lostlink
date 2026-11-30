# Implementation Plan: Private claim and return
**Date**: 2026-11-30 | **Branch**: codex/lostlink-mvp | **Spec**: [spec.md](spec.md)
## Summary
Two parties privately verify ownership and coordinate a return that completes only after both confirm.
## Technical Context
Same accepted Expo/TypeScript, Supabase RLS/PostgreSQL/private Storage and Python FastAPI/worker stack as [integration plan](../001-lostlink-mvp/plan.md). See shared data-model and contracts for canonical RPC signatures; no additional service or model.
## Constitution Check
Outcome specified; simple shared architecture; high-risk checks mapped; private credentials ignored; local evidence distinguished from external gates. PASS at group-document review.
## Project Structure
- `apps/mobile/app/claim/[id].tsx`
- `apps/mobile/app/claims.tsx`
- `supabase/migrations/202611300001_core.sql`
- `supabase/migrations/202611300003_integrity.sql`
- `supabase/migrations/202611300006_meeting_retry.sql`

## Dependencies and Research
See [research](../001-lostlink-mvp/research.md), [contracts](../001-lostlink-mvp/contracts/api.md) and [quickstart](../001-lostlink-mvp/quickstart.md). Scope/stack intentionally unchanged.

## Conversation and appointment refinement — 2026-11-30

Keep the existing chat/meeting tables, transactions, idempotency keys and Realtime subscriptions. Add a narrowly scoped `claim_participants` RPC returning only the two participants' IDs and display names after `is_party` authorization; preserve profile-table RLS. Move meeting coordination into the chat card and disclose its form only when requested. Show the latest meeting, including cancellation, and refresh both conversations through existing events. Verify private name access, two-way chat, proposal/acceptance/replacement/cancellation and the full independent return journey. Local additive migration only; preserve all current demo data.
