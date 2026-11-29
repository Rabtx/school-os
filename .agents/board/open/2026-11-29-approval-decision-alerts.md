---
id: str-approval-decision-alerts
title: Tell the requester by WhatsApp when their approval request is decided
type: feature
from: pm
to: backend
priority: normal
status: open
assignee: none
reviewer: none
parent: str-approvals-engine
depends_on: []
branch: none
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

