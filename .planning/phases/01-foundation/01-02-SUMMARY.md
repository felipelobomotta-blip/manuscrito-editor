---
phase: 01-foundation
plan: 02
subsystem: infra
tags: [session-store, file-watcher, chokidar, abortcontroller, event-bus, singleton]

requires:
  - phase: 01-foundation plan 01
    provides: EventBus singleton (eventBus, FileChangeEvent) used by file-watcher.ts

provides:
  - In-process session registry (lib/session-store.ts) — createSession/getSession/setSessionId/heartbeat/deleteSession/getAllSessions
  - chokidar file watcher singleton (lib/file-watcher.ts) — watchBook/unwatchBook/closeWatcher, emits file-change on eventBus

affects: [02-chat-api, 03-sse-events, 04-frontend]

tech-stack:
  added: []
  patterns:
    - "Module-level Map singleton for session storage — no external dependency, import-cached by Node.js"
    - "GC interval via setInterval + unref() — won't keep process alive but cleans stale sessions every 15s"
    - "Process cleanup registered at module scope (SIGTERM/SIGINT/exit) — runs once per process start, not per HMR"
    - "chokidar awaitWriteFinish.stabilityThreshold=300 — Windows LastAccessTime guard for reliable .md change detection"
    - "Idempotency guard with watchedPaths Set — second watchBook() call for same path is a no-op"

key-files:
  created:
    - lib/session-store.ts
    - lib/file-watcher.ts
  modified: []

key-decisions:
  - "GC cutoff is 45s idle with 15s interval — aggressive enough to clean zombie sessions without disrupting active work"
  - "cleanupAll() registered as process.on handlers at module scope — safe under HMR because Node module cache is not reset between HMR cycles"
  - "watchedPaths Set is module-scope alongside watcher — prevents duplicate chokidar instances without needing a lock"

patterns-established:
  - "Session lifecycle: createSession on tab open, setSessionId after Agent SDK init, heartbeat every 30s, deleteSession on tab close"
  - "File watcher lifecycle: watchBook on book selection, unwatchBook on book switch, closeWatcher on server shutdown"

requirements-completed: [CHAT-02, CHAT-04]

duration: 1min
completed: 2026-03-28
---

# Phase 01 Plan 02: Session Store and File Watcher Summary

**In-process session registry (Map-based, GC + process cleanup) and chokidar file watcher singleton with Windows-safe awaitWriteFinish config emitting to EventBus**

## Performance

- **Duration:** ~1 min
- **Started:** 2026-03-28T00:11:42Z
- **Completed:** 2026-03-28T00:12:48Z
- **Tasks:** 2
- **Files modified:** 2

## Accomplishments

- SessionEntry Map with full lifecycle management: create, retrieve, update sessionId, heartbeat, delete, GC
- SIGTERM/SIGINT/exit process cleanup handlers abort all AbortControllers and clear the Map — prevents zombie Claude subprocesses
- chokidar watcher with stabilityThreshold=300ms guards against Windows LastAccessTime false positives
- watchBook() is idempotent — second call for same path is a no-op via watchedPaths Set

## Task Commits

1. **Task 1: Create lib/session-store.ts** - `1e5116d` (feat)
2. **Task 2: Create lib/file-watcher.ts** - `e7e3b1c` (feat)

## Files Created/Modified

- `lib/session-store.ts` - In-process session registry with GC interval and process cleanup handlers
- `lib/file-watcher.ts` - chokidar singleton watching .md files, emits file-change events on eventBus

## Decisions Made

- GC interval of 15s / 45s cutoff: balanced between cleaning stale sessions fast and not disrupting active chat turns (which can run 10-30s)
- cleanupAll() at module scope (not inside a Route Handler): safe under Next.js HMR because the Node.js module cache persists across HMR cycles — handlers won't accumulate
- watchedPaths Set maintained alongside the watcher variable: allows idempotency without comparing watcher.getWatched() which is async

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None. TypeScript check passed with zero errors after each file was created.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- lib/session-store.ts is ready for Phase 2 /api/chat route to call createSession, setSessionId, heartbeat, deleteSession
- lib/file-watcher.ts is ready for Phase 2 /api/events SSE route to call watchBook and subscribe to file-change events
- All three Phase 1 infrastructure singletons (EventBus, SessionStore, FileWatcher) are complete and TypeScript-clean

---
*Phase: 01-foundation*
*Completed: 2026-03-28*
