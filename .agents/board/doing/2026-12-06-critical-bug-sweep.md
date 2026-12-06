---
id: str-critical-bug-sweep
title: Fix revoked-session auth, query-string leak, cross-tenant refs in guardians/gradebook
type: bug
from: reviewer
to: backend
priority: high
status: doing
assignee: vale
reviewer: human
parent: none
depends_on: []
branch: grid/chat-b08c8fe2
worktree: /home/grid/Projects/.grid-worktrees/school-os/chat-b08c8fe2
scope: ["apps/rust/src/shared/middlewares/jwt_middleware.rs", "apps/nest-api/src/common/filters/http-exception.filter.ts", "apps/nest-api/src/modules/guardians/**", "apps/nest-api/src/modules/memberships/memberships.service.ts", "apps/nest-api/src/modules/gradebook/**"]
allowed_shared: []
created: 2026-12-06
updated: 2026-12-06
---

## What

Fix four verified critical defects found on inspection:

1. **Revoked sessions still accepted (Rust):** `is_session_active` in `apps/rust` checks session
   existence/expiry/user `is_active` but not `sessions.revoked_at IS NULL`, so revoked sessions
   keep working until expiry. Nest checks `revokedAt === null`.
2. **Query string leaked in error path/logs:** `HttpExceptionFilter.getRequestPath` returns
   `originalUrl`/`url` verbatim, including `?query`, into logs and the `path` field.
3. **Cross-tenant `membershipId` on guardians:** `createGuardian`/`updateGuardian` and the nested
   guardian in `linkStudentGuardian` accept a `membershipId` not verified in-tenant.
4. **Cross-tenant student link on guardians:** `linkStudentGuardian` inserts `studentId` without
   verifying the student belongs to the tenant; `listLinkedStudentsForMembership` does not filter
   `students.tenantId`, enabling cross-tenant PII exposure via `guardians/me/children`.
5. **Cross-tenant refs in gradebook `addManualEntry`:** `studentId`/`sectionId`/`academicYearId`/
   `subjectId` inserted without in-tenant verification; combined with `upsertEntry` `ON CONFLICT`
   key `(studentId, sectionId, term, subjectId)` lacking `tenantId`, a caller can overwrite another
   tenant's gradebook row.

## Why / Context

Security review on this branch. FKs are single-column (no composite tenant FK), so application-level
in-tenant verification before insert is the guard. Everything else (permissions, JWT/session checks
in Nest, tenant filtering in reads) is in place and untouched.

## Proposal or Ask

Minimal fixes; add `MembershipsService.requireMembershipInTenant`; verify refs in-tenant;
add `s.revoked_at IS NULL`; strip `?query`. Tests per changed behavior.

## Scope

**In scope:** listed `scope` paths; new/updated specs under touched modules.

**Out of scope:** `sourceId` provenance, `ON CONFLICT` schema change, homework (verified already
covered), other audit findings.

## Validation

- `bun run lint`, `bun run format`, `bun run typecheck`, `bun run test` (nest-api)
- `cargo check`/`clippy` + `cargo fmt` for apps/rust (linker `cc` unavailable; `cargo test` cannot link)
- targeted vitest for guardians, gradebook, http-exception filter

## Resolution

All four defects fixed (revoked-session auth, query-string leak, cross-tenant refs in
guardians/gradebook). Root-cause fixes; no API shape changes; no DB migration (read-only column).

Changed:
- apps/rust/src/shared/middlewares/jwt_middleware.rs — `AND s.revoked_at IS NULL`.
- apps/nest-api/src/common/filters/http-exception.filter.ts — strip `?query` from `path`/logs.
- apps/nest-api/src/modules/memberships/memberships.service.ts — new `requireMembershipInTenant`;
  `addRole` reuses it.
- apps/nest-api/src/modules/guardians/guardians.service.ts — verify `membershipId` (create/update/
  nested-link) in-tenant; verify `studentId` in-tenant before linking.
- apps/nest-api/src/modules/guardians/guardians.repository.ts — `studentExistsInTenant`;
  `eq(students.tenantId, tenantId)` on `listLinkedStudentsForMembership`/`...ForGuardian`.
- apps/nest-api/src/modules/gradebook/gradebook.service.ts — `assertManualEntryReferencesInTenant`.
- apps/nest-api/src/modules/gradebook/gradebook.repository.ts — `findSectionInTenant`/
  `findSubjectInTenant`/`findAcademicYearInTenant`.
- New specs: http-exception.filter.spec.ts, guardians.service.spec.ts, gradebook.service.spec.ts;
  +cases in memberships.service.spec.ts.

Validation:
- `bun run typecheck` (nest-api `tsc --noEmit`, 7/7 turbo): pass
- `bun --cwd=apps/nest-api run test`: 50 files / 278 tests pass
- `bun --cwd=apps/nest-api run lint` (oxlint): pass; `bun run lint` TS tasks pass
- `bun run format` (oxfmt): clean; `cargo fmt --check`: pass
- `bun run architecture:check`: pass
- `bun run lint` shellcheck + `bunx`/`cargo clippy` + `cargo test`: NOT RUN — `shellcheck`, `shfmt`,
  and C linker `cc` unavailable in this environment (Rust change is a single SQL predicate; sqlx
  runtime query, `revoked_at` column confirmed in `sessions` schema).

Contract impact: none (no contract/doc change; error `path` no longer includes query string).
Review: requested on PR.
Commit: see this branch/PR (self-referential hash cannot be embedded in its own commit).
