# Implementation Plan: Pretrained AI discovery
**Date**: 2026-11-30 | **Branch**: codex/lostlink-mvp | **Spec**: [spec.md](spec.md)
## Summary
Revisioned background retrieval suggests up to five opposite-kind reports and preserves keyword fallback.
## Technical Context
Same accepted Expo/TypeScript, Supabase RLS/PostgreSQL/private Storage and Python FastAPI/worker stack as [integration plan](../001-lostlink-mvp/plan.md). See shared data-model and contracts for canonical RPC signatures; no additional service or model.
## Constitution Check
Outcome specified; simple shared architecture; high-risk checks mapped; private credentials ignored; local evidence distinguished from external gates. PASS at group-document review.
## Project Structure
- `services/ai/lostlink_ai/embedding.py`
- `services/ai/lostlink_ai/worker.py`
- `services/ai/lostlink_ai/evaluate.py`
- `services/ai/lostlink_ai/main.py`
- `supabase/migrations/202611300002_ai_media.sql`

## Dependencies and Research
See [research](../001-lostlink-mvp/research.md), [contracts](../001-lostlink-mvp/contracts/api.md) and [quickstart](../001-lostlink-mvp/quickstart.md). Scope/stack intentionally unchanged.
