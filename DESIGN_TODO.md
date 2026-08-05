# AI Chat Widget SaaS — Design & Phase Tracking

## Overview
Multi-tenant AI Chat Widget SaaS. Organizations embed a chat widget on their websites that answers questions based on their uploaded documents (RAG). Built with NestJS monorepo, Drizzle ORM, PostgreSQL + pgvector, BullMQ, OpenRouter.ai, and Cloudflare R2.

## Tech Stack

| Layer | Choice |
|---|---|
| Runtime | Node.js 24, TypeScript |
| Monorepo | NestJS built-in (`nest generate app`) |
| API | NestJS (Express) |
| ORM | Drizzle |
| Database | PostgreSQL 16 + pgvector |
| Queue | BullMQ + Redis 7 |
| Embeddings | all-MiniLM-L6-v2 (Q8) via `@huggingface/transformers` |
| LLM Provider | OpenRouter.ai |
| File Storage | Cloudflare R2 (S3-compatible) |
| Auth | JWT (dashboard) + API Keys (widgets) |
| Multi-tenancy | Shared DB + `organization_id` column |
| Streaming | SSE (Server-Sent Events) |
| Container | Docker Compose (base + prod overrides) |

## Directory Structure

```
ai-chat/
├── apps/
│   ├── api/                    # HTTP API (NestJS)
│   │   ├── src/
│   │   │   ├── main.ts
│   │   │   ├── app.module.ts
│   │   │   ├── auth/           # JWT + API key auth
│   │   │   ├── users/          # User CRUD (global)
│   │   │   ├── organizations/  # Org CRUD, membership
│   │   │   ├── projects/       # Project CRUD under org (incl. widget config)
│   │   │   ├── documents/      # Upload to R2, list, delete
│   │   │   └── chat/           # SSE endpoint, conversation mgmt
│   │   └── test/
│   └── worker/                 # BullMQ worker (NestJS)
│       ├── src/
│       │   ├── main.ts
│       │   ├── app.module.ts
│       │   ├── ingestion.processor.ts
│       │   ├── embedding.processor.ts
│       │   └── retrieval.processor.ts
│       └── test/
├── libs/
│   ├── database/               # Drizzle schema + client
│   │   ├── src/
│   │   │   ├── schema/
│   │   │   ├── drizzle.module.ts
│   │   │   └── index.ts
│   │   └── tsconfig.lib.json
│   ├── queue/                  # BullMQ config + job types
│   │   ├── src/
│   │   │   ├── queue.module.ts
│   │   │   └── queue.types.ts
│   │   └── tsconfig.lib.json
│   ├── ai/                     # Local embeddings + OpenRouter chat
│   │   ├── src/
│   │   │   ├── chat.service.ts
│   │   │   ├── chat.types.ts
│   │   │   ├── embedding.service.ts
│   │   │   └── ai.module.ts
│   │   └── tsconfig.lib.json
│   ├── storage/                # R2 client (S3 SDK)
│   │   ├── src/
│   │   │   ├── storage.service.ts
│   │   │   ├── storage.module.ts
│   │   │   └── index.ts
│   │   └── tsconfig.lib.json
│   ├── config/                 # @nestjs/config, env validation
│   │   ├── src/
│   │   │   ├── config.module.ts
│   │   │   └── index.ts
│   │   └── tsconfig.lib.json
│   └── common/                 # Shared: CryptoService, guards, decorators, DTOs
│       ├── src/
│       │   ├── index.ts
│       │   ├── common.module.ts
│       │   ├── crypto.service.ts
│       │   ├── guards/
│       │   ├── decorators/
│       │   └── dto/
│       └── tsconfig.lib.json
├── docker-compose.yml              # Postgres+pgvector, redis
├── docker-compose.prod.yml         # Prod: built api + worker images
├── nest-cli.json
├── package.json
├── tsconfig.json
├── drizzle.config.ts
├── .env.example
├── .gitignore
└── README.md
```

## Database Schema (Drizzle)

### organizations
| Column | Type | Notes |
|---|---|---|
| id | uuid | PK, default gen_random_uuid() |
| name | text | |
| slug | text | UNIQUE |
| created_at | timestamp | default now() |

### users
| Column | Type | Notes |
|---|---|---|
| id | uuid | PK |
| email | text | UNIQUE across all orgs |
| password_hash | text | bcrypt |
| created_at | timestamp | |

### organization_users (join table — M:N)
| Column | Type | Notes |
|---|---|---|
| organization_id | uuid | FK → organizations |
| user_id | uuid | FK → users |
| role | text | 'admin' \| 'member' |
| PK | (organization_id, user_id) | composite PK |

### projects
| Column | Type | Notes |
|---|---|---|
| id | uuid | PK |
| organization_id | uuid | FK → organizations |
| name | text | |
| slug | text | |
| widget | jsonb | presentation config (free-form object) |
| created_at | timestamp | |
| UNIQUE | (organization_id, slug) | slug unique per org |

### api_keys
| Column | Type | Notes |
|---|---|---|
| id | uuid | PK |
| organization_id | uuid | FK → organizations |
| project_id | uuid | FK → projects (nullable — org-wide if null) |
| key_hash | text | sha256 of raw key |
| label | text | human-readable name |
| created_at | timestamp | |

### documents
| Column | Type | Notes |
|---|---|---|
| id | uuid | PK |
| organization_id | uuid | FK → organizations |
| project_id | uuid | FK → projects |
| filename | text | original filename |
| storage_key | text | key in storage bucket |
| mime_type | text | |
| status | text | 'pending' \| 'processing' \| 'ready' \| 'failed' |
| chunk_count | integer | |
| created_at | timestamp | |

### chunks
| Column | Type | Notes |
|---|---|---|
| id | uuid | PK |
| document_id | uuid | FK → documents |
| organization_id | uuid | FK → organizations |
| content | text | chunk text |
| embedding | vector(384) | pgvector, all-MiniLM-L6-v2 |
| idx | integer | chunk index within doc |
| created_at | timestamp | |

### conversations
| Column | Type | Notes |
|---|---|---|
| id | uuid | PK |
| organization_id | uuid | FK → organizations |
| project_id | uuid | FK → projects |
| session_id | text | browser session |
| created_at | timestamp | |

### messages
| Column | Type | Notes |
|---|---|---|
| id | uuid | PK |
| conversation_id | uuid | FK → conversations |
| role | text | 'user' \| 'assistant' |
| content | text | |
| sources | jsonb | chunk references |
| created_at | timestamp | |

## RAG Pipeline

```
┌──────────┐    ┌──────────┐    ┌───────────┐    ┌──────────┐    ┌───────────┐
│ Upload   │───→│ BullMQ   │───→│ Worker:   │───→│ BullMQ   │───→│ Worker:   │
│ Document │    │Ingest Q  │    │ Chunk doc │    │Embed Q   │    │ @hf/transformers│
│ (API)    │    │          │    │           │    │          │    │ all-MiniLM-L6-v2│
└──────────┘    └──────────┘    └───────────┘    └──────────┘    └───→ pgvector ──┘

┌──────────┐    ┌──────────┐    ┌────────────────┐    ┌──────────┐    ┌─────────┐
│ Chat msg │───→│ BullMQ   │───→│ Worker:        │───→│ OpenRouter│───→│ SSE     │
│ (API)    │    │Retrieve Q│    │ @hf/trans →    │    │ LLM      │    │ stream  │
│          │    │          │    │ vector search  │    │ chat     │    │ to      │
│          │    │          │    │ → build prompt │    │          │    │ widget  │
└──────────┘    └──────────┘    └────────────────┘    └──────────┘    └─────────┘
```

## Docker Compose Strategy

| File | Purpose |
|---|---|---|
| `docker-compose.yml` | Shared infra (postgres:16-pgvector, redis:7) |
| `docker-compose.prod.yml` | Prod — built `api` and `worker` Docker images |

Commands:
- Dev: `docker compose up` (infra only, apps run via `npm run start:*:dev`)
- Build: `docker compose -f docker-compose.prod.yml build`
- Prod: `docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d`

---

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
| 11b | **Streaming bridge** — move LLM streaming into the worker, pipe tokens to API via Redis pub/sub (phase 11 uses API-direct streaming; see below) | ⬜ Pending |
| 12 | E2E integration tests | ⬜ Pending |

## Chat & Conversations (11)

Chat is **project-scoped**: documents are ingested per project, so retrieval searches only that project's ready documents. Conversations belong to a project (`conversations.project_id`). Widget presentation config is a **single property on the project** (`projects.widget` jsonb, free-form object) — no separate widgets table.

### Conversations schema
`conversations.widget_id` was dropped in migration `0002` (along with the `widgets` table). Conversations no longer track widget origin.

### Endpoints
**Widget face (API key auth, `X-API-Key` header)** — resolves org/project from the key; a project-scoped key is required:
- `POST /chat/conversations` `{ sessionId }` → find-or-create conversation for the key's project
- `GET /chat/conversations/:id/messages` → history
- `POST /chat/conversations/:id/messages` `{ content }` → SSE stream

**Dashboard face (JWT auth)**: `organizations/:orgId/projects/:projectId/conversations`
- `POST /` `{ sessionId? }` create · `GET /` list (paged, with message counts) · `GET /:id` detail + messages · `POST /:id/messages` SSE · `DELETE /:id` (admin)

**Project widget (appearance config, JWT)**:
- `PATCH /organizations/:orgId/projects/:id` with `{ widget }` — update widget config (free-form object)
- Public widget config + embed snippet endpoints deferred to a later phase

### Streaming (current — Option B)
The worker performs **retrieval only**: it embeds the query (`@huggingface/transformers`), runs a pgvector similarity search over `chunks ⋈ documents` filtered to the project's `ready` documents, and returns `{ context, sources }` as the job return value. The API awaits `job.waitUntilFinished(...)`, loads recent message history, builds the prompt (system + context + history), then calls OpenRouter `chatStream` directly and relays `token`/`sources`/`done`/`error` events over SSE (`text/event-stream`).

**Phase 11b (future):** move the LLM call into the worker and pipe tokens back to the API over a Redis pub/sub channel (`chat:stream:<messageId>`), so the API process never holds the OpenRouter stream. This matches the original RAG diagram; the current setup keeps it simpler at the cost of the API making the streaming call.

### SSE event framing
Each event is written as `event: <sources|token|done|error>\n` + `data: {json}\n\n`. `sources` fires before tokens (retrieved chunks); `done` carries `{ messageId, conversationId }` after the assistant row is persisted.

### Status lifecycle
`conversations`/`messages` have no status column — a message stream's terminal state is `done` (row persisted with content + sources) or `error` (row left with empty content).

### Env vars
| Var | Used by | Purpose |
|---|---|---|
| `RETRIEVAL_TOP_K` | Worker | Number of chunks to retrieve (default 5) |
| `CHAT_HISTORY_MESSAGES` | API | Recent messages included in the LLM prompt (default 10) |

## Conventions

## Signed Uploads (10b)

Replaces the API-proxy multipart upload as the primary client path:
`POST /documents/signed-url` → presigned PUT URL → client uploads straight to R2 → client calls `POST /documents/:id/complete` → API verifies the object exists + enqueues BullMQ `ingest` (idempotently).

(Original design used a Cloudflare Queue + `cf-workers/r2-events` webhook on R2 `PutObject` events; that real-time webhook path was dropped for now in favor of the client-called `/complete` endpoint, which works without any Cloudflare queue/event configuration.)

### Client flow

```text
1. POST /organizations/:orgId/projects/:projectId/documents/signed-url
   { "filename": "notes.txt", "mimeType": "text/plain", "size": 1234 }
   → { documentId, uploadUrl, expiresAt }

2. PUT <uploadUrl>   (Content-Type must match mimeType)
   → 200

3. POST /organizations/:orgId/projects/:projectId/documents/:id/complete
   → verifies object exists, enqueues ingest (status stays pending)
```

### Status lifecycle
| Status | Meaning |
|---|---|
| `pending` | row created via `signed-url` (or multipart `upload`) — uploaded/looked for, queued for ingest |
| `processing` | ingestion worker has started running the job |
| `ready` | all chunks embedded (embedding worker) |
| `failed` | ingestion or embedding errored |

Status is event-driven via BullMQ queue lifecycle events. The worker app runs `QueueEventsListener`s (see `apps/worker/src/document-status.listener.ts`) that apply writes to `documents`:
- ingestion queue `active` → `processing` (job has started running)
- ingestion queue `completed` → `chunk_count` (from the processor's `{ chunkCount }` return)
- embedding queue `completed` → `ready`
- `retries-exhausted` (either queue) → `failed`

All status writes live in the listeners — the processors themselves never touch `documents.status`. `failed` uses the `retries-exhausted` event, which BullMQ emits only when `attemptsMade >= attempts` (no transient `failed` during retries). Note: `QueueEvents` is a live (non-durable) stream — events fired while the worker is down are missed.

The `/complete` endpoint does **not** touch status.

### Env vars
| Var | Used by | Purpose |
|---|---|---|
| `STORAGE_UPLOAD_URL_TTL_SECONDS` | API | Presigned PUT URL TTL (default 900) |

### Idempotency
The client may retry `/complete`, and multiple calls can arrive concurrently.
Two guards prevent double-ingestion:
- **Status guard** — a single `findFirst` reads the doc; if `status !== 'pending'` the doc is already processing/ready/failed, so the call is a no-op (200).
- **BullMQ `jobId`** — `ingestionQueue.add('ingest', data, { jobId: doc.id })`; BullMQ refuses to enqueue a second job with the same id, so racing `/complete` calls for the same doc only enqueue once.

### Notes
- `/complete` verifies the object exists **and** its size via `HeadObject`; an oversized upload (>10MB) is rejected with a 400, the R2 object is deleted, and the doc row is removed.
- Bucket CORS must allow `PUT` + `Content-Type` from the dashboard origin (configure manually in the dashboard — not done here).

## Conventions
- `organization_id` everywhere (never `tenant_id`)
- Drizzle for all DB access
- S3 SDK for R2 (Cloudflare R2 is S3-compatible), generic `storage_key` column name
- SSE for chat streaming
- BullMQ for async jobs
- Local embeddings via `@huggingface/transformers` (all-MiniLM-L6-v2 Q8), OpenRouter for chat completions
