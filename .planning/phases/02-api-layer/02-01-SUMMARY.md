---
phase: 02-api-layer
plan: 01
subsystem: api-routes
tags: [session, heartbeat, file-watcher, next.js, route-handlers]
status: complete
completed_date: "2026-03-28"
duration_minutes: 2
tasks_completed: 2
tasks_total: 2
files_created: 2
files_modified: 0
key_decisions:
  - "Response.json() used directly (not NextResponse.json) — cleaner, no import from next/server needed for response construction"
  - "getSession() called before deleteSession() in DELETE handler — explicit order enforced to capture cwd before the entry is removed"
  - "heartbeat() is a silent no-op for unknown tabIds — no 404 returned, prevents race condition during tab startup sequence"
requires:
  - lib/session-store.ts
  - lib/file-watcher.ts
provides:
  - POST /api/session
  - DELETE /api/session
  - POST /api/heartbeat
affects:
  - Future: POST /api/chat (needs session to exist before looking up tabId)
  - Future: POST /api/events (SSE stream needs session for cwd lookup)
tech_stack_added: []
tech_stack_patterns:
  - "Route Handler pattern: export async function POST/DELETE(request: NextRequest)"
  - "Response.json() with { status: 400 } for validation errors"
  - "Body parsed via request.json() with optional-property cast for validation"
---

# Phase 02 Plan 01: Session + Heartbeat Routes Summary

Session lifecycle and keepalive endpoints wired to Phase 1 infrastructure — POST/DELETE /api/session and POST /api/heartbeat using createSession/deleteSession/watchBook/unwatchBook/heartbeat.

## What Was Built

Two Next.js App Router route handler files:

- `app/api/session/route.ts` — POST creates a session + starts chokidar file watch; DELETE reads cwd from session before removing it (order-critical), then stops the file watch
- `app/api/heartbeat/route.ts` — POST calls heartbeat() to update lastSeen; silent no-op for unknown tabIds (no 404)

Both files follow the existing project pattern: `NextRequest` as parameter type, `Response.json()` for responses (not `NextResponse.json()`), 400 returns for missing required body params.

## Key Files

**Created:**
- `app/api/session/route.ts` — POST (create) + DELETE (destroy) session lifecycle
- `app/api/heartbeat/route.ts` — POST keepalive, updates lastSeen timestamp

**Not modified:**
- `lib/session-store.ts` — consumed as-is
- `lib/file-watcher.ts` — consumed as-is

## Decisions Made

1. **Response.json() over NextResponse.json()** — The plan spec and existing codebase patterns both use `Response.json()` directly. No behavior difference in Next.js 16 for simple JSON routes; avoids the `NextResponse` import since we already import `NextRequest`.

2. **getSession() before deleteSession() order is explicit** — The DELETE handler has a comment calling this out. The order is load-bearing: `deleteSession()` removes the Map entry and its `cwd`; calling `getSession()` after would return `undefined` and `unwatchBook()` would receive no path.

3. **No 404 for unknown tabId in heartbeat** — Heartbeats may fire during tab startup before `POST /api/session` completes (race condition). A 404 would cause unnecessary client-side errors. The session-store `heartbeat()` function is already a no-op for unknown tabIds; the route mirrors this behavior.

## Deviations from Plan

None — plan executed exactly as written.

## Task Commits

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Session route POST + DELETE | 09cbc97 | app/api/session/route.ts |
| 2 | Heartbeat route POST | f81b303 | app/api/heartbeat/route.ts |

## Verification

- TypeScript: `npx tsc --noEmit` exits 0 (clean, no errors)
- getSession() before deleteSession() order: grep-confirmed, lines 25-26 of session route
- Both files exist on disk: confirmed
- No 404 path in heartbeat route: confirmed absent

## Known Stubs

None. Both route handlers are fully wired to Phase 1 infrastructure.

## Self-Check: PASSED

- app/api/session/route.ts: FOUND
- app/api/heartbeat/route.ts: FOUND
- .planning/phases/02-api-layer/02-01-SUMMARY.md: FOUND
- Commit 09cbc97: FOUND
- Commit f81b303: FOUND
