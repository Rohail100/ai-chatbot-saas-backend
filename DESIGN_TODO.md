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
│   │   │   ├── projects/       # Project CRUD under org
│   │   │   ├── documents/      # Upload to R2, list, delete
│   │   │   ├── chat/           # SSE endpoint, conversation mgmt
│   │   │   └── widgets/        # Widget config & embed snippet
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
│   ├── crypto/                 # bcrypt hashing (Phase 8)
│   │   ├── src/
│   │   │   ├── crypto.service.ts
│   │   │   ├── crypto.module.ts
│   │   │   └── index.ts
│   │   └── tsconfig.lib.json
│   └── common/                 # Shared guards, decorators, DTOs (Phase 8)
│       ├── src/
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
| config | jsonb | billing, branding etc |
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
| config | jsonb | project-level settings |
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

### widgets
| Column | Type | Notes |
|---|---|---|
| id | uuid | PK |
| organization_id | uuid | FK → organizations |
| project_id | uuid | FK → projects |
| config | jsonb | colors, position, title, avatar |
| is_active | boolean | |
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
| widget_id | uuid | FK → widgets |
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
| 8 | **Auth Phase** — `libs/crypto` + `libs/common` (guards/DTOs) + API AuthModule + API UsersModule | ⬜ Pending |
| 9 | API: OrganizationsModule — org CRUD, membership | ⬜ Pending |
| 10 | API: ProjectsModule — project CRUD under org | ⬜ Pending |
| 11 | API: WidgetsModule | ⬜ Pending |
| 12 | API: DocumentsModule | ⬜ Pending |
| 13 | Worker: IngestionProcessor | ⬜ Pending |
| 14 | Worker: EmbeddingProcessor | ⬜ Pending |
| 15 | API: ChatModule (SSE) | ⬜ Pending |
| 16 | Worker: RetrievalProcessor | ⬜ Pending |
| 17 | E2E integration tests | ⬜ Pending |

## Conventions
- `organization_id` everywhere (never `tenant_id`)
- Drizzle for all DB access
- S3 SDK for R2 (Cloudflare R2 is S3-compatible), generic `storage_key` column name
- SSE for chat streaming
- BullMQ for async jobs
- Local embeddings via `@huggingface/transformers` (all-MiniLM-L6-v2 Q8), OpenRouter for chat completions
