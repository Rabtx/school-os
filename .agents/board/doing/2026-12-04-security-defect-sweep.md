---
id: str-security-defect-sweep-2026-12-04
title: Fix session-revocation bypass, error-path secret leak, and missing in-tenant reference checks
type: bug
from: reviewer
to: backend
priority: high
status: doing
assignee: vale
reviewer: human
parent: none
depends_on: []
branch: grid/chat-fa808635
worktree: /home/grid/Projects/.grid-worktrees/school-os/chat-fa808635
scope:
  - "apps/rust/src/shared/middlewares/jwt_middleware.rs"
  - "apps/nest-api/src/common/filters/http-exception.filter.ts"
  - "apps/nest-api/src/modules/guardians/guardians.service.ts"
  - "apps/nest-api/src/modules/gradebook/gradebook.service.ts"
  - "apps/nest-api/src/common/filters/http-exception.filter.spec.ts"
  - "apps/nest-api/src/modules/guardians/guardians.service.spec.ts"
  - "apps/nest-api/src/modules/gradebook/gradebook.service.spec.ts"
  - ".agents/board/doing/2026-12-04-security-defect-sweep.md"
allowed_shared: []
created: 2026-12-04
updated: 2026-12-04
---

## What

Security inspection sweep. Verified `apps/nest-api`, `apps/rust`, `apps/web`. No critical
issue in `apps/web`. Four concrete defects confirmed against current source, fixed minimally:

1. **apps/rust session revocation bypass.** `is_session_active` in `jwt_middleware.rs` checks
   session exists + unexpired + `users.is_active`, but NOT `sessions.revoked_at IS NULL`. The
   shared `sessions` table has `revoked_at`; Nest revokes sessions by setting it
   (`password_reset`, `password_changed`, `revokeSession`, `revokeAllForUser`), while `apps/rust`
   `logout` deletes. A session revoked by Nest/admin/DB tooling still passes `apps/rust` until
   `expires_at`. Fix: add `AND s.revoked_at IS NULL`.
2. **Error path leaks query string.** `HttpExceptionFilter.getRequestPath` returns
   `request.originalUrl || request.url` unchanged into the error `path` field AND into the 500
   log line. Query strings can carry tokens/codes/email/secrets (magic links, invite, OTP,
   `next`, etc.). Fix: strip `?query` and `#fragment`.
3. **guardians.membershipId inserted without in-tenant check (F1).** `GuardiansService`
   `createGuardian` / `updateGuardian` / `linkStudentGuardian` write `membership_id` FK to
   `memberships.id` without verifying `memberships.tenant_id === tenantId`. Fix: verify
   membership belongs to tenant before write (`MembershipsRepository.findById`).
4. **gradebook entries inserted with unverified in-tenant references (F3).**
   `GradebookService.addManualEntry` upserts `studentId`, `sectionId`, `subjectId`,
   `academicYearId` scoped to `tenantId` without verifying each referenced row is in the same
   tenant; section access check is skipped entirely for management roles. Fix: verify each
   referenced row is in-tenant before insert.

Verified already-correct on this branch (not changed): homework recipients/section-subject
in-tenant checks (F2); auth guards; `guardians.tenantId` filtering; parameterized SQL; no
secrets logged; `apps/web` no server data + safeNextPath; `apps/rust` parameterized SQL + no
other tenant scope.

## Why / Context

Security sweep requested. Findings 1-4 are clear defects on current `main`. Project memory
records the same lessons (verify cross-tenant references in-tenant before insert; apps/rust
session check `revoked_at IS NULL`; strip query string from error path/logs) — not present in
this snapshot.

## Proposal or Ask

Smallest complete change per finding + unit tests. No contract change, no schema change.

## Scope

**In scope:** files listed in `scope`. **Out of scope:** other hardening notes from the sweep
(recorded here as follow-ups, not changed): guardian `membershipId` *active* status; assessment
`applyMarkChange`/`applyApprovedChange` re-check; notices `sectionIds` tenant filter; etc.

## Validation

- `bun run lint`, `bun run format`, `bun run typecheck`, `bun run test` (nest-api targeted vitest).
- Rust: `cargo test` / `cargo clippy` (linker `cc` may be unavailable in this environment).
- `apps/rust` has no Rust unit tests; change is SQL-only. Consider a DB-backed check on the
  shared `sessions` table.

## Resolution

Fixed minimally on `grid/chat-fa808635`. No schema change, no contract change, no drive-by edits.

Changed:
- `apps/rust/src/shared/middlewares/jwt_middleware.rs`: `is_session_active` SQL adds `AND s.revoked_at IS NULL`; doc comment updated. (Rust session revocation honored.)
- `apps/nest-api/src/common/filters/http-exception.filter.ts`: `getRequestPath` strips `?query`/`#fragment` via `stripQueryAndFragment`; applies to both error `path` field and 500 log line.
- `apps/nest-api/src/modules/guardians/guardians.service.ts`: inject `MembershipsRepository`; `assertMembershipInTenant` (400 `MEMBERSHIP_NOT_FOUND`) called in `createGuardian`, `updateGuardian`, `linkStudentGuardian`; skipped when `membershipId` absent.
- `apps/nest-api/src/modules/gradebook/gradebook.service.ts`: `addManualEntry` verifies `studentId` (404 `STUDENT_NOT_FOUND`, non-deleted, in-tenant) and `sectionId`/`subjectId`/`academicYearId` in-tenant via `requireTenantRow` (404 `SECTION_NOT_FOUND`/`SUBJECT_NOT_FOUND`/`ACADEMIC_YEAR_NOT_FOUND`); runs regardless of management-role section-access bypass. `syncFromAssessment` already sourced in-tenant references; unchanged.

Tests added: `apps/nest-api/src/common/filters/http-exception.filter.spec.ts` (4), `apps/nest-api/src/modules/guardians/guardians.service.spec.ts` (5), `apps/nest-api/src/modules/gradebook/gradebook.service.spec.ts` (4).

Validation (this environment; HOME unset + `bun` at `/home/grid/.bun/bin`; `shellcheck`, `shfmt`, `python`, `node`, cargo linker `cc` unavailable):
- `bun run typecheck`: pass 7/7
- `bun run lint` (oxlint incl. nest-api 0 warnings; `@rabtx/ui`,`@school-os/ui`,web,mobile,docs,logger clean): `nest-api` + turbo `8/8` pass; `scripts:lint` then fails `shellcheck: command not found` (environment, not this change)
- `bun run format`: `oxfmt` + `cargo fmt` pass; `shfmt: command not found` (`|| true`, environment)
- nest-api `bun run test` (vitest): **50 files / 278 tests pass**
- repo `bun run test`: apps 6/6 pass + `bash scripts/bash/tests/main.test.sh` pass; then `test:scripts` fails `python: command not found` (environment); `apps/rust` `cargo test` cannot build `linker cc not found` (memory) → script `||` fallback
- `bun run architecture:check`: boundary + kebab-case OK (1560 paths)
- apps/rust `cargo fmt --check`: pass
- NOT RUN: Rust `cargo test`/`cargo clippy` (no linker `cc` in environment); the Rust change is SQL-text-only, `cargo fmt --check` passes. Recommend CI (with linker + DB) run `cargo test` and a DB-backed check that a `sessions` row with `revoked_at` set yields 401. Requires `sessions.revoked_at` column (present in shared schema; no apps/rust-owned migration).

Contract impact: none. Error `path` no longer contains query/fragment (behavior hardening, not a documented contract change). `GET /permissions`-style responses unchanged. Guardian/gradebook endpoints now return 400/404 on cross-tenant references that previously were accepted (hardening; no valid in-tenant caller affected).

Review: pending independent review (PR).

Commit: pending.
