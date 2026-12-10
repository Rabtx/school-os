---
id: str-security-critical-sweep
title: Fix cross-tenant references, session revocation and error query leaks
type: bug
from: reviewer
to: backend
priority: high
status: doing
assignee: vale
reviewer: pending-pr-review
parent: none
depends_on: []
branch: grid/chat-a5b140b1
worktree: /home/grid/Projects/.grid-worktrees/school-os/chat-a5b140b1
scope:
  - "bun.lock"
  - "apps/nest-api/src/common/filters/http-exception.filter.ts"
  - "apps/nest-api/src/database/migrations/0043_gradebook_tenant_conflict.sql"
  - "apps/nest-api/src/database/migrations/meta/_journal.json"
  - "apps/nest-api/src/database/schema/gradebook.schema.ts"
  - "apps/nest-api/src/modules/gradebook/gradebook.module.ts"
  - "apps/nest-api/src/modules/gradebook/gradebook.repository.ts"
  - "apps/nest-api/src/modules/gradebook/gradebook.service.ts"
  - "apps/nest-api/src/modules/guardians/guardians.repository.ts"
  - "apps/nest-api/src/modules/guardians/guardians.service.ts"
  - "apps/rust/src/shared/middlewares/jwt_middleware.rs"
  - "apps/nest-api/src/common/filters/http-exception.filter.spec.ts"
  - "apps/nest-api/src/modules/gradebook/gradebook.service.spec.ts"
  - "apps/nest-api/src/modules/guardians/guardians.service.spec.ts"
allowed_shared: []
created: 2026-12-10
updated: 2026-12-10
---

## What

Fix clear security defects found in the current tree: query/fragment data in error paths, revoked
Rust sessions, unchecked cross-tenant guardian references, unchecked gradebook references and a
non-tenant-scoped gradebook conflict key.

## Scope

**In scope:** listed files.

**Out of scope:** other audit findings, cross-major upgrades, unrelated cleanup.

## Validation

- nest-api unit: 280 passed.
- nest-api e2e: 23 passed.
- Typecheck: 7/7.
- Architecture checks: passed.
- TS lint: passed; repo `bun run lint` blocked by missing `shellcheck`.
- Rust `cargo fmt --check`: passed; `cargo check`/tests blocked (no C linker); SQL `PREPARE` + migration + `ON CONFLICT` checks passed on Postgres.
- Full fresh-chain integration/e2e DB checks: environmental Postgres `plpgsql.so` failure; 36 tests passed before cleanup failures on 5 files; my migration applied separately on Postgres.
- `bun audit fix` + `bun audit`: 9 vulnerabilities fixed; remaining 9 moderate + 1 low. Full TS test tasks passed; repo `bun run test` blocked by missing `python`; script bash tests passed. Full typecheck passed; docs build passed.

## Resolution

Code and regression tests added. In-range security updates for cross-spawn, DOMPurify, node-forge,
terser and ws. PR #155 opened for independent review; no unrelated findings changed.

Commit: 8f53b46
PR: https://github.com/Rabtx/school-os/pull/155
