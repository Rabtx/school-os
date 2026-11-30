---
id: str-query-performance
title: Remove N+1 queries and add pagination to list endpoints
type: chore
from: reviewer
to: backend
priority: normal
status: done
assignee: none
reviewer: none
parent: none
depends_on: []
branch: none
worktree: none
scope: ["apps/nest-api/src/modules/**"]
allowed_shared: []
created: 2026-10-27
updated: 2026-11-30
---

## What

Several services query once per row (homework applicability, teacher listing, attendance marking) and list endpoints return everything.

## Why / Context

S-21, S-22, S-23, S-30, S-34, S-37, S-44. Morning gate attendance is the peak load (Phase 9 load tests).

## Proposal or Ask

Batch the per-row queries, add cursor pagination to list endpoints with web callers updated, fix timetable countEntries. Done when the listed findings are fixed with tests.

## Scope

**In scope:**

- `apps/nest-api/src/modules/**`

**Out of scope:**

- Findings already fixed (see `.agents/plans/audits/triage.md`).

## Validation

- `bun run lint`, `bun run typecheck`, `bun run test`; e2e for touched web flows.
- Migrations applied to a fresh database and to the previous schema in Docker, where schema changes.

## Resolution

Each finding, fixed or closed:

- **S-21** homework for families: one query for the children's active sections, then one page of
  non-draft homework in those sections (`listForSections`), then one recipients lookup for the page
  (`listRecipientsByHomework`). It used to load every homework in the school and ask about each.
- **S-22** teacher directory: homeroom and subject counts come from two grouped queries
  (`countTeachingLoad`) instead of two queries per teacher.
- **S-23**, **S-34**: fixed earlier (see `triage.md`).
- **S-30** pagination: homework and assessments lists take `limit` (default 50, max 200) and
  `offset` (`common/validation/page-query.schema.ts`) and return `nextOffset`. Their recipient counts
  are batched too (`countActiveStudentsBySection`, `countRecipientsByAssessment`). The web hooks use
  `useInfiniteQuery` with 100-row pages; the Homework and Tests pages show "Load older" when more
  exist. Staff, members and students stay unpaged: they are bounded by the size of one school, the
  web needs whole rosters for pickers, and Phase 9 load tests will say if that changes.
- **S-37**, **S-44** permission cache: role permissions only change through migrations and seeds, so
  the 5 s TTL is now a 10 min backstop and the service documents that a runtime writer must call
  `refreshCache()`.

**Validation:** nest-api unit 265/265, e2e 17/17, integration 36/36 on a fresh database; web unit
29/29; signed-in browser suite 9/9, including new checks that the paged Homework and Tests lists
load. Lint and both typechecks pass.
