---
phase: 02-api-layer
plan: 02
subsystem: api
tags: [sse, streaming, claude-agent-sdk, readable-stream, abort-controller, chat]

# Dependency graph
requires:
  - phase: 02-api-layer
    plan: 01
    provides: "Session store (getSession, setSessionId) and file-watcher infrastructure"
  - phase: 01-foundation
    provides: "lib/session-store.ts, lib/event-bus.ts"
provides:
  - "POST /api/chat — streaming SSE chat endpoint using Agent SDK query()"
  - "ReadableStream SSE pattern for Next.js 16 route handlers"
  - "Abort-on-disconnect wiring via request.signal"
  - "Session resume pattern via entry.sessionId || undefined"
affects:
  - phase-03-ui (frontend subscribes to this SSE endpoint for chat)

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "ReadableStream start(controller) pattern for SSE — prevents Next.js buffering"
    - "Fresh AbortController per chat turn — prevents spent-signal on second message"
    - "Discriminated union narrowing on SDKResultMessage subtypes (not !== 'success')"
    - "translateToSSE() null-return for unrecognized SDK messages — silently ignored"

key-files:
  created:
    - app/api/chat/route.ts
  modified: []

key-decisions:
  - "Fresh AbortController per chat turn replaces entry.abortController — entry.abortController gets updated in place so disconnect abort still reaches the session store"
  - "resume: entry.sessionId || undefined — empty string falsy means new session, UUID truthy means resume"
  - "SDKResultError subtype narrowed to explicit union members (not !== success) to satisfy TypeScript discriminated union checks"
  - "translateToSSE returns null for unknown message types — not enqueued, silently ignored"
  - "done event sent after generator exhaustion as catch-all — harmless duplicate if result/success already translated"

patterns-established:
  - "SSE routes: export const dynamic = 'force-dynamic' + export const runtime = 'nodejs' required to prevent Next.js buffering"
  - "Request abort → SDK abort wired via request.signal.addEventListener('abort') inside ReadableStream.start()"

requirements-completed:
  - CHAT-01
  - CHAT-03
  - AGNT-02

# Metrics
duration: 8min
completed: 2026-03-28
---

# Phase 02 Plan 02: Chat Route Summary

**POST /api/chat streaming SSE endpoint translating Agent SDK query() async generator to real-time SSE token events with abort-on-disconnect**

## Performance

- **Duration:** 8 min
- **Started:** 2026-03-28T05:10:00Z
- **Completed:** 2026-03-28T05:18:00Z
- **Tasks:** 1
- **Files modified:** 1

## Accomplishments
- Created `app/api/chat/route.ts` with full streaming SSE implementation
- `POST /api/chat` accepts `{tabId, message}`, validates session exists, streams SDKMessage events as SSE
- HTTP disconnect wired to `abortController.abort()` via `request.signal.addEventListener("abort")`
- Session resume pattern: `resume: entry.sessionId || undefined` (empty string = new session, UUID = resume)
- TypeScript passes cleanly — fixed discriminated union narrowing on `SDKResultMessage` subtypes

## Task Commits

Each task was committed atomically:

1. **Task 1: Chat streaming route with ReadableStream SSE** - `a2c35b9` (feat)

## Files Created/Modified
- `app/api/chat/route.ts` - POST handler that streams Agent SDK query() results as SSE events

## Decisions Made
- Used explicit union members for `SDKResultError` subtype narrowing instead of `!== "success"` — TypeScript requires this for discriminated unions where the error variant's subtype is a separate set from `"success"`
- Fresh `AbortController` per turn replaces `entry.abortController` in-place — old one may be spent; new one is wired to current `request.signal`
- `done` event emitted after generator exhaustion as catch-all — handles generators that end via `result/success` (already translated) and any that exit without emitting a result message

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Fixed TypeScript discriminated union error on SDKResultMessage subtype check**
- **Found during:** Task 1 (TypeScript verification)
- **Issue:** `msg.subtype !== "success"` fails TS type check because `SDKResultError.subtype` is `"error_during_execution" | "error_max_turns" | ...` — no overlap with `"success"` so comparison is flagged as unintentional
- **Fix:** Replaced `msg.subtype !== "success"` with explicit `msg.subtype === "error_during_execution" || msg.subtype === "error_max_turns" || ...`
- **Files modified:** app/api/chat/route.ts
- **Verification:** `npx tsc --noEmit` exits 0 after fix
- **Committed in:** a2c35b9

---

**Total deviations:** 1 auto-fixed (Rule 1 - Bug)
**Impact on plan:** Fix necessary for TypeScript correctness. Behavior unchanged — all error subtypes still produce `{type:"error"}` events.

## Issues Encountered
None beyond the TypeScript discriminated union issue (auto-fixed above).

## Next Phase Readiness
- `POST /api/chat` is ready for Phase 3 UI consumption
- Frontend needs: `EventSource` or `fetch` with streaming to connect to this endpoint
- `POST /api/session` (Plan 01) must be called first to register `tabId` — 404 returned otherwise
- Curl test requires a running dev server (`npm run dev`) and a valid session creation first

---
*Phase: 02-api-layer*
*Completed: 2026-03-28*
