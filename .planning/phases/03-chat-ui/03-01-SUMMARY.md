---
phase: 03-chat-ui
plan: "01"
subsystem: lib
tags: [types, contracts, sse, chat, book-genesis]
dependency_graph:
  requires: []
  provides:
    - lib/chat-types.ts (SSEEvent, ChatMessage, ToolCall, BOOK_GENESIS_SKILLS, detectSkill, getToolIcon)
  affects:
    - Plans 02, 03, 04, 05 — all downstream chat UI components import from this file
tech_stack:
  added: []
  patterns:
    - Discriminated union types via `type` field literal
    - Pure utility functions (no side effects, no React deps)
    - Set-based constant for skill name membership checks
key_files:
  created:
    - lib/chat-types.ts
  modified: []
decisions:
  - Used unicode escape sequences for emoji in getToolIcon() to avoid Next.js 16 RSC Unicode bug with dangerouslySetInnerHTML (MEMORY.md pattern)
metrics:
  duration: "~5 minutes"
  completed: "2026-03-28T06:30:15Z"
  tasks_completed: 1
  tasks_total: 1
  files_created: 1
  files_modified: 0
---

# Phase 03 Plan 01: Chat Types Contract Summary

**One-liner:** Single-file TypeScript contract layer — SSEEvent discriminated union, ChatMessage union, ToolCall interface, BOOK_GENESIS_SKILLS Set, detectSkill/getToolIcon pure utilities — no React, no side effects.

## What Was Built

`lib/chat-types.ts` — the shared type vocabulary for the entire Phase 3 chat UI. Every downstream component (SessionContext, ChatPanel, ToolCallCard, SkillBadge) imports from this file instead of re-declaring types.

### Exports (17 total)

| Export | Kind | Purpose |
|--------|------|---------|
| `InitEvent` | type | SSE init event shape |
| `TokenEvent` | type | SSE token stream event |
| `ToolCallEvent` | type | SSE tool_call event |
| `DoneEvent` | type | SSE completion event |
| `ErrorEvent` | type | SSE error/rate-limit event |
| `SSEEvent` | union type | All 5 chat SSE event types |
| `FileChangeEvent` | type | File-change event from GET /api/events |
| `PingEvent` | type | Keep-alive ping from GET /api/events |
| `EventsSSEEvent` | union type | Both events SSE types |
| `ToolCall` | interface | Tool name + input shape |
| `UserMessage` | type | Chat message with role: "user" |
| `AssistantMessage` | type | Chat message with role: "assistant" |
| `SystemMessage` | type | Chat message with role: "system" |
| `ChatMessage` | union type | All 3 message roles |
| `BOOK_GENESIS_SKILLS` | const Set | 9 skill name strings |
| `detectSkill` | function | Scans ToolCall[] for known skills |
| `getToolIcon` | function | Maps tool name to icon string |

### Verified Against Source

- `SSEEvent` members verified against `translateToSSE()` in `app/api/chat/route.ts`
- `FileChangeEvent.fileChangeType` verified against `app/api/events/route.ts` (uses `fileChangeType` field, not `type`)
- `BOOK_GENESIS_SKILLS` verified against `~/.claude/skills/` list in plan context

## Decisions Made

- **getToolIcon emoji encoding:** Used Unicode escape sequences (`\u270f\ufe0f` etc.) instead of literal emoji characters. Prevents the Next.js 16 RSC Unicode bug documented in MEMORY.md (`dangerouslySetInnerHTML` with HTML entities in client components). Since this is a pure string function (no JSX), escape sequences are safe and portable.

## Deviations from Plan

None — plan executed exactly as written.

## Known Stubs

None. This is a pure types file with no data dependencies or UI rendering.

## Self-Check

- [x] `lib/chat-types.ts` exists
- [x] `grep -c "^export" lib/chat-types.ts` = 17 (>= 12 required)
- [x] SSEEvent union has all 5 members
- [x] BOOK_GENESIS_SKILLS Set has 9 skills
- [x] detectSkill function exported
- [x] No React imports
- [x] Full project `npx tsc --noEmit` passes for this file (0 errors in chat-types.ts)
- [x] Commit f2cb765 exists

## Self-Check: PASSED
