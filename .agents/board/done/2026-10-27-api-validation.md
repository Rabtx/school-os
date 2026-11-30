---
id: str-api-validation
title: Validate every query parameter and tighten management checks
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

Some controllers parse query strings by hand, tenant creation has no rate limit or per-user cap, and a few repository lookups are not tenant-scoped.

## Why / Context

S-14, S-20, S-29, S-32, S-36, S-38, S-39, S-49, S-50, S-52, S-54, S-56, S-58; arch #4 and #5.

## Proposal or Ask

Zod schemas for every query DTO, a rate limit and cap on tenant creation, tenant-scoped repository lookups. Done when the listed findings are fixed or closed with a reason.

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

- **S-49** `MembershipsRepository.findActiveByIdAndTenant` is the tenant-scoped lookup; the academic
  teacher check uses it. `findActiveById` is documented as only for resolving a signed session.
- **S-39** closed, documented in `members.service.ts`: managing members needs a primary management
  role as well as the permission, on purpose. A vice principal with the permission can read the list
  but not change roles.
- **S-50** closed by design: one person, one login, many schools, so `users.email` stays globally
  unique; invites look the user up by email and add a membership.
- **S-32** moved to the AI cards: the assistant work replaces the stub and caps model replies there.
- **S-14**, **S-20**, **S-29**, **S-36**, **S-38**, **S-52**, **S-54**, **S-56**, **S-58**: fixed
  earlier (see `triage.md`).
- **arch #4** fixed earlier: no controller parses query strings by hand; list paging uses the shared
  Zod `pageQueryShape`.
- **arch #5** closed: the global pipe only parses DTO classes that carry a schema, and method pipes
  parse with the same strict schemas, so a second parse is a no-op.

**Validation:** as `str-query-performance`.
