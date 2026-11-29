---
id: str-approval-decision-alerts
title: Tell the requester by WhatsApp when their approval request is decided
type: feature
from: pm
to: backend
priority: normal
status: done
assignee: backend
reviewer: none
parent: str-approvals-engine
depends_on: []
branch: ccr-1a427c80-85k1fu
worktree: none
scope: ["apps/nest-api/src/modules/approvals/**", "apps/nest-api/src/modules/delivery/**"]
allowed_shared: []
created: 2026-11-29
updated: 2026-11-29
---

## What

The last item left on `str-approvals-engine`: when a leave, marks-change, attendance-change or
notice request is approved, declined or expires, tell the teacher or guardian who asked.

## Why / Context

Approvals (#124, #125) only write `audit_logs` on a decision; the requester has to open the app to
find out. Delivery (#128) can now send templates over WhatsApp with SMS fallback.

## Proposal or Ask

Queue an outbox event (e.g. `approvals.decided.v1`) after the undo window closes, and plan one
delivery to the requester with a `request_decided` template (English and Urdu) carrying the type,
decision and decline reason. Staff requesters get an in-app notification instead when they have no
WhatsApp number.

Done when an approved and a declined leave request each reach the guardian in the sandbox provider
and an undone approval sends nothing.

## Scope

**In scope:**

- Outbox event, delivery planner, template, specs

**Out of scope:**

- New approval types

## Validation

- `bun run lint`, `bun run typecheck`, `bun run test` with specs for approve, decline, undo and expiry.

## Resolution

- `approvals.decided.v1` outbox events are queued on approve (held until one second after the
  15-second undo window, via `next_attempt_at`), on decline (at once), and on lazy expiry (one
  per expired request).
- `ApprovalDecidedOutboxHandler` acts only while the request still has that exact decision
  (status and `decided_at`). An undone approval is never announced, and neither is one undone
  then re-approved before a fresh event.
- Request types opt in with `familyUpdate`. Leave tells the guardian who asked, in their thread
  about the child, as a `request_update` message: approved, declined with the reason, or expired.
  WhatsApp follows through delivery with consent.
- Staff requesters see their decided requests in the notifications panel for three days after the
  undo window, from the existing "mine" endpoint. No WhatsApp is sent to staff.
- Migration `0039_request_updates`.

**Validation:** nest-api unit 263/263 (approve queues past the undo window, decline queues at
once); fresh database e2e 17/17, integration 31/31 (new
`approval-decided.database.integration-spec.ts`: approved and declined leave reach the parent,
an undone or re-decided approval sends nothing, the queue timing, and an expiry). Browser: a
parent asked for leave, the principal approved it, and about 20 seconds later the parent's
conversation showed "Request update: Your leave request for Rohan (Tue 1 to Wed 2 Dec) was
approved."

