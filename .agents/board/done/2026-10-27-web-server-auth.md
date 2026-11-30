---
id: str-web-server-auth
title: Check auth on the server before rendering admin pages
type: feature
from: reviewer
to: web
priority: normal
status: done
assignee: web
reviewer: none
parent: none
depends_on: []
branch: ccr-1a427c80-85k1fu
worktree: none
scope: ["apps/web/**"]
allowed_shared: []
created: 2026-10-27
updated: 2026-11-30
---

## What

Admin pages are guarded only in the browser, so unauthenticated visitors get the page shell and a loading flash.

## Why / Context

S-06 and the web findings in `new_issues.md`; arch #1 to #3.

## Proposal or Ask

Verify the session in middleware or a server layout and redirect before rendering; keep the client store for interactivity. Do it with the Phase 3 app shell rebuild. Done when unauthenticated requests to /admin redirect server-side, with an e2e test.

## Scope

**In scope:**

- `apps/web/**`

**Out of scope:**

- Findings already fixed (see `.agents/plans/audits/triage.md`).

## Validation

- `bun run lint`, `bun run typecheck`, `bun run test`; e2e for touched web flows.
- Migrations applied to a fresh database and to the previous schema in Docker, where schema changes.

## Resolution

`apps/web/src/proxy.ts` (Next 16's renamed middleware) redirects `/admin/**` and `/account/**` to
`/login?next=<path>` on the server when the browser has no session marker, so a signed-out visitor
never gets the shell or a loading flash. The login page sends them back to `next`, and only to paths
under `/admin` (`safeNextPath`).

**Why a marker cookie and not the refresh cookie:** in production the web app (Vercel) and the API
(Render) are on different sites, so the web server cannot see the API's httpOnly refresh cookie.
`lib/session-hint.ts` writes `school_os_signed_in` on the web app's own domain when a session is
established and clears it when the session ends. It is a hint only. The API verifies every request,
and a forged marker shows an empty shell that loads no data.

Users who signed in before this change have no marker. They pass through the login page once, which
restores their session from the refresh cookie and sets the marker.

**Validation:** web typecheck and lint pass. `e2e-app/guard.spec.ts`: a signed-out request to
`/admin/students?tab=guardians` is redirected by the server and returns there after sign-in, and an
outside `next` is ignored. The full signed-in suite passes 7/7.

