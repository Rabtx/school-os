---
id: str-security-critical-bug-sweep
title: Fix critical security defects found in inspection sweep
type: bug
from: reviewer
to: backend
priority: high
status: doing
assignee: vale
reviewer: none
parent: none
depends_on: []
branch: grid/chat-2cd66197
worktree: /home/grid/Projects/.grid-worktrees/school-os/chat-2cd66197
scope:
  - apps/nest-api/src/common/filters/http-exception.filter.ts
  - apps/nest-api/src/modules/guardians/guardians.service.ts
  - apps/nest-api/src/modules/guardians/guardians.repository.ts
  - apps/nest-api/src/modules/gradebook/gradebook.service.ts
  - apps/nest-api/src/modules/gradebook/gradebook.repository.ts
  - apps/nest-api/src/database/schema/gradebook.schema.ts
  - apps/nest-api/src/database/migrations/0043_gradebook_tenant_unique.sql
  - apps/nest-api/src/database/migrations/meta/_journal.json
  - apps/rust/src/shared/middlewares/jwt_middleware.rs
  - specs under the touched modules
allowed_shared: []
created: 2026-12-09
updated: 2026-12-09
---

## What

Fix the clearest critical defects found in a full inspection sweep, verified against current code:

- **Guardians cross-tenant injection** `guardians.service.ts` `createGuardian` / `updateGuardian`
  accept a `membershipId` that is not verified to belong to the tenant; `linkStudentGuardian`
  inserts `student_guardians` rows without verifying `studentId` is a student in the tenant.
  Single-column FKs do not stop cross-tenant references. `GuardiansRepository.listLinkedStudentsForMembership`
  (+ `listLinkedStudentsForGuardian`, `listStudentGuardians`) reads back across tenant lines, leaking
  student data into `getMyChildren`, `AccessScopeService.canAccessStudent`, `listAccessibleStudentIds`.
- **Gradebook cross-tenant injection + conflict key** `gradebook.service.ts` `addManualEntry`
  verifies section access but never checks `studentId`, `sectionId`, `academicYearId`, `subjectId`
  are in-tenant; `GradebookRepository.upsertEntry` `onConflictDoUpdate` targets
  `(studentId, sectionId, term, subjectId)` on a unique index that is not tenant-scoped, so a
  cross-tenant insert can collide with and overwrite another tenant's gradebook row.
- **Error filter query leakage** `HttpExceptionFilter.getRequestPath` returns `originalUrl`/`url`
  including query string/fragment; error responses and logs echo tokens, codes, emails. Strip
  `?query` and `#fragment`.
- **Rust session check** `apps/rust` `is_session_active` checks `expires_at` + `users.is_active`
  but not `sessions.revoked_at IS NULL`; revoked sessions keep working until expiry. Nest checks
  `revokedAt === null`; `sessions.revoked_at` exists; Nest logout revocation does not delete rows.

## Why / Context

School OS is multi-tenant. Verified against current source on this branch; previous sweeps on
other branches covered related findings but this checkout lacks the fixes. Findings cross-checked
against `.agents/plans/audits/`. Memory notes record matching fixes on other session branches.

## Proposal or Ask

- Guardians: verify `membershipId` (create + update + create-inside-link) and `studentId`
  (`linkStudentGuardian`) are in-tenant before insert/update; not-found errors, no cross-tenant
  oracle beyond existing conventions. Harden repository reads to require `tenant_id` match on
  both sides.
- Gradebook: verify `studentId`, `sectionId`, `academicYearId`, `subjectId` in-tenant in
  `addManualEntry`; scope uniqueness + `onConflictDoUpdate` on `(tenantId, studentId, sectionId, term, subjectId)`
  with migration `0043_gradebook_tenant_unique.sql`.
- `getRequestPath`: return path portion only (strip `?` query + `#` fragment).
- Rust: add `AND s.revoked_at IS NULL` to `is_session_active`. (Cargo unavailable in this
  environment; verify in CI.)

Done when each fix lands with tests where the environment supports them, lint/typecheck/tests
pass, repo `lint`/`format`/`typecheck` run, changed files match scope, and findings + validation
are recorded here.

## Scope

**In scope:**

- `apps/nest-api/src/common/filters/http-exception.filter.ts` + new spec
- `apps/nest-api/src/modules/guardians/*` + new spec
- `apps/nest-api/src/modules/gradebook/*` + spec
- `apps/nest-api/src/database/schema/gradebook.schema.ts`
- `apps/nest-api/src/database/migrations/0043_gradebook_tenant_unique.sql`
- `apps/nest-api/src/database/migrations/meta/_journal.json`
- `apps/rust/src/shared/middlewares/jwt_middleware.rs`

**Out of scope:**

- Composite cross-tenant FKs on `student_guardians` / `gradebook_entries` (documented DB
  limitation; app-level checks added instead)
- Findings verified already fixed on this checkout: homework F2 recipients, gradebook
  `syncFromAssessment`, assessments recipients, TenantGuard fail-closed, Nest session
  `revokedAt`, CSRF, JWT iss/aud
- Other audit findings (auth-session-hardening, query-performance, web-server-auth, ...)

## Validation

- `bun run lint`, `bun run format`, `bun run typecheck`
- `bun --cwd=apps/nest-api run test`
- `bun --cwd=apps/nest-api run test:integration` / `test:e2e` if a test DB is reachable
- Migration applied to a scratch Postgres database
- `cargo test` for apps/rust if cargo available (check)
- secret scan / `git diff` review; no credentials committed

## Resolution

**Changed:**

- `apps/nest-api/src/modules/guardians/guardians.service.ts` — verify `membershipId`
  (create/update/create-inside-link) and `studentId` (link) are in-tenant; `linkStudentGuardian`
  also calls `accessScope.requireStudentAccess`; `MEMBERSHIP_NOT_FOUND` / `STUDENT_NOT_FOUND`.
- `apps/nest-api/src/modules/guardians/guardians.repository.ts` — `isStudentInTenant`; repository
  reads require `tenant_id` match on `guardians`, `student_guardians`, `students` both sides.
- `apps/nest-api/src/modules/gradebook/gradebook.service.ts` — `addManualEntry` verifies
  `studentId`, `sectionId`, `academicYearId`, `subjectId` in-tenant (also for management callers).
- `apps/nest-api/src/modules/gradebook/gradebook.repository.ts` + schema + migration
  `0043_gradebook_tenant_unique.sql` (+ journal) — uniqueness + `onConflictDoUpdate` key is
  `(tenantId, studentId, sectionId, term, subjectId)`; drop old global unique index.
- `apps/nest-api/src/modules/gradebook/gradebook.module.ts` — import `AcademicModule`.
- `apps/nest-api/src/common/filters/http-exception.filter.ts` — `getRequestPath` strips `?query`
  + `#fragment`; error `path` + logs no longer echo secrets. New unit spec.
- `apps/rust/src/shared/middlewares/jwt_middleware.rs` — `is_session_active` adds
  `s.revoked_at IS NULL`. (Cargo test cannot run here; SQL verified directly against Postgres.)
- New unit specs: `guardians.service.spec.ts`, `gradebook.service.spec.ts`,
  `http-exception.filter.spec.ts`.
- Findings verified already fixed on this checkout (no change): homework/assessment recipients
  in-tenant, `syncFromAssessment`, TenantGuard fail-closed, Nest `revokedAt`, CSRF, JWT
  iss/aud, no raw-SQL injection, no committed secrets.
- Findings recorded, not fixed (need separate cards / verification): `bun audit` —
  `cross-spawn@7.0.6` critical+high on Windows spawning (patched `7.1.1`; dev-time transitive;
  proposed `overrides` + lockfile + test), `dompurify@3.4.17` high (docs mermaid; patched
  `3.5.0`), `esbuild@0.28.2/0.18.20/0.25.12` moderate dev-server, `katex`, `minimatch`, `glob`;
  `cargo-audit` not installed. Rejected image uploads written by Multer are not removed from the
  uploads dir on `assertImageMagic` rejection (no static serving confirmed on this checkout).
  `auth` `completePasswordReset` / `completeEmailVerification` claim consumption is not
  conditional on `consumedAt IS NULL`, unlike `consumeChallenge`; possible concurrent-consume
  race (reasoned from code, not reproduced).

**Validation:**

- `bun run typecheck`: pass (7/7 tasks).
- `bun run test`: pass (incl. nest-api 50 files / 289 tests; repo + scripts; `python` shim for
  missing `python`, bun on PATH; shellcheck unavailable).
- `bun --cwd=apps/nest-api run test`: 50 files / 289 tests pass.
- `bun --cwd=apps/nest-api run test:e2e`: 3 files / 23 tests pass (scratch DB).
- `bun run lint`: all packages pass; `scripts:lint` blocked — `shellcheck` not installed; `rust`
  clippy skipped (cargo linker unavailable); repo `lint` rc=127 for shellcheck only.
- `bun run format`: applied; `bunx oxfmt --check` pass; `shfmt` + `cargo fmt` targets skipped
  (`|| true`; `shfmt` not installed; `cargo` present but `cargo fmt` also run separately OK).
- `bun run architecture:check`: pass (boundary + kebab-case).
- `cargo test` apps/rust: NOT RUN — no C linker (`cc` shim fails; no libc-dev / `crt1.o` /
  `libgcc`, no `ld`, no `musl`); `cargo fmt` applied; query logic + `revoked_at` filter verified
  directly in Postgres (revoked session returns no row; unrevoked returns `t`).
- `bun run test:integration`: partial — 36 tests pass; 5 files fail in `afterAll`/`beforeAll`
  cleanup + triggers because server Postgres 16.15 cannot `LOAD` `plpgsql.so` from lib 16.16
  (`undefined symbol: heap_datum_update_type`, `58P01`); failures pre-exist my change
  (reproducible on cloned unmodified DB); not my query failures.
- Migration `0043` applied to cloned scratch Postgres (not my checkout DB); old
  `gradebook_entries_student_section_term_subject_unique` dropped; new
  `gradebook_entries_tenant_student_section_term_subject_unique` created.
- Scratch verification: injected cross-tenant `student_guardians` row — hardened query returns
  nothing, old query returns foreign student; gradebook conflict test — insert in tenant A does
  not overwrite/conflict-update tenant B row with `ON CONFLICT (tenant_id, student_id, section_id,
  term, subject_id)`; B's value unchanged; both rows coexist.
- `bun audit`: findings listed above; `shellcheck`, `shfmt`, `cargo-audit`, matching cargo test
  not available. Secret scan: `check-secrets.sh` on staged diff; repo scan for committed secrets /
  `sql.raw` / `queryRawUnsafe` / shell `exec` injection / XSS `dangerouslySetInnerHTML` (only
  static/shadcn internals); `git diff` reviewed.
- `scripts/git-hooks/commit-msg-check.sh`: OK.

**Contract impact:**

- No API shape change; previously insecure cross-tenant references are now rejected
  (`MEMBERSHIP_NOT_FOUND`, `STUDENT_NOT_FOUND`, `SECTION_NOT_FOUND`, `ACADEMIC_YEAR_NOT_FOUND`,
  `SUBJECT_NOT_FOUND`, plus `STUDENT_NOT_FOUND` on caller scope) instead of silently inserted;
  error `path` no longer contains query/fragment. DB migration `0043_gradebook_tenant_unique`
  replaces gradebook uniqueness key including `tenant_id`; safe (old key was strictly stronger)
  provided no cross-tenant rows exist. No `backend-api.mdx` in this checkout. No schema/API
  contract docs changed.

**Review:** pending — PR #154 (https://github.com/Rabtx/school-os/pull/154); stop for independent review.

**Commit:** `632624e8a2296e58a1b36f7a73558af61a2b844e` (fix); `d405ce4` (card notes).
