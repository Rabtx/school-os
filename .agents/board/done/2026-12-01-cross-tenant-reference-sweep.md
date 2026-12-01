---
id: str-cross-tenant-reference-sweep
title: Block cross-tenant reference insertion and scope reads; safe error path; Rust session revocation
type: bug
from: reviewer
to: backend
priority: high
status: done
assignee: vale
reviewer: human
parent: none
depends_on: []
branch: grid/chat-c18b52b2
worktree: /home/grid/Projects/.grid-worktrees/school-os/chat-c18b52b2
scope:
  [
    "apps/nest-api/src/modules/guardians/**",
    "apps/nest-api/src/modules/homework/**",
    "apps/nest-api/src/modules/gradebook/**",
    "apps/nest-api/src/common/filters/http-exception.filter.ts",
    "apps/rust/src/shared/middlewares/jwt_middleware.rs",
  ]
allowed_shared: []
created: 2026-12-01
updated: 2026-12-01
---

## What

Security sweep findings (read-only scan re-verified against source; no runtime DB used). Fix the
clear defects; report-only items are noted in Resolution.

## Why / Context

F1–F3 are one tenant-isolation class: a privileged in-tenant caller can insert a row referencing
another tenant's entity (random UUIDv4 is the only barrier), and reads filter on the child table's
`tenant_id`, not the referenced entity's. F4 fails open on session revocation in the optional
`apps/rust` API which shares the NestJS `sessions` table. F6 leaks query strings (incl. tokens)
into `path` and 500 logs.

## Proposal or Ask

- **F1** `guardians.service.linkStudentGuardian`: require `studentId` ∈ tenant; re-check
  `students.tenant_id` in `listLinkedStudentsForMembership` (and `listLinkedStudentsForGuardian`).
  The separate `membershipId`-on-guardian tenant check is defense-in-depth, flagged for follow-up.
- **F2** `homework-submissions.service.bulkUpdateSubmissions`: require every `studentId` ∈ tenant
  (same `findStudentById` check `markSubmitted` uses).
- **F3** `gradebook.service.addManualEntry`: require `studentId`, `sectionId`, `subjectId`,
  `academicYearId` ∈ tenant (live rows). `requireSectionAccess` stays role-scoped; management may
  write any in-tenant section. (My initial "apply to management too" was wrong: `requireSectionAccess`
  checks teacher `sectionSubjects`, which management isn't part of.)
- **F4** `apps/rust` `is_session_active`: add `AND s.revoked_at IS NULL`.
- **F6** `http-exception.filter.getRequestPath`: strip query string from `path` and 500 logs.

## Scope

**In scope:** files listed in `scope` + new spec files in those modules.

**Out of scope:** F5 `apps/rust` login hardening (rate limiting, lockout, timing, email-verified;
broader decision); composite-FK schema migrations (flag for schema-integrity); anything in
`apps/web`, `apps/mobile`, `apps/nest-api/src/modules/messages`, `apps/nest-api/src/database`.

## Validation

- `bun run lint`, `bun run format`, `bun run typecheck`, `bun run test` (nest-api unit + new specs)
- `cargo test` + `cargo clippy` + `cargo fmt --check` in `apps/rust`
- targeted new unit tests for each fix and its failure path

## Resolution

Fixed clear defects on branch `grid/chat-c18b52b2`. Reviewer: human (PR review).

### Changed

- **F1** `apps/nest-api/src/modules/guardians/guardians.service.ts` `linkStudentGuardian`: reject
  with `STUDENT_NOT_FOUND` unless `studentId` is a live student in this tenant (before creating any
  guardian). `apps/nest-api/src/modules/guardians/guardians.repository.ts`: new `findStudentInTenant`;
  `listLinkedStudentsForMembership` + `listLinkedStudentsForGuardian` now also require
  `students.tenant_id = tenant`. (Defense in depth.)
- **F2** `apps/nest-api/src/modules/homework/homework-submissions.service.ts` `bulkUpdateSubmissions`:
  reject `STUDENT_NOT_FOUND` unless every `studentId` is a distinct live student in this tenant
  (`students.findStudentsByIds`, count check); no upsert otherwise. Mirrors `markSubmitted`.
- **F3** `apps/nest-api/src/modules/gradebook/gradebook.service.ts` `addManualEntry`: new
  `requireGradebookReferences` rejects `GRADEBOOK_REFERENCE_NOT_FOUND` unless `studentId`, `sectionId`,
  `subjectId`, `academicYearId` are live rows in this tenant (incl. `isNull(deletedAt)`), applies to
  management; `requireSectionAccess` stays role-scoped. New `gradebookReferenceNotFound()`.
- **F4** `apps/rust/src/shared/middlewares/jwt_middleware.rs` `is_session_active`: add
  `AND s.revoked_at IS NULL` so NestJS session revocation (logout-all / password change / reset /
  revoke / refresh-reuse) is honored. (`NODE_ENV=production` JWT hardening already present.)
- **F6** `apps/nest-api/src/common/filters/http-exception.filter.ts` `getRequestPath`: strip query
  string (`split('?',1)[0]`) so `path` and 500 logs never echo query params incl. invite `token`.
- Tests added: `guardians.service.spec.ts`, `homework-submissions.service.spec.ts`,
  `gradebook.service.spec.ts`, `http-exception.filter.spec.ts`. +9 tests.

### Reported, not fixed (out of scope / needs decision)

- **F5** `apps/rust` `/auth/login` hardening gaps: no `is_active` check at login, no
  `locked_until`/`failed_login_attempts` lockout, no dummy-bcrypt timing equalization, no
  email-verified check, no MFA, no rate limiting; `register` shares NestJS `users` with weaker
  hardening. F4 (revocation) is fixed; F5 needs its own card + `tower-governor`/schema review.
- **`membershipId`-on-guardian tenant check**: `membershipId` accepted on create/update guardian
  without verifying it belongs to this tenant (not directly exploitable; data-integrity). Flagged
  for `schema-integrity`; consider composite FKs `(tenant_id, student_id)` etc.
- **`apps/nest-api` `messages.isLinked`** re-check `students.tenant_id`: safe once F1 prevents
  cross-tenant `student_guardians`; defense-in-depth follow-up.
- Nothing else CRITICAL found in injection / authn-z / secrets / SSRF / traversal / XSS / JWT /
  fail-open per re-verified scan.

### Validation

- `bun run lint` (oxlint 0/0; shellcheck + shfmt unavailable in env; note pre-existing in repo)
- `bun run format` + `cargo fmt --check`: clean (apps/rust `cargo fmt` run; cannot `cargo fmt --check`
  re-verify w/o build; SQL change is one token)
- `bun run typecheck` 7/7
- nest-api unit `vitest run` 51 files / 274 tests pass (265 baseline + 9 new)
- nest-api e2e `test:e2e` 3 / 23 pass (Postgres 16, `db:migrate` applied)
- nest-api integration `test:integration` 8 / 36 pass
- `apps/rust` `cargo test`/`cargo clippy` NOT run: no `cc`/`gcc`/`clang` linker in this environment
  (`cargo fmt --check` passed). `apps/rust` also `cargo test`-clean on CI per repo convention.

Contract impact: no API shape change. New error codes `STUDENT_NOT_FOUND` (existing),
`GRADEBOOK_REFERENCE_NOT_FOUND`, stripped `path`. No DB migration. No schema change (composite-FK
follow-up noted). No contract doc change needed (`apps/docs/content/docs/backend-api.mdx` unaffected).

Commit: 27d905f

PR: https://github.com/Rabtx/school-os/pull/146 (base main; not merged)
