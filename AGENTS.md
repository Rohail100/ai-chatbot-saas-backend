# AI Chat Widget SaaS

See [DESIGN_TODO.md](./DESIGN_TODO.md) for the full design, schema, and phase tracking.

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
apps/api/       — HTTP API (NestJS)
apps/worker/   — BullMQ worker (NestJS, no HTTP)
libs/database/ — Drizzle schemas + client (@app/database)
libs/queue/    — BullMQ config + job types (@app/queue)
libs/ai/       — OpenRouter client (@app/ai)
libs/storage/  — R2 client (@app/storage)
libs/common/   — Guards, decorators, DTOs (@app/common)
```

## Conventions

- All DB tables use `organization_id` for multi-tenancy (never `tenant_id`)
- Drizzle for all DB access, TypeScript-native
- Cloudflare R2 via S3 SDK (`@aws-sdk/client-s3`)
- SSE for chat streaming
- BullMQ for async RAG jobs
- OpenRouter.ai for embeddings + chat
- `@app/*` path aliases for all libraries
- TypeScript 6.0, `moduleResolution: nodenext`

## Multi-Tenancy

Users ↔ Organizations (M:N via `organization_users`). Organizations have Projects. All scoped entities carry `organization_id` + `project_id`.

## Phase Flow

Phases are tracked in `DESIGN_TODO.md`. Each phase produces code for review + commit before moving to the next.
