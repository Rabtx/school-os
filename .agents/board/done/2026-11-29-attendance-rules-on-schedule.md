---
id: str-attendance-rules-on-schedule
title: Run the attendance rules on a schedule and show the alerts log
type: feature
from: pm
to: backend
priority: high
status: done
assignee: backend
reviewer: none
parent: str-whatsapp-delivery
depends_on: []
branch: ccr-1a427c80-85k1fu
worktree: none
scope: ["apps/nest-api/src/modules/attendance-automation/**", "apps/nest-api/src/modules/messages/**", "apps/nest-api/src/modules/rules/**", "apps/nest-api/src/modules/attendance/**", "apps/nest-api/src/modules/delivery/**", "apps/web/src/modules/messages/**"]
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

**Auto-mark absent.** `AttendanceRulesWorkerService` runs every minute
(`ATTENDANCE_RULES_WORKER_ENABLED`, `ATTENDANCE_RULES_INTERVAL_MS`; on outside tests). On a
weekday, once `isAutoAbsentDue` holds, it claims `attendance_rule_runs (tenant, day,
auto_absent)` so the rule runs once a day even with several instances. Enrolled students in the
active year with no mark (or `unknown`) are marked absent by nobody (`marked_by` null), with an
`absence_detected` event (source `rule`) and `attendance.auto_absent` audit row. A teacher's mark
stands. **Guard:** if no student was marked anywhere in the school that day, the day counts as
closed (a holiday) and the run records why it skipped. Saturdays are not school days yet.

**Absence alerts.** After `absenceAlertAt`, each guardian with `receives_notifications` of a child
absent for 10+ minutes gets a `kind = absence_alert` message in their thread
(`MessagesService.sendAbsenceAlert`). The message goes out on WhatsApp through the outbox with the
new `absence_alert` template (English and Urdu, "…not at school today (9:00 AM)…"). Families who
already wrote that day are skipped. If the WhatsApp alert is still unread after 15 minutes, it also
goes by SMS when SMS fallback is on (`DeliveryService.fallBackUnreadAlerts`, run each delivery
tick).

**Gate scans.** `POST tenants/:id/attendance/gate-scans` takes 1–500 scans (student id or code,
time with offset, in/out). The scan id makes a resend a no-op (`duplicate`). `classifyScan` gives
present or late, and an arrival replaces only an unmarked or rule-made absence. Scans older than 7
days or more than 5 minutes in the future are refused. Leadership accounts only, until there is a
gate role.

**Alerts log.** `GET tenants/:id/messaging/alerts?date=` and the web tab
`/admin/messages/alerts` (Figma `77:66449` tabs) list each alert with the child, guardian, the
WhatsApp and SMS status, and whether the family replied. In threads, an alert is labelled "Absence
alert · WhatsApp template", and the inbox prefixes it "Absence alert:".

Migration `0035_attendance_automation`: `attendance_rule_runs`, `messages.kind`,
`message_threads.last_message_kind`.

**Validation:** nest-api unit 259/259, e2e 17/17, integration 12/12 (the new
`attendance-automation.database.integration-spec.ts`: auto-absent once, teacher marks kept,
settle delay, one alert per guardian, WhatsApp → SMS after 15 min, alerts log, gate scan
late/unchanged/unknown/duplicate, closed day, weekend), all on a fresh Postgres 16 database. Web
unit tests pass. Checked in Chromium against seeded demo data signed in as the principal: the
Alerts log shows 37 alerts on 27 Nov with read, SMS and reply counts, and an alert's conversation
shows the label and delivery.

**Not done:** a Playwright spec for the tab. The web e2e suite has no API or sign-in yet, so an
authenticated spec needs that harness first.

