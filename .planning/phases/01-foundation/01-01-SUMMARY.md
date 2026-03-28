---
phase: 01-foundation
plan: 01
subsystem: infra
tags: [event-emitter, chokidar, claude-agent-sdk, next.js, sse, file-watching]

# Dependency graph
requires: []
provides:
  - "eventBus singleton (EventEmitter) available to all server modules"
  - "FileChangeEvent interface for typed file-watch events"
  - "@anthropic-ai/claude-agent-sdk installed and excluded from webpack bundling"
  - "chokidar installed and excluded from webpack bundling"
  - "next.config.ts serverExternalPackages extended with claude-agent-sdk and chokidar"
affects:
  - "01-02 (file-watcher)"
  - "phase-02 (SSE route)"
  - "phase-03 (session manager)"

# Tech tracking
tech-stack:
  added:
    - "@anthropic-ai/claude-agent-sdk@^0.2.86 — programmatic Claude Code sessions"
    - "chokidar@^5.0.0 — reliable file watching on Windows"
  patterns:
    - "serverExternalPackages: prevents webpack bundling of native Node modules"
    - "EventEmitter singleton: module-cached, single instance per Node.js process"
    - "setMaxListeners(50): caps listeners to prevent false memory-leak warnings"

key-files:
  created:
    - "lib/event-bus.ts — EventEmitter singleton + FileChangeEvent type"
  modified:
    - "next.config.ts — serverExternalPackages now includes all three native packages"
    - "package.json — two new dependencies added"

key-decisions:
  - "Module-level singleton pattern for EventBus (no class wrapper, no default export)"
  - "50 listener cap matches expected max concurrent SSE connections"

patterns-established:
  - "Named exports only — no default exports in lib/ modules"
  - "Top-of-file imports, comment block explaining intent at module top"

requirements-completed: []

# Metrics
duration: 2min
completed: 2026-03-28
---

# Phase 1 Plan 01: Install packages and create EventBus singleton

**EventEmitter singleton + FileChangeEvent interface in lib/event-bus.ts with @anthropic-ai/claude-agent-sdk and chokidar installed and excluded from webpack**

## Performance

- **Duration:** ~2 min
- **Started:** 2026-03-28T00:08:32Z
- **Completed:** 2026-03-28T00:09:46Z
- **Tasks:** 2
- **Files modified:** 3

## Accomplishments

- Installed `@anthropic-ai/claude-agent-sdk@^0.2.86` and `chokidar@^5.0.0`
- Extended `next.config.ts` serverExternalPackages to prevent webpack from bundling the two new native modules (preserving existing `@anthropic-ai/sdk` entry)
- Created `lib/event-bus.ts` with named exports: `eventBus` (EventEmitter singleton) and `FileChangeEvent` interface — the shared channel all subsequent modules depend on

## Task Commits

Each task was committed atomically:

1. **Task 1: Install packages and update next.config.ts** - `e2114b9` (feat)
2. **Task 2: Create lib/event-bus.ts singleton** - `e070e57` (feat)

**Plan metadata:** (docs commit follows)

## Files Created/Modified

- `lib/event-bus.ts` — EventEmitter singleton, FileChangeEvent interface, setMaxListeners(50)
- `next.config.ts` — serverExternalPackages extended with @anthropic-ai/claude-agent-sdk and chokidar
- `package.json` — @anthropic-ai/claude-agent-sdk and chokidar added to dependencies
- `package-lock.json` — lockfile updated

## Decisions Made

- Module-level singleton pattern chosen (no class wrapper) — matches Node.js module caching guarantees; safe to import from multiple Route Handlers without creating duplicate instances
- 50 listener cap on setMaxListeners — one per concurrent SSE connection; prevents false Node.js memory-leak warning without masking real leaks

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- `lib/event-bus.ts` is ready to import: `import { eventBus, FileChangeEvent } from '@/lib/event-bus'`
- Plan 02 (file-watcher) can import eventBus immediately — no missing-module error
- Phase 2 SSE route can subscribe to `eventBus.on('file-change', ...)` when built
- Both native packages excluded from webpack via serverExternalPackages — no bundling issues expected

## Self-Check: PASSED

- lib/event-bus.ts: FOUND
- next.config.ts: FOUND
- Commit e2114b9: FOUND
- Commit e070e57: FOUND
- TypeScript compilation: zero errors

---
*Phase: 01-foundation*
*Completed: 2026-03-28*
