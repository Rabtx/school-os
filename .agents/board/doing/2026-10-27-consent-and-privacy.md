---
id: str-consent-and-privacy
title: Record guardian consent and log medical access
type: feature
from: pm
to: backend
priority: normal
status: doing
assignee: backend
reviewer: none
parent: none
depends_on: []
branch: ccr-1a427c80-85k1fu
worktree: none
scope: ["apps/nest-api/src/modules/consent/**", "apps/nest-api/src/modules/students/**"]
allowed_shared: []
created: 2026-10-27
updated: 2026-11-29
---

## What

Consent records per guardian and channel; every read of medical notes is logged and visible in the activity log.

## Why / Context

Phase 4 of `.agents/plans/school-os-master-plan.md`. Figma: Settings · Privacy & consent `232:144456`, Student profile · Medical access `210:132707`.

## Proposal or Ask

Messaging checks consent before sending; medical fields are only returned with an audited access reason.

## Scope

**In scope:**

- Consent model, checks, medical access log

**Out of scope:**

- Data export (Phase 9)

## Validation

- `bun run lint`, `bun run typecheck`, `bun run test` with a spec per new rule or endpoint.
- Migrations applied to a fresh database and to the previous schema in Docker.
- Playwright e2e for the web flow that uses it.

## Progress

**PR A: consent.**
- `guardian_consents`: one answer per guardian and channel (WhatsApp, SMS), recording who answered
  and how; every change is audited.
- `require_consent` on the communication policy, on by default as in Figma ("I will not message
  them on WhatsApp until they do"). WhatsApp deliveries skip families who have not agreed, and
  the SMS fallback needs its own yes.
- Leadership sees opted in, pending and declined counts, and can text the consent link to families
  who have not answered (at most once a day). The link takes them to sign in by phone.
- Parents answer for WhatsApp and SMS on My children.
- Web: Settings · Privacy & consent (Figma `232:144456`), Consent section.
- Validation: nest-api unit 263/263; fresh database e2e 17/17, integration 22/22 (new
  `consent.database.integration-spec.ts`); browser check as the principal and as a parent signed
  in by phone.

**PR B (next): medical access.** Medical notes leave normal student responses. Opening them needs
a reason (Figma `210:132707`), is logged every time, and the family can be told. Settings
control who can open them.

## Resolution

