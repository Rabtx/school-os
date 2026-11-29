---
id: str-nest-e2e-in-ci
title: Run the nest-api e2e and integration tests in CI
type: risk
from: reviewer
to: qa
priority: high
status: done
assignee: none
reviewer: none
parent: none
depends_on: []
branch: none
worktree: none
scope: [".github/workflows/ci.yml", "package.json"]
allowed_shared: []
created: 2026-11-29
updated: 2026-11-29
---

## What

CI runs only the nest-api unit tests (`ci:test` → `test:coverage`). The e2e and integration suites,
which boot the whole `AppModule` against Postgres, never run.

## Why / Context

#130 merged a type-only import of `AppConfigService` into two controllers, so `AppModule` could not
boot, and CI was green. It was caught by hand on 2026-11-29 and fixed in
`str-security-fail-closed`. The integration and e2e specs had also drifted (missing
`AUTH_DEV_EXPOSE_CODES`).

## Proposal or Ask

Add a CI job with a Postgres service that runs `db:migrate`, then `test:e2e` and
`test:integration` in `apps/nest-api`. Make it a required check.

Done when a PR that breaks `AppModule` boot fails CI.

## Scope

**In scope:**

- `.github/workflows/ci.yml`, root/nest-api test scripts

**Out of scope:**

- Web Playwright e2e (already runs)

## Validation

- The new job passes on `main`, and fails on a branch that reverts the import fix.

## Resolution

New `e2e-api` job in `.github/workflows/ci.yml` (after lint and typecheck) with a
`postgres:16-alpine` service. It runs the new root script `ci:e2e:api`: `db:migrate`, then
`test:e2e` and `test:integration` in `apps/nest-api`.

Checked locally on a fresh Postgres 16 database: migrations apply, e2e 17/17, integration 5/5.
With the `import type { AppConfigService }` bug put back in `profiles.controller.ts`, the script
exits 1. Making `e2e-api` a required check is a branch-protection setting for the repo owner.
