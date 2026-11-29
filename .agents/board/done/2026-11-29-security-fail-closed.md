---
id: str-security-fail-closed
title: Land the fail-closed secrets, token storage and cleartext fixes, and fix AppModule boot
type: bug
from: reviewer
to: backend
priority: high
status: done
assignee: backend
reviewer: none
parent: none
depends_on: []
branch: ccr-1a427c80-85k1fu
worktree: none
scope: ["apps/nest-api/src/config/**", "apps/nest-api/test/**", "apps/nest-api/vitest*.mts", "apps/nest-api/.env.example", "apps/nest-api/src/modules/profiles/profiles.controller.ts", "apps/nest-api/src/modules/students/students.controller.ts", "apps/web/src/store/session-*.ts*", "apps/mobile/app.json", "apps/mobile/.env.example", "apps/mobile/src/lib/api/client.ts"]
allowed_shared: [".agents/board/**"]
created: 2026-11-29
updated: 2026-11-29
---

## What

Branch `grid/chat-48b46617` (2026-11-13) held a security commit that never got a PR. Rebase it onto
`main` and land it. While validating, `AppModule` was found not to boot on `main`; fix that too.

## Why / Context

- The web access token is persisted in `sessionStorage`, readable by any injected script.
- Mobile production builds allow cleartext traffic and plain `http://` API origins.
- `AUTH_DEV_EXPOSE_CODES` is not rejected in production; JWT secrets still have committed defaults.
- `profiles.controller.ts` and `students.controller.ts` import `AppConfigService` with
  `import type` (#130), so Nest cannot inject it and the API fails to start.

## Proposal or Ask

- Cherry-pick `245d194`; keep `main`'s upload-origin code (#130/#131 superseded that part) and keep
  both production checks in `env.schema.ts` (CORS wildcard and dev codes).
- Value-import `AppConfigService`; set `AUTH_DEV_EXPOSE_CODES` in the e2e/integration configs.

Done when the PR merges with unit, e2e and integration tests green.

## Scope

**In scope:**

- Files listed in `scope`

**Out of scope:**

- Running e2e in CI (`str-nest-e2e-in-ci`)

## Validation

- `bun run typecheck` (7/7), turbo lint (8/8), oxfmt check: pass.
- nest-api unit 226/226, e2e 17/17, integration 5/5 against a local Postgres 16 after `db:migrate`.
- Before the fix, the same e2e suite failed on clean `main` (4 failed: ProfilesController DI).

## Resolution

Merged to `main` as #134 on 2026-11-29 (squash `e7cee5b`), with #129 merged after it. On the new
`main`: unit 252/252, e2e 17/17, integration 5/5, typecheck 7/7.
