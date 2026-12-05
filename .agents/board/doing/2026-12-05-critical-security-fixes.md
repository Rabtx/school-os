---
id: str-2026-12-05-critical-security-fixes
title: Fix critical security defects found in security sweep
type: bug
from: reviewer
to: backend
priority: high
status: doing
assignee: Vale
reviewer: human
parent: none
depends_on: []
branch: grid/chat-9add514e
worktree: /home/grid/Projects/.grid-worktrees/school-os/chat-9add514e
scope:
  - apps/rust/src/shared/middlewares/jwt_middleware.rs
  - apps/nest-api/src/common/filters/http-exception.filter.ts
  - apps/nest-api/src/common/filters/http-exception.filter.spec.ts
  - apps/nest-api/src/modules/guardians/guardians.service.ts
  - apps/nest-api/src/modules/guardians/guardians.repository.ts
  - apps/nest-api/src/modules/guardians/guardians.service.spec.ts
  - apps/nest-api/src/modules/gradebook/gradebook.service.ts
  - apps/nest-api/src/modules/gradebook/gradebook.service.spec.ts
allowed_shared: []
created: 2026-12-05
updated: 2026-12-05
---

## What

Security sweep (reviewer/Vale) found critical defects; fix only the listed items:

1. apps/rust `is_session_active` does not check `sessions.revoked_at IS NULL`, so revoked
   sessions keep access in the Rust service until token expiry.
2. NestJS `HttpExceptionFilter.getRequestPath` returns `originalUrl` including the query string;
   secrets in query strings leak into error responses and error logs. Strip query/fragment.
3. Guardians `createGuardian`/`updateGuardian` accept `membershipId` without verifying the
   membership belongs to the same tenant (cross-tenant reference insert).
4. Guardians `linkStudentGuardian` does not verify the student belongs to the tenant nor that
   the caller may access that student (cross-tenant `student_guardians` insert + read leak via
   `listLinkedStudentsForMembership`, which does not filter `students.tenant_id`).
5. Gradebook `addManualEntry` does not verify `studentId`, `sectionId`, `subjectId`,
   `academicYearId` belong to the tenant before `upsertEntry`.

## Why / Context

Cross-tenant reference inserts and session-revocation bypass are critical authorization/isolation
bugs; query-string leakage exposes secrets in logs and error payloads. Prior work on another base
(PR #149) covered the same patterns; this tree (pre-#149) still has them. Verified against current
source, not assumed.

Note on role conflict: repo reviewer charter is read-only by default; user explicitly instructed
this reviewer to fix clear defects. Changes are confined to the card scope above and are NOT
approved for merge by this agent.

## Proposal or Ask

Minimal in-tenant verification before insert + `revoked_at IS NULL` + strip query string.
Keep contracts unchanged; add unit tests for new guards; no migrations (no schema change).

## Scope

**In scope:** the paths listed above (read broadly; write narrowly).

**Out of scope:** homework module (already verified in-tenant), DB schema/migrations, contract
docs (no API change), other modules, dependency upgrades.

## Validation

- nest-api: `bun run test` (vitest) for new/changed specs; `bun run typecheck`; `bun run lint`.
- rust: `cargo check` / `cargo test` (may be blocked if linker `cc` unavailable in env; report).
- repo root: `bun run lint`, `bun run typecheck`, `bun run format`.
- Contract impact: none (behavior hardening; no API shape change).

## Resolution

Changed:
- apps/rust/src/shared/middlewares/jwt_middleware.rs — `is_session_active` now requires
  `s.revoked_at IS NULL`; revoked sessions no longer accepted. (SQL string only; not compiled in
  this env.)
- apps/nest-api/src/common/filters/http-exception.filter.ts — `getRequestPath` strips query
  string + fragment from `path` in error responses and logs.
- apps/nest-api/src/modules/guardians/guardians.service.ts — `createGuardian`, `updateGuardian`,
  `linkStudentGuardian` verify `membershipId` in-tenant; `linkStudentGuardian` verifies student
  in-tenant + `accessScope.requireStudentAccess`. Injects `MembershipsRepository`.
- apps/nest-api/src/modules/guardians/guardians.repository.ts — new `findStudentInTenant`;
  `listLinkedStudentsForMembership` filters `students.tenant_id`.
- apps/nest-api/src/modules/gradebook/gradebook.service.ts — `addManualEntry` verifies
  `studentId`, `sectionId`, `subjectId`, `academicYearId` in-tenant before `upsertEntry`.
- new tests: http-exception.filter.spec.ts, guardians.service.spec.ts, gradebook.service.spec.ts.

Validation:
- `bun run test` (nest-api): 50 files / 284 tests passed (incl. 19 new).
- `bun run typecheck` (nest-api): passed; repo `bun run typecheck`: 7/7 tasks.
- `bun run lint` (nest-api oxlint): passed; repo turbo lint TS tasks: passed. `scripts:lint`
  (shellcheck) BLOCKED: shellcheck not installed in env.
- `bun run format`: oxfmt applied; shfmt missing (script tolerates).
- `bun run architecture:check` + `bun run naming:check`: passed.
- apps/rust `cargo fmt --check`: passed. `cargo check`/`cargo test` BLOCKED: no `cc` linker in
  env. Change is a string-literal addition.
- `bun install --frozen-lockfile`: ok.

Contract impact: none (no API shape change; hardening only). No migration (schema already has
sessions.revoked_at).

Review: pending independent review (PR opened; not approved/ merged by this agent).

Commit: ae901a5 (fix(security): verify in-tenant refs, honor session revocation, strip query from error paths).
