---
id: str-rust-revoked-session
title: Reject revoked sessions in Rust JWT middleware
type: bug
from: reviewer
to: rust
priority: high
status: doing
assignee: vale
reviewer: human
parent: none
depends_on: []
branch: grid/chat-fc117ba4
worktree: /home/grid/Projects/.grid-worktrees/school-os/chat-fc117ba4
scope: ["apps/rust/src/shared/middlewares/jwt_middleware.rs"]
allowed_shared: [".agents/board/**"]
created: 2026-12-03
updated: 2026-12-03
---

## What

The Rust API's `require_jwt` middleware treats a session as active when it exists, is
unexpired, and the user is active, but it never checks `sessions.revoked_at`. The Nest API
revokes sessions by setting `revoked_at` (logout, password change, refresh-token reuse
cascade, admin revoke) without deleting the row, so a revoked session's access token keeps
working against the Rust service until natural expiry.

## Why / Context

- `apps/rust/src/shared/middlewares/jwt_middleware.rs` `is_session_active`: `WHERE s.id = $1
  AND s.user_id = $2 AND s.expires_at > NOW()`, no `revoked_at IS NULL`.
- `apps/nest-api/src/database/schema/sessions.schema.ts`: `revoked_at` nullable column.
- `apps/nest-api/src/modules/auth/auth.service.ts` `isSessionActive`: requires
  `revokedAt === null`; Nest enforces it, Rust does not. Shared `DATABASE_URL` schema.
- Nest revocation paths set `revoked_at`, not row deletion
  (`apps/nest-api/src/modules/auth/auth.repository.ts`).

## Proposal or Ask

Add `AND s.revoked_at IS NULL` to the session check. Done when a revoked session is rejected
by `require_jwt`, lint/format are clean, and nothing else changes.

## Scope

**In scope:**

- `apps/rust/src/shared/middlewares/jwt_middleware.rs`

**Out of scope:**

- Owned by `rust` role per `ownership.yaml`; change is a shared-path hardening found in review.
- Rust session `revoked_at` write paths, `get_sessions` filtering, JWT iss/aud parity with Nest.

## Validation

- `bun run lint`, `bun run format`, `bun run typecheck`
- `bun run test` (rust `cargo test` skipped where cargo is unavailable in this environment)
- Code review of the single-statement change; no Nest changes.

## Resolution

Changed: `apps/rust/src/shared/middlewares/jwt_middleware.rs` — added `AND s.revoked_at IS NULL`
to `is_session_active`, and corrected the doc comment. No other code touched.

Validation:
- `bun run format`: clean (oxfmt no-op on this Rust change; shfmt/cargo skipped — not installed)
- `bun run lint`: turbo 8/8 incl. rust (cargo clippy skipped — no cargo); `scripts:lint`
  fails only on missing `shellcheck` binary (environment, pre-existing)
- `bun run typecheck`: 7/7
- `bun run test`: nest-api 265, web 29, @rabtx/ui 33, @school-os/logger 3 pass; rust `cargo
  test` skipped (no cargo); `test:scripts` fails only on missing `python` binary (environment)
- No cargo in this environment, so Rust could not be compiled here. The change is inside an
  SQL string, no Rust syntax change. Verified the exact query against local PostgreSQL 16:
  active session → `is_active=t`; session with `revoked_at` set → 0 rows (→ `unwrap_or(false)`
  → rejected); pre-fix query on the same revoked row → `is_active=t`. Test inserts ran in a
  rolled-back transaction.

Contract impact: none (no API/schema change; stricter session rejection only).

Review: pending human review on PR #148. Commit: `ed42c34`.
