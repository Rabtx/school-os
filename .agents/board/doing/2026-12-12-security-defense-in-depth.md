---
id: str-security-defense-in-depth
title: Verify guardian membershipId in-tenant and scope gradebook/homework reads by tenant
type: bug
from: reviewer
to: backend
priority: normal
status: doing
assignee: vale
reviewer: pending-pr-review
parent: none
depends_on: []
branch: fix/security-membership-read-scoping
worktree: /home/grid/Projects/.grid-worktrees/school-os/chat-a5b140b1
scope:
  - "apps/nest-api/src/modules/memberships/memberships.service.ts"
  - "apps/nest-api/src/modules/guardians/guardians.service.ts"
  - "apps/nest-api/src/modules/guardians/guardians.repository.ts"
  - "apps/nest-api/src/modules/guardians/guardians.service.spec.ts"
  - "apps/nest-api/src/modules/gradebook/gradebook.repository.ts"
  - "apps/nest-api/src/modules/homework/homework-submissions.repository.ts"
allowed_shared: []
created: 2026-12-12
updated: 2026-12-12
---

## What

Port the non-duplicate extras from PR #156 (whose core fixes already merged via #146): guardian
`membershipId` must belong to the tenant on create/update/nested creation, and gradebook +
homework-submission reads must filter joined rows by tenant.

## Validation

- nest-api unit: 281 passed (53 files); targeted guardian/gradebook/homework specs pass.
- nest-api e2e: 30 tests passed; ai-assistant suite cleanup fails on local Postgres
  `plpgsql.so` (`heap_datum_update_type`, pre-existing env issue, unrelated).
- typecheck, oxlint (touched modules), oxfmt --check (touched files), architecture:check: pass.

## Resolution

Extras-only PR opened from current main; #156 closed as superseded by #146 + this PR.

Commit: 31ac459
PR: https://github.com/Rabtx/school-os/pull/158
