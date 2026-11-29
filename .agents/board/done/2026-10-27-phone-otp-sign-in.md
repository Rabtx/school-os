---
id: str-phone-otp-sign-in
title: Let parents sign in with a phone OTP
type: feature
from: mobile
to: backend
priority: high
status: done
assignee: backend
reviewer: none
parent: none
depends_on: ["str-auth-session-hardening"]
branch: ccr-1a427c80-85k1fu
worktree: none
scope: ["apps/nest-api/src/modules/auth/**"]
allowed_shared: []
created: 2026-10-27
updated: 2026-11-29
---

## What

Phone number plus one-time code sign-in for parents, rate limited, linked to their guardian record.

## Why / Context

Phase 4 of `.agents/plans/school-os-master-plan.md`; required by the Expo parent app (Phase 5).

## Proposal or Ask

Reuse the SMS provider from `str-whatsapp-delivery`; codes hashed, short expiry, attempt limits.

## Scope

**In scope:**

- API and web sign-in

**Out of scope:**

- Mobile app screens (Phase 5)

## Validation

- `bun run lint`, `bun run typecheck`, `bun run test` with a spec per new rule or endpoint.
- Migrations applied to a fresh database and to the previous schema in Docker.
- Playwright e2e for the web flow that uses it.

## Resolution

**API.** `POST /auth/methods/phone/request` and `POST /auth/methods/phone/verify`
(`PhoneSignInService`, `PhoneSignInRepository`).
- A code goes only to a number on a guardian record at an active school, or one already verified
  on an account. Unknown numbers get the same answer and no SMS.
- Six digits, HMAC-hashed and bound to the number, expiring with `OTP_TTL_MINUTES`, locked after
  `OTP_MAX_ATTEMPTS`, single use. At most 5 codes per number per hour, plus throttling per IP
  (3/min to request, 8/min to verify).
- Numbers match however the school typed them (`0300 …`, `+92-300-…`): the last 10 digits are
  compared.
- A correct code signs in, in this order: the account that verified the number, the account
  already linked to the guardian record, or a new parent account (`phone-<digits>@phone.invalid`,
  no password, profile named after the guardian). Every guardian record for the number is linked
  to a parent membership at its school.
- **A phone code never opens an account with staff roles** (`AUTH_PHONE_SIGN_IN_NOT_FOR_STAFF`).
  The check runs before anything about the account changes.
- The SMS provider moved to `SmsModule`, shared by auth and delivery. Maintenance purges expired
  phone codes.
- Migration `0036_phone_sign_in`: `users.phone` (unique when set), `users.phone_verified_at`, and
  `phone_challenges`.

**Web.** "Sign in with your phone" on the login card: number, then the SMS code. Development
builds show the code.

**Validation:** nest-api unit 259/259, e2e 17/17, integration 19/19. The new
`phone-sign-in.database.integration-spec.ts` covers: an unknown number, a non-number, a wrong
then right code, one account across two schools, a repeat sign-in to the same account, a spent
code, attempt lockout, the hourly cap, and the staff refusal leaving the account untouched.
Browser: signed in as a seeded guardian at 0312 663761 and landed on My children as a parent.

**Found, not fixed here:** My children shows "No students yet" on the ID cards view for every
parent, because the cards need an active campus and parents sit on "All campuses" (see
`my-children-page.tsx`, `cardStudents`). The homework panels below do show the children.
A Playwright spec waits for an e2e harness with an API, as on `str-attendance-rules-on-schedule`.

