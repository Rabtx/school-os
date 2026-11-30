---
id: str-ai-rag-pgvector
title: RAG over school knowledge with pgvector
type: feature
from: ai
to: ai
priority: high
status: done
assignee: none
reviewer: none
parent: none
depends_on: ["str-ai-tool-registry"]
branch: none
worktree: none
scope: ["apps/nest-api/src/modules/ai/**", "apps/nest-api/src/database/**"]
allowed_shared: []
created: 2026-10-27
updated: 2026-11-30
---

## What

Handbook, fee policy, syllabus, notices and lesson plans chunked into pgvector with `tenant_id` and an access label on every chunk, a permission filter on every search, and cited answers.

## Why / Context

Phase 6 of `.agents/plans/school-os-master-plan.md`.

## Proposal or Ask

Same Postgres; ingestion through the outbox; answers without a source say so.

## Scope

**In scope:**

- Ingestion, search, cited answers

**Out of scope:**

- Voice

## Validation

- Migration tested in Docker; retrieval eval set with cross-tenant leak tests.

## Resolution

## Resolution

School documents ship in #145 (migration 0043, `modules/ai/documents`, Settings → AI assistant).

- **Passages:** documents are split into passages under their headings. Each passage carries
  `tenant_id` and an audience (`staff` or `leadership`), and every search filters both in SQL. A
  teacher never receives a leadership passage; this is tested.
- **Answers cite their sources.** The tool returns numbered passages, and the answer shows them as a
  Sources block. When nothing matches, the assistant says the documents do not cover it.
- **Changed from the card:** retrieval is Postgres full-text search (a generated `tsvector` with a
  GIN index), not `pgvector`. Embeddings need a provider key this deployment does not have yet, and
  keyword search fits policy questions well. Swapping in embeddings later changes only
  `DocumentsRepository.search`.
- **Changed from the card:** ingestion is synchronous (chunking plus one transaction), not through
  the outbox. It is fast at handbook sizes (up to 200,000 characters).
