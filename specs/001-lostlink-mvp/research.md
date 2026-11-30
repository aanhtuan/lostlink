# Research decisions
- Decision: use current create-expo-app compatible Expo/React/React Native set; install Router and native packages with expo install. Rationale: avoid manual incompatible version guesses. Alternatives: Next.js adds separate UI without a requirement.
- Decision: transactional PostgreSQL RPCs and partial unique approved-claim index. Rationale: UI checks cannot prevent concurrent approvals. Security definer functions set explicit search_path and check auth.uid(), active profile and membership.
- Decision: private buckets; API decodes images, applies EXIF transpose, encodes JPEG without EXIF; only service role uploads. Authenticated users receive media through authorization checks. Evidence bucket inaccessible to AI projection and unrelated users.
- Decision: SigLIP2 base pretrained, CPU lazy singleton, normalized vectors, model revision metadata; no MiniLM or generative LLM. Rationale: accepted multimodal baseline; real quality and memory measurements pending dataset/model execution.
- Decision: queue stores report ID/revision and lease, no user text. Worker reads a restricted report projection, checks revision on commit, retries errors, does not receive claim evidence.
- Decision: Python 3.12 managed by uv, isolated Docker/Supabase ports. Rationale: host 3.14 may lack compatible PyTorch wheels; other projects remain untouched.
- Decision: owned synthetic local test accounts only, no reuse of credentials from other projects. External Cloud/device/dataset gates are not implied by passing local tests.
- Research performed directly after research-agent dispatch failed due unavailable inherited model identifier. No delegated result is claimed.
