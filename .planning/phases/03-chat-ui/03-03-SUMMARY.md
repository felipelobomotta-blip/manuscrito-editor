---
phase: 03-chat-ui
plan: "03"
subsystem: ui

tags: [react, nextjs, tailwind, typescript, components]

requires:
  - phase: 03-01
    provides: ToolCall interface, getToolIcon function, BOOK_GENESIS_SKILLS set from lib/chat-types.ts

provides:
  - ToolCallCard: collapsible card component for individual tool calls, collapsed by default
  - SkillBadge: inline pill badge component displaying book-genesis skill names

affects:
  - 03-04 (ChatPanel imports both components to render in message list)

tech-stack:
  added: []
  patterns:
    - "Pure display components in components/ directory with 'use client' directive"
    - "Unicode escapes for emoji to avoid Next.js 16 RSC Unicode bug"
    - "useState(false) collapse toggle — default closed, expand on header click"

key-files:
  created:
    - components/ToolCallCard.tsx
    - components/SkillBadge.tsx
  modified: []

key-decisions:
  - "Collapsed by default (useState false) per D-24 — user expands when curious, not forced to see every tool call"
  - "Unicode escapes for chevrons and lightning bolt to maintain consistency with getToolIcon() pattern from chat-types.ts"
  - "Violet pill (bg-violet-900/40) for SkillBadge to visually differentiate from zinc tool call cards"

patterns-established:
  - "ToolCallCard: header row always visible, details panel below header when expanded"
  - "Truncation: 100-char limit for generic strings, 3-line limit for content/new_string keys"
  - "SkillBadge: inline-flex pill with lightning bolt prefix — no click handler"

requirements-completed:
  - AGNT-01
  - AGNT-03

duration: 8min
completed: 2026-03-27
---

# Phase 3 Plan 03: ToolCallCard and SkillBadge Summary

**Collapsible ToolCallCard (zinc dark, expand on click) and inline SkillBadge (violet pill) ready for ChatPanel import**

## Performance

- **Duration:** 8 min
- **Started:** 2026-03-27T00:00:00Z
- **Completed:** 2026-03-27T00:08:00Z
- **Tasks:** 2
- **Files modified:** 2

## Accomplishments

- ToolCallCard renders icon + tool name collapsed by default, expands to show all input key/value pairs with smart truncation
- SkillBadge renders a compact violet pill with lightning bolt + skill name, no state, 14 lines
- Both import from lib/chat-types.ts (no duplicate type declarations), both compile with zero TypeScript errors

## Task Commits

Each task was committed atomically:

1. **Task 1: Create ToolCallCard component** - `ea07926` (feat)
2. **Task 2: Create SkillBadge component** - `b0ed11b` (feat)

## Files Created/Modified

- `components/ToolCallCard.tsx` - Collapsible card for a single ToolCall; collapsed by default, expands on header click to show input entries
- `components/SkillBadge.tsx` - Inline pill badge showing a book-genesis skill name with lightning bolt prefix

## Decisions Made

- Unicode escapes for chevrons (`\u25ba` / `\u25bc`) and lightning bolt (`\u26a1`) — consistent with getToolIcon() decision from Plan 01 (avoids Next.js 16 RSC Unicode bug)
- Violet color family for SkillBadge to visually separate skill invocations from zinc tool call cards
- Truncation thresholds: 100 chars for generic strings, 3 lines for `content`/`new_string` — prevents layout overflow on large file writes

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- Both components ready for ChatPanel (Plan 04) to import and render inside the message list
- ToolCallCard accepts a single `tool: ToolCall` — ChatPanel maps `tools[]` to multiple ToolCallCards
- SkillBadge accepts `skill: string` — ChatPanel renders when `AssistantMessage.skills.length > 0`
- No blockers

---
*Phase: 03-chat-ui*
*Completed: 2026-03-27*
