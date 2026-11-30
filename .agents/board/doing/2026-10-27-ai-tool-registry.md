---
id: str-ai-tool-registry
title: AI tool registry over the NestJS API
type: feature
from: ai
to: ai
priority: high
status: doing
assignee: claude
reviewer: none
parent: none
depends_on: ["str-approvals-engine"]
branch: ccr-1a427c80-85k1fu
worktree: none
scope: ["apps/nest-api/src/modules/ai/**", "apps/nest-api/src/database/**", "apps/web/src/modules/assistant/**", "apps/web/src/app/admin/**"]
allowed_shared: []
created: 2026-10-27
updated: 2026-11-30
---

## What

Typed tool registry so the AI calls the same endpoints as the UI with the user's own token, and can never see more than that user can.

## Why / Context

Phase 6 of `.agents/plans/school-os-master-plan.md`, principle 3 (AI native, AI optional).

## Proposal or Ask

Generate tool definitions from the API contracts; every write tool creates an approval instead of acting.

## Scope

**In scope:**

- Registry, read tools, write-as-draft tools

**Out of scope:**

- RAG (see `str-ai-rag-pgvector`)

## Validation

- nest-api tests; an eval proving a teacher cannot read another section through the AI.

## Resolution

## Design (2026-11-30)

The owner asked for an assistant that can help everywhere and run the school from one chat, with
answers drawn as UI, not walls of text.

**One assistant, three entry points.**
1. **Central chat** at `/admin/assistant`: conversations kept per person, rich answers.
2. **Command search** (⌘K, Figma `209:105359`): Tab asks School OS; the answer and its buttons show
   in the palette.
3. **On every page**: the page sends its context (route, the student or class on screen) and the
   assistant offers prompts for that page ("Who is absent in 7-B?", "Draft a notice about this").

**Tools, not guesses.** The model only answers from tool results. Each tool wraps an existing service
method and runs as the signed-in user (`userId`, `tenantId`), so it can never see more than that
person can in the UI. Tools are typed (Zod input, strict JSON schema for the model) and listed in one
registry. The registry offers a role only the tools its permissions allow.

**Answers drawn as UI.** A tool returns data and the blocks that show it. The model writes the short
answer text; the cards come from the tool data, so numbers on screen are never typed by the model
("Numbers come from your own records", Figma `211:145794`). Block types:
- `facts`: label and value rows ("What I found").
- `table`: rows that link to the record.
- `stats`: a few headline numbers.
- `links`: "Open the list" style buttons.
- `proposal`: a write waiting for the person's go-ahead.
- `choices`: "AI is not sure", Figma `209:114804`.

**Draft, approve, act.** Write tools never act. They create a proposal (`ai_actions`: tool, input,
summary, expiry) shown as a card with Confirm and Cancel. Confirm runs the same service call the
manual screen uses, as that person. Anything that needs leadership still goes through the approvals
engine, because the service already routes it there.

**Model.** Claude through the Anthropic TypeScript SDK on the Messages API with a manual tool loop
inside the Nest API: tool calls must run in-process with the caller's permissions and tenant. The
loop is capped at 8 rounds.
- Model `claude-opus-5-5` with adaptive thinking; effort `medium`. `AI_MODEL` and `AI_EFFORT`
  override them.
- Server-side refusal fallbacks are on.
- Prompt caching on the stable system prompt and tool list.

**Controls.**
- AI is off unless `ANTHROPIC_API_KEY` is set and the school has it on.
- Per-person daily turn limit.
- Every turn is logged with tokens and the tools used. Prompts are not copied into logs.
- Replies are capped (S-32).

**Later cards.** `ai-rag-pgvector` adds a `search_school_documents` tool. `ai-memory-evals-controls`
adds approved-edit examples, evals and per-person switches.

**First slice.**
- API: chat, conversations, proposals and the registry, with read tools (school overview, students,
  a student's record, attendance today, homework, tests, notices, approvals waiting) and write tools
  (draft a notice, message a family).
- Web: the assistant page and the block renderer, Tab-to-ask in command search, and page prompts.
