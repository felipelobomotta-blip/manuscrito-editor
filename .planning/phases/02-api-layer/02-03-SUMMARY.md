---
phase: 02-api-layer
plan: 03
subsystem: api-routes
tags: [sse, events, event-bus, file-watcher, streaming, next.js, route-handlers]
status: complete
completed_date: "2026-03-28"
duration_minutes: 3
tasks_completed: 1
tasks_total: 1
files_created: 1
files_modified: 0
key_decisions:
  - "start() hook (not pull()) used in ReadableStream — EventBus pushes data; start is correct for push-based sources"
  - "fileChangeType field name (not type) — avoids key collision with outer SSE type:'file-change' field"
  - "abort handler on request.signal removes eventBus listener + clears interval — prevents listener accumulation under setMaxListeners(50) cap"
  - "Controller never explicitly closed in normal flow — stream stays open until client disconnects"
requires:
  - lib/event-bus.ts
  - lib/file-watcher.ts
  - app/api/session/route.ts
provides:
  - GET /api/events
affects:
  - components/reader: subscribes to GET /api/events for auto-refresh (Phase 3)
  - FILE-01: reader auto-refresh when Claude edits manuscript files
  - FILE-02: file watcher is active for the session cwd
tech_stack_added: []
tech_stack_patterns:
  - "SSE route: export const dynamic = 'force-dynamic' + runtime = 'nodejs'"
  - "ReadableStream with start(controller) for push-based EventBus subscription"
  - "request.signal.addEventListener('abort') for client disconnect cleanup"
  - "setInterval ping every 30s — proxy keep-alive pattern"
---

# Phase 02 Plan 03: SSE Events Route Summary

Persistent GET /api/events SSE endpoint wired to the EventBus singleton — subscribes on connection open, forwards file-change events to browser, cleans up listener on client disconnect with no leak.

## What Was Built

One Next.js App Router route handler file:

- `app/api/events/route.ts` — GET opens a persistent `ReadableStream` SSE connection, subscribes to `eventBus.on('file-change')`, and pushes each event as `data: {...}\n\n`. A 30-second ping interval prevents proxy/load-balancer timeouts. The `request.signal` abort handler calls `eventBus.off()` and `clearInterval()` on client disconnect — no listener leak under the setMaxListeners(50) cap.

The implementation uses `start(controller)` (not `pull`) because EventBus is push-based — the controller is handed to the EventBus handler and pinInterval, never explicitly closed by the stream logic itself. It stays open until the abort fires.

## Key Files

**Created:**
- `app/api/events/route.ts` — GET SSE endpoint, EventBus subscription, keep-alive ping, disconnect cleanup

**Not modified:**
- `lib/event-bus.ts` — consumed as-is (eventBus singleton, FileChangeEvent interface)
- `lib/file-watcher.ts` — emits file-change events to eventBus, consumed indirectly via event-bus

## Decisions Made

1. **start() not pull() in ReadableStream** — EventBus is push-based: events arrive when files change, not when the consumer requests them. `start()` is the correct hook for external push sources. Using `pull()` would cause events to buffer and only deliver when the consumer pulls, which is wrong for real-time SSE.

2. **fileChangeType field name** — FileChangeEvent has a `.type` field ("change"|"add"|"unlink"). Spreading it into the SSE payload and then setting `type: "file-change"` would lose the original type value in some spreads. Using the explicit name `fileChangeType` makes both fields unambiguous. Frontend reads `event.fileChangeType` for the fs event type.

3. **abort handler pattern for listener cleanup** — Each browser tab open to `GET /api/events` adds one EventBus listener. Without cleanup, tab refreshes accumulate listeners up to the setMaxListeners(50) cap. The `request.signal.addEventListener('abort')` callback fires reliably on tab close, navigation, and explicit disconnect — the canonical Next.js SSE cleanup pattern.

4. **Controller never explicitly closed in normal flow** — The stream stays open indefinitely. Only the abort handler closes it. This is intentional: SSE is a persistent long-lived connection. Closing the controller from `start()` would end the stream immediately.

## Deviations from Plan

None — plan executed exactly as written.

## Task Commits

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | File-change SSE route — persistent EventBus subscription | bd7a6e5 | app/api/events/route.ts |

## Verification

- TypeScript: `npx tsc --noEmit` exits 0 (clean, no errors)
- All acceptance criteria confirmed via grep: dynamic, runtime, GET export, eventBus.on, eventBus.off in abort handler, clearInterval, Content-Type header
- app/api/events/route.ts exists on disk: confirmed

## Known Stubs

None. The SSE route is fully wired to the EventBus singleton. File-change events from chokidar (via file-watcher.ts) flow through eventBus to this route and out to the browser. The route cannot be smoke-tested without a running dev server and an active session (Plan 01 dependency), but all wiring is correct.

## Self-Check: PASSED

- app/api/events/route.ts: FOUND
- .planning/phases/02-api-layer/02-03-SUMMARY.md: FOUND
- Commit bd7a6e5: FOUND
