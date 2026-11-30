# Feature Specification: Pretrained AI discovery
**Created**: 2026-11-30 | **Status**: Implemented locally; external acceptance remains tracked in parent feature.
**Input**: Bounded group extracted from the user-approved LostLink MVP brief. This is a maintained group view of the accepted integration specification, not a claim of a separate earlier implementation run.

## User Scenarios & Testing
### User Story 1 (Priority P1)
Revisioned background retrieval suggests up to five opposite-kind reports and preserves keyword fallback.
**Independent Test**: CPU benchmark JSON; test_worker_revision_guard_and_access; test_current_embedding_and_semantic_search; test_live_pretrained_search; test_long_text_search_is_truncated_to_pretrained_context; evaluator/media/API unit tests; browser AI-outage fallback.
**Acceptance Scenarios**: Each functional requirement below must hold for a participant and fail for an unauthorized outsider where applicable.

## Requirements
- **FR-001**: Use pinned pretrained SigLIP2 without training or private evidence.
- **FR-002**: Lease/retry jobs, reject stale revision results, invalidate archive/hide/return vectors.
- **FR-003**: Authenticate semantic search, compare keyword/image/combined retrieval with object-isolated locked dataset and report latency/RAM.

## Key Entities
Canonical field constraints and transitions: [shared data model](../001-lostlink-mvp/data-model.md). Shared RLS/transactional implementation avoids duplicating tables across features.

## Success Criteria
- All group requirements have executable local checks mapped in evidence.md.
- Parent SC-003/004 physical-device, Cloud and real-dataset acceptance remains incomplete until verified.

## Assumptions / Clarifications
Vietnamese UI, HCMC approximate area; inherited approved exclusions and budget. No additional blocking scope question. Global authority: [constitution](../../.specify/memory/constitution.md).
