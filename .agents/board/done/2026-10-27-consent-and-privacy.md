---
id: str-consent-and-privacy
title: Record guardian consent and log medical access
type: feature
from: pm
to: backend
priority: normal
status: done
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

**PR B: medical access.**
- Student responses carry `hasMedicalNotes` instead of the notes. They had reached every screen
  that listed students; the dashboard even showed them as a student's list note.
- `POST students/:id/medical-notes/open` needs a reason (unwell, trip, family asked, or other with
  a note). Every opening goes to `medical_access_logs` and the audit log.
- Who may open them is a school setting: leadership only (default), or also the homeroom teacher.
  With "tell the family" on (default), each guardian gets a privacy notice in their thread saying
  who opened the notes and why.
- `GET students/:id/medical-notes/log` for leadership.
- Web: a Medical notes section on the student profile. It opens in place with the Figma content
  (what happens, why, then the notes), because the profile is already a modal drawer and a
  dialog on top of it could not take clicks. Plus the Medical notes section in Settings · Privacy
  & consent.
- Validation: nest-api unit 263/263; fresh database e2e 17/17, integration 27/27 (new
  `medical-notes.database.integration-spec.ts`); browser check as the principal: opened a
  student's notes, one log row, family notice sent.

## Resolution

Done in two PRs: #138 (consent) and the medical access PR. Not done: staff recording consent
given on paper (the model stores `source: staff`, but no screen or endpoint writes it yet), the
Photos and Records sections of the Figma privacy page, and the activity log screen. Opening logs
are in the API and the audit log, but no screen lists them yet.

