---
id: str-critical-security-defects
title: Fix critical cross-tenant, session-revocation, JWT-secret, and error-logging defects
type: bug
from: reviewer
to: all
priority: high
status: doing
assignee: Vale (reviewer/security)
reviewer: human
parent: none
depends_on: []
branch: grid/chat-3ff202bd
worktree: /home/grid/Projects/.grid-worktrees/school-os/chat-3ff202bd
scope:
  - apps/rust/src/shared/middlewares/jwt_middleware.rs
  - apps/rust/src/modules/auth/auth_service.rs
  - apps/rust/src/shared/utils/jwt.rs
  - apps/rust/Dockerfile
  - apps/nest-api/src/modules/guardians/guardians.service.ts
  - apps/nest-api/src/modules/guardians/guardians.repository.ts
  - apps/nest-api/src/modules/memberships/memberships.service.ts
  - apps/nest-api/src/modules/gradebook/gradebook.service.ts
  - apps/nest-api/src/modules/gradebook/gradebook.module.ts
  - apps/nest-api/src/modules/gradebook/gradebook.repository.ts
  - apps/nest-api/src/modules/homework/homework-submissions.service.ts
  - apps/nest-api/src/modules/homework/homework-submissions.repository.ts
  - apps/nest-api/src/common/filters/http-exception.filter.ts
  - .agents/board/doing/2026-12-02-critical-security-defects.md
allowed_shared: []
created: 2026-12-02
updated: 2026-12-02
---

## What

Inspect the monorepo for critical bugs and fix clear defects found by read-only security review.
Findings verified by reading source (no runtime DB required).

## Why / Context

Security review surfaced critical issues; project memory notes prior sweeps must be re-verified.

## Proposal or Ask

Smallest complete fix per defect; no unrelated changes. Definition of done: fixes land,
relevant tests run (honest about environment gaps), lint/format/typecheck run, PR opened.

## Scope

**In scope:** paths listed in `scope`. Fixes are verified cross-tenant / revocation /
secret / log-injection defects.

**Out of scope:** DB schema migration for gradebook unique key (app-layer tenant scoping +
underlying UUID keys make cross-tenant conflict unreachable once in-tenant verification added);
non-critical hardening notes (documented in PR).

## Validation

- `bun run lint`, `bun run format`, `bun run typecheck` (repo root, shellcheck unavailable in env)
- `bun run test` for apps/nest-api (+ targeted vitest); apps/rust `cargo check`/`cargo test`
  BLOCKED in env (no `cc` linker); `cargo fmt` checked.

## Resolution

(filled on close)
