---
id: str-notice-banners-and-scheduling
title: Add announcement banners, notice templates and scheduled notices
type: feature
from: pm
to: backend
priority: normal
status: open
assignee: none
reviewer: none
parent: str-messages-and-notices
depends_on: []
branch: none
worktree: none
scope: ["apps/nest-api/src/modules/notices/**", "apps/web/src/modules/notices/**"]
allowed_shared: []
created: 2026-11-29
updated: 2026-11-29
---

## What

What was left on `str-messages-and-notices` after #126 and #127: announcement banners (Figma
`295:158046`), reusable notice templates, and notices scheduled to send later.

## Why / Context

Phase 4 of `.agents/plans/school-os-master-plan.md`. Notices can only be sent now, from scratch.

## Proposal or Ask

- Banners: a notice can also show as a dismissible banner for its audience until an end date.
- Templates: save a notice as a template and start a new notice from one.
- Scheduling: a `scheduled` status with a send time; the delivery worker sends it when due.
  Teacher notices still go through approvals before they are scheduled.

Done when each piece has its API, web UI to Figma and specs.

## Scope

**In scope:**

- Notices module, notices web screens, migration

**Out of scope:**

- Message templates for one-to-one threads

## Validation

- `bun run lint`, `bun run typecheck`, `bun run test`.
- Migration applied to a fresh database and to the previous schema.
- Playwright e2e for composing a scheduled notice.

## Resolution

