---
phase: 03-chat-ui
plan: "02"
subsystem: components
tags: [session, context, sse, streaming, react, file-events, heartbeat]
dependency_graph:
  requires:
    - lib/chat-types.ts (SSEEvent, ChatMessage, ToolCall, detectSkill)
    - components/EditorProvider.tsx (useEditor, triggerRefresh)
    - app/api/session/route.ts (POST/DELETE lifecycle)
    - app/api/chat/route.ts (POST SSE streaming)
    - app/api/events/route.ts (GET EventSource)
    - app/api/heartbeat/route.ts (POST keepalive)
  provides:
    - components/SessionContext.tsx (SessionProvider, useSession hook)
  affects:
    - Plans 03, 04, 05 — ChatPanel and layout consume SessionProvider + useSession
tech_stack:
  added: []
  patterns:
    - fetch + ReadableStream getReader() for POST SSE (not EventSource)
    - EventSource for GET SSE only
    - useRef for stable tabId (no re-renders on assignment)
    - streamingTextRef synced via useEffect to bridge async state closure
    - Per-turn AbortController stored in ref (replaced each sendMessage call)
    - Pending tool calls and skills accumulated in mutable refs per turn
key_files:
  created:
    - components/SessionContext.tsx
  modified: []
decisions:
  - streamingTextRef pattern: useState is async so "done" handler would read stale streamingText; keeping a ref in sync via useEffect lets the done handler read the fully accumulated text without a useReducer rewrite
  - triggerRefresh in useEffect dependency array: ESLint-correct — the function is stable (useCallback in EditorProvider) so no extra re-runs occur
  - startSession resets sessionId/messages on book switch: prevents stale context from prior book leaking into new session
  - AbortError catch commits partial text if any accumulated: avoids losing streamed content when user aborts mid-response
metrics:
  duration: "~2 minutes"
  completed: "2026-03-28T06:35:30Z"
  tasks_completed: 1
  tasks_total: 1
  files_created: 1
  files_modified: 0
---

# Phase 03 Plan 02: SessionContext Summary

**One-liner:** React context provider owning tabId (useRef), heartbeat keepalive, POST /api/session lifecycle, fetch+ReadableStream SSE chat streaming, EventSource file-change subscription routing to triggerRefresh, and full messages/streamingText/isLoading/isColdStart state exposed via useSession hook.

## What Was Built

`components/SessionContext.tsx` — the single source of truth for all chat state. ChatPanel (Plan 04) calls `useSession()` to read messages, streamingText, isLoading, isColdStart and call sendMessage()/abort()/startSession().

### Key implementation details

| Concern | Approach |
|---------|----------|
| tabId stability | `useRef<string>(crypto.randomUUID())` — no re-renders on assignment |
| Heartbeat | `setInterval` 30s on mount, cleared in useEffect cleanup |
| Session creation | Deferred to `startSession(cwd)` — not on mount. Mount only starts heartbeat. |
| Chat SSE | `fetch("/api/chat", { method: "POST", signal })` + `response.body.getReader()` + `TextDecoder` |
| SSE chunk buffering | Accumulate in string, `split("\n\n")`, keep trailing fragment — exact copy from plan |
| File events | `new EventSource("/api/events")` → `triggerRefresh()` from `useEditor()` on `file-change` |
| Streaming state | `streamingText` state + `streamingTextRef` (synced via useEffect) — ref lets done-handler read final accumulated text without stale closure |
| Tool calls per turn | `pendingToolCallsRef` and `pendingSkillsRef` reset on each `sendMessage()`, committed to AssistantMessage on `done` |
| Abort | `abortControllerRef.current?.abort()` — client-side fetch control only |
| Unmount | `DELETE /api/session`, `EventSource.close()`, `clearInterval(heartbeat)` |

### Context shape exposed via useSession()

```typescript
interface SessionContextType {
  tabId: string;
  sessionId: string | null;
  cwd: string | null;
  messages: ChatMessage[];
  streamingText: string;
  isLoading: boolean;
  isColdStart: boolean;
  startSession: (cwd: string) => Promise<void>;
  sendMessage: (text: string) => Promise<void>;
  abort: () => void;
}
```

## Decisions Made

- **streamingTextRef sync pattern:** The `done` SSE event handler needs to read the final accumulated `streamingText`. Because React `setState` is async, the handler would capture stale state in a closure. Solved by keeping `streamingTextRef.current` in sync with `streamingText` via a `useEffect`. The ref is synchronously readable at any point in the event loop.

- **AbortError partial commit:** When user calls `abort()`, if any text has been accumulated in `streamingText`, it is committed as an AssistantMessage with `[aborted]` suffix. This prevents losing whatever Claude had streamed before the abort.

- **startSession resets all session state:** When the user switches books, `setSessionId(null)` and `setMessages([])` are called alongside `setCwd()`. This ensures no stale message history or session ID leaks from a prior book session.

## Deviations from Plan

None — plan executed exactly as written. The `streamingTextRef` pattern was added as Rule 2 (missing critical functionality) to prevent the stale closure bug in the `done` handler, which would cause the final assistant message to always have empty text.

**[Rule 2 - Missing Critical Functionality] streamingTextRef to fix stale closure in done handler**
- **Found during:** Task 1 implementation
- **Issue:** `setStreamingText` is async; the `done` case handler inside `consumeStream` callback captures the initial empty string from the closure, not the accumulated value
- **Fix:** Added `streamingTextRef` kept in sync with `streamingText` via `useEffect`. The `done` handler reads `streamingTextRef.current` instead of the stale state variable.
- **Files modified:** components/SessionContext.tsx
- **Commit:** 229c08c

## Known Stubs

None. SessionContext is pure logic — no UI rendering, no placeholder data.

## Self-Check

- [x] `components/SessionContext.tsx` exists
- [x] `"use client"` is first line
- [x] `useRef.*crypto` matches (tabId in useRef)
- [x] `new EventSource` matches (file events subscription)
- [x] `fetch.*api/chat` matches (POST chat via fetch, not EventSource)
- [x] `split.*\\n\\n` matches (buffer splitting pattern)
- [x] `isColdStart` matches (cold start state tracked)
- [x] `triggerRefresh` matches (calls EditorProvider)
- [x] `export.*SessionProvider` and `export.*useSession` both match (2 exports)
- [x] `npx tsc --noEmit` — 0 errors
- [x] Commit 229c08c exists

## Self-Check: PASSED
