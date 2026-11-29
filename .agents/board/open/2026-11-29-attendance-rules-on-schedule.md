---
id: str-attendance-rules-on-schedule
title: Run the attendance rules on a schedule and show the alerts log
type: feature
from: pm
to: backend
priority: high
status: open
assignee: none
reviewer: none
parent: str-whatsapp-delivery
depends_on: []
branch: none
worktree: none
scope: ["apps/nest-api/src/modules/rules/**", "apps/nest-api/src/modules/attendance/**", "apps/nest-api/src/modules/delivery/**", "apps/web/src/modules/messages/**"]
allowed_shared: []
created: 2026-11-29
updated: 2026-11-29
---

## What

PR B of `str-whatsapp-delivery`, which closed after PR A (#128). Run the attendance policy on a
schedule so absences are marked and families are told without anyone pressing a button.

## Why / Context

Phase 4 of `.agents/plans/school-os-master-plan.md`. The rules engine (#123) already decides the
timing and the delivery pipeline (#128) already sends; nothing calls them on a clock yet.

## Proposal or Ask

- Auto-mark absent: at `isAutoAbsentDue(policy, localMinutes)`, mark still-unmarked students
  absent (source `rule`, audited).
- Absence alerts: queue one per absent student at
  `absenceAlertAt(policy, sessionDate, timeZone, quietHours)` with an `absence_alert` template
  (English and Urdu) and the SMS fallback when the WhatsApp message stays unread.
- Gate scans: when a scan arrives, `classifyScan(policy, localMinutes)` gives present, late or no
  change.
- Messages "Alerts log" tab listing each alert and how its delivery went.

Done when each step runs from the worker on a fresh database, with a spec per rule step.

## Scope

**In scope:**

- Scheduler/worker step, `absence_alert` template, gate scan endpoint, Alerts log tab

**Out of scope:**

- Voice calls; a real SMS gateway (sandbox provider stays)

## Validation

- `bun run lint`, `bun run typecheck`, `bun run test` with a spec per rule step.
- Migrations applied to a fresh database and to the previous schema.
- Playwright e2e for the Alerts log tab.

## Resolution

