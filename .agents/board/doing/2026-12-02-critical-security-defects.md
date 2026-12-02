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

PR: https://github.com/Rabtx/school-os/pull/147 · commit cb2b8d2 on grid/chat-3ff202bd. Awaiting human review (not merged).

### Changed
- Rust: `apps/rust/src/shared/middlewares/jwt_middleware.rs` (revoked_at IS NULL); `apps/rust/src/modules/auth/auth_service.rs` (/auth/sessions filter); `apps/rust/src/shared/utils/jwt.rs` (no known-secret fallback in prod); `apps/rust/Dockerfile` (NODE_ENV=production).
- Nest: `apps/nest-api/src/modules/guardians/guardians.service.ts`, `guardians.repository.ts`, `apps/nest-api/src/modules/memberships/memberships.service.ts`, `apps/nest-api/src/modules/gradebook/gradebook.{service,repository,module}.ts`, `apps/nest-api/src/modules/homework/homework-submissions.{service,repository}.ts`, `apps/nest-api/src/common/filters/http-exception.filter.ts`.
- Tests: `http-exception.filter.spec.ts`, `guardians.service.spec.ts`, `gradebook.service.spec.ts`, `homework-submissions.service.spec.ts`.

### Validation
- `bun run typecheck`: 7/7 tasks pass.
- `bunx oxlint` apps/nest-api: 0 warnings, 0 errors; `bun run lint` (turbo 8/8) clean except `scripts:lint` shellcheck binary absent (env).
- `oxfmt --check`: clean.
- apps/nest-api `bun run test`: 51 files / 276 tests pass.
- apps/rust `cargo fmt` applied; `cargo check`/`clippy`/`test` BLOCKED (no `cc` linker); edited fn verified via `rustc --edition 2021 --emit=metadata`. No `shellcheck`, `shfmt`, `node` in env.

### Contract impact
None. No DB migration; no API contract change (adds rejections for cross-tenant ids; strips query from error `path`).

### Review
Reviewer: human (requested). Vale self-review; independent review pending.

