# AI Chat Widget SaaS

Multi-tenant AI Chat Widget SaaS. Organizations embed a chat widget on their websites that answers questions based on their uploaded documents (RAG). Built with NestJS monorepo, Drizzle ORM, PostgreSQL + pgvector, BullMQ, OpenRouter.ai, and Cloudflare R2.

Roadmap and phase tracking live in [DESIGN_TODO.md](./DESIGN_TODO.md).

## Quick Start

```bash
npm install
npm run start:api:dev    # API on :3000
npm run start:worker:dev # BullMQ worker
```

## Commands

| Command | Description |
|---|---|
| `npm run build api` | Build API app |
| `npm run build worker` | Build Worker app |
| `npm run start:api:dev` | API watch mode |
| `npm run start:worker:dev` | Worker watch mode |
| `npm run test` | Unit tests |
| `npm run test:e2e:api` | API e2e tests |
| `npm run test:e2e:worker` | Worker e2e tests |

## Project Structure

```
apps/
├── api/                    # HTTP API (NestJS)
│   └── src/
│       ├── main.ts
│       ├── app.module.ts
│       ├── auth/           # JWT + API key auth
│       ├── users/          # User CRUD (global)
│       ├── organizations/  # Org CRUD, membership
│       ├── projects/       # Project CRUD under org (incl. widget config)
│       ├── documents/      # Signed uploads, list, delete
│       ├── conversations/  # Dashboard-face conversation mgmt
│       ├── chat/           # SSE endpoint, widget-face conversation mgmt
│       ├── widget/          # Public widget config + inline embed.js/widget.html
└── worker/                 # BullMQ worker (NestJS, no HTTP)
    └── src/
        ├── main.ts
        ├── app.module.ts
        ├── ingestion.processor.ts
        ├── embedding.processor.ts
        ├── retrieval.processor.ts
        └── document-status.listener.ts
libs/
├── database/               # Drizzle schemas + client (@app/database); shared queries (countReadyDocuments)
├── queue/                  # BullMQ config + job types (@app/queue)
├── ai/                     # Local embeddings + OpenRouter chat (@app/ai)
│   └── src/                #   llm.service.ts, embedding.service.ts, chat.types.ts
├── storage/                # R2 client (@app/storage)
├── config/                 # @nestjs/config, env validation (@app/config); per-app validation (API vs Worker)
└── common/                 # CryptoService, guards, decorators, DTOs (@app/common)
```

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

## Multi-Tenancy

Users ↔ Organizations (M:N via `organization_users`). Organizations have Projects. All scoped entities carry `organization_id` + `project_id`. Project-scoped API keys (`api_keys.project_id` NOT NULL, cascade on project delete) resolve org/project for the widget face.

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
| project_id | uuid | FK → projects (NOT NULL — project-scoped, cascade on project delete) |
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

## Chat & Conversations

Chat is **project-scoped**: documents are ingested per project, so retrieval searches only that project's ready documents. Conversations belong to a project (`conversations.project_id`). Widget presentation config is a **single property on the project** (`projects.widget` jsonb, free-form object) — no separate widgets table, and conversations do not track widget origin.

### Endpoints
**Widget face (API key auth, `X-API-Key` header)** — resolves org/project from the key; a project-scoped key is required:
- `POST /chat/conversations` `{ sessionId }` → find-or-create conversation for the key's project
- `GET /chat/conversations/:id/messages` → history
- `POST /chat/conversations/:id/messages` `{ content }` → SSE stream

**Dashboard face (JWT auth)**: `organizations/:orgId/projects/:projectId/conversations`
- `POST /` `{ sessionId? }` create · `GET /` list (paged, with message counts) · `GET /:id` detail + messages · `POST /:id/messages` SSE · `DELETE /:id` (admin)

Both message-SSE endpoints share `ChatService.streamMessage`, which guards on the project's ready-document count: if the project has **zero `ready` documents**, it yields a single `error` SSE event (no `sources`/`token`/`done`) and returns without persisting anything — the count is read via `countReadyDocuments` (`libs/database`).

**Project widget (appearance config, JWT)**:
- `PATCH /organizations/:orgId/projects/:id` with `{ widget }` — replaces `projects.widget` wholesale; any falsy value (`''`, `null`, …) in the object is rejected with a 400
- `projects.widget` stores a **complete** config: `DEFAULT_WIDGET_CONFIG` (title, subtitle, primaryColor, position, launcherText, placeholder, size) is applied as the column default at schema level (`libs/database/src/schema/widget-config.ts`) and set on project create — no merge at read time

**Widget embed** — served by the API app; `embed.js` + `widget.html` are inlined as `EMBED_JS`/`WIDGET_HTML` in `apps/api/src/widget/widget-assets.ts` (no static assets / nest-cli assets config):
- `GET /widget/config` → JSON `{ projectId, name, widget }` — requires `X-API-Key` header (project-scoped key resolves the project); the stored `projects.widget` jsonb returned as-is (defaults are applied at write time); 401 without a valid key
- `GET /widget/embed.js` → the third-party snippet script (`text/javascript`); reads the project API key from `data-key`, fetches config via `X-API-Key`, renders a floating launcher, and injects the widget iframe
- `GET /widget` → the widget chat UI (`text/html`) loaded inside the iframe; receives config + API key via `postMessage`, manages `sessionId` in `localStorage` (keyed by hash of the API key), and calls the widget-face chat endpoints

Embed usage: `<script src="https://<api>/widget/embed.js" data-key="<projectApiKey>"></script>`. The embed script fetches config and creates the launcher + iframe. On load the iframe `postMessage`s `{ type: 'WIDGET_READY' }` to the host; the host replies with `{ type: 'WIDGET_INIT', config, apiKey }`; the iframe applies the theme and starts the chat. SSE is consumed via `fetch` + `ReadableStream` (EventSource cannot send the `X-API-Key` header). The iframe `postMessage`s `{ type: 'WIDGET_CLOSE' }` back to the host to close the panel.

### Streaming (current — Option B)
The worker performs **retrieval only**: it embeds the query (`@huggingface/transformers`), runs a pgvector similarity search over `chunks ⋈ documents` filtered to the project's `ready` documents, and returns `{ context, sources }` as the job return value. The API awaits `job.waitUntilFinished(...)`, loads recent message history, builds the prompt (system + context + history), then calls OpenRouter `chatStream` directly and relays `token`/`sources`/`done`/`error` events over SSE (`text/event-stream`).

OpenRouter is consumed as a hosted HTTP endpoint (not local inference), so the API streams the LLM response directly — there is no streaming bridge planned.

### SSE event framing
Each event is written as `event: <sources|token|done|error>\n` + `data: {json}\n\n`. `sources` fires before tokens (retrieved chunks); `done` carries `{ messageId, conversationId }` after the assistant row is persisted.

### Status lifecycle
`conversations`/`messages` have no status column — a message stream's terminal state is `done` (row persisted with content + sources) or `error`. An `error` can arrive as the first and only event when the project has zero `ready` documents (`streamMessage` guard) — nothing is persisted in that case. For a retrieval/LLM failure mid-stream, the assistant row is left with empty content.

### Env vars
| Var | Used by | Purpose |
|---|---|---|
| `RETRIEVAL_TOP_K` | Worker | Number of chunks to retrieve (default 5) |
| `CHAT_HISTORY_MESSAGES` | API | Recent messages included in the LLM prompt (default 10) |
| `EMBEDDING_BATCH_SIZE` | Worker | Chunks embedded per `@huggingface/transformers` batch (default 1) |

## Signed Uploads

Replaces the API-proxy multipart upload as the primary client path:
`POST /documents/signed-url` → presigned PUT URL → client uploads straight to R2 → client calls `POST /documents/:id/complete` → API verifies the object exists + enqueues BullMQ `ingest` (idempotently).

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

### Project updates streaming (SSE + Redis pub/sub)

Dashboard UI subscribes to per-project updates via `GET /organizations/:orgId/projects/:projectId/events` (JWT). The stream is a **project channel** (`PUBLISH project:<projectId>`) — pubSub messages are `{ event, data }` envelopes that the API relays verbatim as SSE frames, so any future project event (chat, widget config, …) can be added without stream changes. The worker **publishes** each document status transition (`{ event: 'document-status', data: { documentId, status, chunkCount?, readyDocumentCount } }`) from the same listeners that write the DB. `readyDocumentCount` is computed with a count query on `ready`/`failed` transitions (terminal — includes future rechunking) and is `null` for other statuses like `processing`. Document deletion is API-side: `DocumentsService.remove()` republishes a `ready-doc-count` event with the post-delete count so the count stays authoritative without frontend bookkeeping.

- The endpoint first emits `event: ready-doc-count` (`{ count }`) — the current number of `ready` documents for the project — immediately on connect, then subscribes. Each `document-status` event carries the authoritative `readyDocumentCount` in its payload (computed by the worker listener), so clients always have an up-to-date ready-document count without +/- bookkeeping.
- Streams are non-durable (like `QueueEvents`) — transitions that occur before the client connects are missed; the initial `ready-doc-count` is the authoritative snapshot at connect time.
- The stream stays open until the client disconnects; the API aborts it via `AbortSignal` on response `close`.
- Shared plumbing lives in `@app/common`: `RedisPubSubService` (generic `publish`/`subscribe` over `REDIS_URL`) + generic channel helper `pubSubChannel(namespace, id)` + `sse.util` (`initSse`/`writeSse`/`relaySse`).
- No new env vars — reuses `REDIS_URL`.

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

## Docker Compose

| File | Purpose |
|---|---|
| `docker-compose.yml` | Shared infra (postgres:16-pgvector, redis:7) |
| `docker-compose.prod.yml` | Prod — built `api` and `worker` Docker images |

The `api`/`worker` images build on `node:24.11.1-slim` (Debian-based, not Alpine) — required for the native bindings used by `@huggingface/transformers`.

Commands:
- Dev: `docker compose up` (infra only, apps run via `npm run start:*:dev`)
- Build: `docker compose -f docker-compose.prod.yml build`
- Prod: `docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d`

## Conventions

- All DB tables use `organization_id` for multi-tenancy (never `tenant_id`)
- Drizzle for all DB access, TypeScript-native
- Cloudflare R2 via S3 SDK (`@aws-sdk/client-s3`), generic `storage_key` column name
- SSE for chat streaming
- BullMQ for async RAG jobs
- OpenRouter.ai for embeddings + chat
- `@app/*` path aliases for all libraries
- TypeScript 6.0, `moduleResolution: nodenext`

## Phase Flow

Phases are tracked in `DESIGN_TODO.md`. Each phase produces code for review + commit before moving to the next.
