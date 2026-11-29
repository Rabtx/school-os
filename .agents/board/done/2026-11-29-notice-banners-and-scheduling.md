---
id: str-notice-banners-and-scheduling
title: Add announcement banners, notice templates and scheduled notices
type: feature
from: pm
to: backend
priority: normal
status: done
assignee: backend
reviewer: none
parent: str-messages-and-notices
depends_on: []
branch: ccr-1a427c80-85k1fu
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

- **Banners.** A notice can also show as a banner, normal or urgent, until a time up to 60 days
  ahead (Figma `295:161478`: "Shows until", "Importance"). `GET notices/banners` returns what is
  live for the member. Each person can hide one (`banner_dismissed_at` on their recipient row),
  and leadership can end it for everyone ("End now"). On the web the banners sit under the top
  bar on every admin screen, and urgent ones are red.
- **Scheduling.** Leadership schedules a draft for a minute to 60 days ahead. A scheduler
  (`NOTICE_SCHEDULER_ENABLED`) sends due notices each minute as the person who scheduled them; one
  whose audience emptied goes back to a draft. A Scheduled tab lists them, and the panel offers
  "Send now" or "Back to draft". Teachers still send through approvals.
- **Templates.** "Save as template" in the composer, "Start from a template" for new notices, and
  a Templates tab to remove them (the author or leadership).
- Migration `0040_notice_banners_scheduling`.

**Validation:** nest-api unit 263/263; fresh database e2e 17/17, integration 36/36 (new
`notice-banners.database.integration-spec.ts`: banner time limits, scheduling validation and
sending when due, banner visibility, dismissal and ending, a scheduled notice with no audience
left, template permissions). Browser: the principal wrote an urgent banner notice to everyone,
saved it as a template and sent it. The banner showed under the top bar, and the list marked it
"urgent banner" for 880 people.

**Not built** from the Figma Announcements screens: the AI "fill it in" helper, "Preview on
WhatsApp", the "Got it" reply tracking, and a separate Announcements page. These live under
Notices instead.

