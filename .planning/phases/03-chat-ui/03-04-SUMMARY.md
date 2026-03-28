---
phase: 03-chat-ui
plan: "04"
subsystem: chat-ui
tags: [chat, ui, react, streaming, book-picker]
dependency_graph:
  requires:
    - 03-02  # SessionContext (useSession hook, startSession, sendMessage, abort)
    - 03-03  # ToolCallCard, SkillBadge sub-components
  provides:
    - ChatPanel  # primary chat UI, ready to wire into layout in 03-05
    - BookPicker # book selector dropdown, embedded in ChatPanel
  affects:
    - layout.tsx  # Plan 05 will place ChatPanel in the 3-column layout
tech_stack:
  added: []
  patterns:
    - useSession hook consumption for all chat state
    - ReactMarkdown + remarkGfm for assistant message rendering
    - Auto-grow textarea via onInput + scrollHeight
    - scrollIntoView auto-scroll on messages/streamingText change
    - Blinking cursor span for in-progress streaming message
key_files:
  created:
    - components/BookPicker.tsx
    - components/ChatPanel.tsx
  modified: []
decisions:
  - "Flat message style (no bubbles) — terminal-like, matches Claude Code web aesthetic"
  - "SystemMessage subtype 'init' omitted from render — not useful to show"
  - "Streaming cursor via inline span with animate-pulse — no extra CSS"
  - "Separate cold-start indicator (spinner) from streaming display — isColdStart true until first token, streamingText fills after"
  - "Book not yet selected: empty state text inside message list area, not a modal/overlay"
metrics:
  duration: 10m
  completed_date: "2026-03-28T06:38:51Z"
  tasks_completed: 2
  files_created: 2
  files_modified: 0
---

# Phase 3 Plan 4: ChatPanel and BookPicker Summary

**One-liner:** Full chat UI with streaming markdown display, cold-start spinner, tool call cards, skill badges, book picker dropdown, and auto-scroll — all wired to useSession() context.

## What Was Built

### BookPicker (components/BookPicker.tsx)
Dropdown at the top of ChatPanel. Fetches `GET /api/books` on mount, renders book titles as `<select>` options. On selection calls `startSession(book.path)` from `useSession()`. Reflects currently active book (matched via cwd). Disabled while `isLoading` to prevent mid-turn book switches. Shows "No books found" fallback when `/api/books` returns empty list.

### ChatPanel (components/ChatPanel.tsx)
Full chat interface component. Pure display — reads all state from `useSession()`, renders messages, handles input submission.

Layout: `flex flex-col h-full bg-zinc-950` — designed to be placed in a `flex-1` column by the layout in Plan 05.

**Message rendering:**
- `UserMessage` — flat style with "You" label, `bg-zinc-900/50` rounded card, plain text
- `AssistantMessage` — "Claude" label in `violet-400`, inline skill badges, tool call cards (collapsed by default), ReactMarkdown body
- `SystemMessage` — "init" subtype omitted; "error" subtype in amber warning box; "cold-start" as zinc-500 text

**Loading states:**
- Cold start: `isColdStart && isLoading` → spinner (`animate-spin` + `border-violet-500 border-t-transparent`) + "Starting Claude..." text
- Streaming: `isLoading && streamingText !== ""` → ReactMarkdown of accumulated text + blinking cursor span

**Input area:**
- Auto-grow textarea via `onInput` + `scrollHeight`, capped at 200px
- Enter sends, Shift+Enter inserts newline
- Send button (violet-600, disabled when empty or loading)
- Stop button (zinc-700, visible only when `isLoading`), calls `abort()`

**Auto-scroll:** `useEffect` on `[messages, streamingText]` calls `messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })`.

## Deviations from Plan

None — plan executed exactly as written.

## Known Stubs

None. ChatPanel wires directly to `useSession()` which holds real session state. BookPicker fetches real `/api/books` endpoint. No hardcoded mock data or placeholder text in data paths.

## Self-Check: PASSED

- `components/BookPicker.tsx` exists: FOUND
- `components/ChatPanel.tsx` exists: FOUND
- Commit `4ea12e6` (feat(03-04): create BookPicker component): FOUND
- Commit `4b7ae86` (feat(03-04): create ChatPanel component): FOUND
- `npx tsc --noEmit`: 0 errors
