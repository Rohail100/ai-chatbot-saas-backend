# AI Chat Widget SaaS — Design & Phase Tracking

Architecture, schema, and implementation reference live in [AGENTS.md](./AGENTS.md). This file tracks the **roadmap**: phases, status, and upcoming work.

## Phase Tracking

| Phase | Description | Status |
|---|---|---|
| 0 | DESIGN_TODO.md, .env.example, .gitignore | ✅ Done |
| 1 | Scaffold monorepo + libs | ✅ Done |
| 2 | Docker compose files + Drizzle config | ✅ Done |
| 3 | `libs/database` — Drizzle schemas, module, migration | ✅ Done |
| 4 | `libs/queue` — BullMQ module, job types | ✅ Done |
| 5 | `libs/ai` — Local embeddings + OpenRouter chat | ✅ Done |
| 6 | `libs/storage` — R2 client | ✅ Done |
| 7 | `libs/config` — @nestjs/config module, env validation | ✅ Done |
| 8 | **Auth Phase** — `libs/crypto` + `libs/common` (guards/DTOs) + API AuthModule + API UsersModule | ✅ Done |
| 9 | **Org & Project CRUD** — API OrganizationsModule + API ProjectsModule | ✅ Done |
| 10 | **Document Pipeline** — API DocumentsModule + Worker IngestionProcessor + Worker EmbeddingProcessor | ✅ Done |
| 10b | **Signed Uploads** — presigned PUT URLs + client-side `POST /documents/:id/complete` → API verifies upload + enqueues ingest (worker sets `processing`) | ✅ Done |
| 11 | **Chat & Conversations** — project-scoped conversations (widget + dashboard faces), project widget property (appearance/embedding config), worker RetrievalProcessor (per-project pgvector search), SSE streaming | ✅ Done |
| 11b | **Streaming bridge** — move LLM streaming into the worker, pipe tokens to API via Redis pub/sub (phase 11 uses API-direct streaming; see AGENTS.md) | ⬜ Pending |
| 12 | E2E integration tests | ⬜ Pending |

## Up Next

- **Phase 11b — Streaming bridge**: move the LLM call from the API into the worker and pipe tokens back over a Redis pub/sub channel (`chat:stream:<messageId>`), so the API process never holds the OpenRouter stream. Matches the original RAG diagram; the current Option B keeps it simpler at the cost of the API making the streaming call.
- **Phase 12 — E2E integration tests**: cover the widget + dashboard faces end to end.
