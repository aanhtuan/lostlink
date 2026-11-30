# Implementation Plan: LostLink MVP
**Branch**: `codex/lostlink-mvp` | **Date**: 2026-11-30 | **Spec**: [spec.md](spec.md)

## Summary
One Expo Router application for mobile/Web, Supabase PostgreSQL/Auth/private Storage/Realtime, and one Python FastAPI/worker service using pretrained SigLIP2. Ship the entire claim-to-return flow with database-enforced privacy and integrity.

## Technical Context
- TypeScript, Expo SDK as resolved by create-expo-app; Python 3.12 (PyTorch wheel compatibility).
- Supabase CLI local stack; PostgreSQL pgvector; RLS and narrowly granted transactional security-definer RPCs.
- Tests: database integration with real PostgreSQL/RLS and concurrency, pytest API/worker/evaluation tests, Expo typecheck/export and browser journey.
- Server: Linux Docker API/worker sharing model cache; CPU float32, lazily loaded model; exact revision locked when first downloaded.
- Scope: student demonstration, one city, budget <=500,000 VND/month; no capacity promise before benchmark.
- Goals: immediate report persistence independent of AI; max five authenticated suggestions. 4GB VPS is unproven.

## Constitution Check
I: Spec accepted before implementation. II: no custom account server or secondary vector store. III: authorization/concurrency tests mandatory. IV: backup made, no other project resources reused, no committed secrets. V: record build vs runtime vs device/hosting/dataset gates separately. PASS before/after design; external gates remain recorded rather than fabricated.

## Project Structure
apps/mobile/app/ (auth, discovery, report create/edit/detail, claims, notifications, admin)
apps/mobile/src/ (session, data access, UI)
services/ai/lostlink_ai/ (API, auth, media, embeddings, worker, evaluation)
supabase/migrations/ (schema, RLS, RPCs, storage)
supabase/tests/ (real SQL/security integration)
scripts/ (local checks and demo setup)
docs/ (runbook, acceptance, deployment/evaluation)
.github/workflows/ (CI)

## Design and Phases
1. Infrastructure and schema: server-controlled claims, meetings, return, jobs and media.
2. Accounts/discovery: Supabase Auth PKCE recovery links, keyword filters, private storage with sanitized images uploaded by API only.
3. Ownership workflow: all mutations through transactional RPCs; lock report before claim, unique approved claim, lock claim before meetings/confirmation/dispute.
4. AI: leased SKIP LOCKED queue, revision-guarded commit, opposite-kind current vectors only, metadata reranking; no evidence in service projection.
5. Moderation and notifications: admin membership separate from profiles, audit actions, recipient RLS; Realtime subscriptions as refresh signal.
6. Test/export/document; external credentials/devices/dataset required for remaining gates.
