---
id: str-schema-integrity
title: Bring schema constraints in line with the migrations
type: chore
from: reviewer
to: backend
priority: normal
status: done
assignee: none
reviewer: none
parent: none
depends_on: []
branch: none
worktree: none
scope: ["apps/nest-api/src/database/**"]
allowed_shared: []
created: 2026-10-27
updated: 2026-11-30
---

## What

Declare the unique indexes and constraints the migrations and the code rely on, and fix provenance columns that block deletes or vanish on cascade.

## Why / Context

S-10, S-11, S-12, S-16, S-26, S-27, S-28, S-31, S-33, S-42, S-43, S-47, S-48, S-53, S-60.

## Proposal or Ask

One migration per coherent change, each applied to a fresh database and to the previous schema in Docker. Done when the Drizzle schema matches the database and each finding is fixed or closed with a reason.

## Scope

**In scope:**

- `apps/nest-api/src/database/**`

**Out of scope:**

- Findings already fixed (see `.agents/plans/audits/triage.md`).

## Validation

- `bun run lint`, `bun run typecheck`, `bun run test`; e2e for touched web flows.
- Migrations applied to a fresh database and to the previous schema in Docker, where schema changes.

## Resolution

Migration `0041_data_integrity.sql`, applied to a fresh database and to the seeded demo database
(previous schema):

- **S-16**, **S-48** `memberships.user_id` is now `ON DELETE RESTRICT`: a user who still belongs to a
  school cannot be hard-deleted, so their memberships and the provenance pointing at them survive.
  The tenancy integration test asserts the refusal.
- **S-27** `homework_assignments` and `assessments` `created_by_membership_id` are nullable with
  `ON DELETE SET NULL`, so removing a membership no longer fails or takes the coursework with it.
- **S-53** `audit_logs.metadata` is capped at 64 KB by a check constraint.
- Billing: a partial unique index allows one live subscription per user and provider, and the
  webhook upsert reuses that row (`findLiveForUser`).
- **S-42**, **S-43**, **S-47** homework and assessment create and update now write the row and its
  recipient list in one transaction (`create(input, recipients)`, `update(..., recipients)`); the
  `(id, student)` unique indexes from S-10 stop duplicates.
- **S-26** closed: every tenant lookup filters `deletedAt`, so a soft-deleted school is gone for
  users; a hard purge after the retention period is an ops task, not a cascade.
- **S-10**, **S-11**, **S-12**, **S-28**, **S-31**, **S-33**, **S-60**: fixed earlier (see `triage.md`).

**Validation:** as `str-query-performance`: unit, e2e and integration suites pass on a fresh
database, and the demo database upgraded with the new constraints in place.
