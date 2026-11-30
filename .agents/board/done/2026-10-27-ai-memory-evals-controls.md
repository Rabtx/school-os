---
id: str-ai-memory-evals-controls
title: School memory, evals, confidence and AI on/off controls
type: feature
from: ai
to: ai
priority: normal
status: done
assignee: none
reviewer: none
parent: none
depends_on: ["str-ai-tool-registry"]
branch: none
worktree: none
scope: ["apps/nest-api/src/modules/ai/**", "apps/web/src/modules/ai/**"]
allowed_shared: []
created: 2026-10-27
updated: 2026-11-30
---

## What

Store each draft and its approved edit per school as examples and as an eval set; route low-confidence drafts to a person ("AI is not sure"); AI on or off per school and per person with usage limits.

## Why / Context

Phase 6 of `.agents/plans/school-os-master-plan.md`. Figma state `209:114804`.

## Proposal or Ask

Turning AI off hides AI entry points and leaves every manual flow working.

## Scope

**In scope:**

- Memory, evals, confidence routing, controls

**Out of scope:**

- Voice (separate card when started)

## Validation

- Eval run in CI; e2e with AI off covering the main flows.

## Resolution

## Resolution

Shipped in #145.

- **Memory:** a confirmed notice draft is kept in `ai_examples`. `writing_examples` gives the model
  the school's latest sent notices and any drafts staff rewrote before sending, and the prompt has
  it read them before drafting.
- **Controls:**
  - AI on or off per school (`tenant_settings.ai_enabled`);
  - a per-school daily limit (`ai_daily_limit`, with the env default as the fallback);
  - AI on or off per person (`memberships.ai_enabled`);
  - all of it on Settings → AI assistant, with each person's questions today. Turning it off hides
    the entry points, and every manual flow keeps working.
- **"AI is not sure":** ambiguous names come back as choices (Figma `209:114804`) for the person to
  pick. The prompt tells the model to say so instead of guessing.
- **Evals:** `bun run ai:eval` runs ten real questions as the seeded principal with a real key. Each
  answer is graded on tool choice, forbidden tools, proposals, and that every number comes from the
  tool data. It was smoke-tested end to end against a stand-in model; it needs a real key to give
  real scores.
