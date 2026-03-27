# Phase 1: Foundation - Context

**Gathered:** 2026-03-27
**Status:** Ready for planning

<domain>
## Phase Boundary

Server-side infrastructure that all other phases build on: session store (managing persistent Claude Code Agent SDK sessions), file watcher (detecting manuscript changes via chokidar), event bus (connecting watchers to SSE consumers), and process cleanup (preventing zombie processes on shutdown/hot-reload). No UI work in this phase.

</domain>

<decisions>
## Implementation Decisions

### Session Lifecycle
- **D-01:** One session per browser tab — each tab gets an independent Claude Code session with its own conversation context
- **D-02:** Session spawns immediately when the app opens (not on first message) — eliminates cold start wait when user is ready to type
- **D-03:** Session death and hot-reload behavior — Claude's discretion. Recommended: heartbeat-based detection for tab close, kill+respawn on Next.js hot reload (simpler, safer)

### Working Directory Selection
- **D-04:** Dropdown of known books — scan BOOKS_DIR and present discovered book folders (reuses existing `getBookTree()` from `lib/books.ts`)
- **D-05:** Switching books in sidebar does NOT kill the session — the session continues with prior context, only the reader panel changes. Claude Code's cwd is set at session creation; subsequent book navigation is a reader-only concern.

### File Watcher Scope
- **D-06:** Watch the active book's directory only — when user selects a book, watcher targets that folder. Switching books = switch watcher target.
- **D-07:** Events of interest: file content changed, file created, file deleted (all three). Covers Claude editing chapters, creating new ones, or removing files.

### Permission Model
- **D-08:** Full auto-accept — `dangerouslySkipPermissions: true` + `acceptEdits`. Claude edits freely without user confirmation. User trusts the agent fully (single-user local tool).

### Claude's Discretion
- Session timeout strategy (inactivity-based vs tab-close only)
- Hot reload survival strategy (kill+restart vs preserve)
- EventBus implementation pattern (EventEmitter vs custom pub/sub)
- chokidar configuration for Windows reliability (`awaitWriteFinish`, debounce, ignore patterns)

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Claude Agent SDK
- `.planning/research/STACK.md` — SDK integration patterns, session lifecycle, `query()` API, `settingSources`, `permissionMode`
- `.planning/research/ARCHITECTURE.md` — Component boundaries, data flow, session store design

### Pitfalls
- `.planning/research/PITFALLS.md` — Windows zombie processes, chokidar false positives, Next.js streaming buffering, SDK cold start

### Existing Code
- `lib/books.ts` — Book/chapter filesystem scanning (reuse `getBookTree()`, `BOOKS_DIR` pattern)
- `components/EditorProvider.tsx` — `refreshKey` + `triggerRefresh()` mechanism for re-rendering reader
- `next.config.ts` — `serverExternalPackages` pattern (add claude-agent-sdk here)

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `getBookTree()` in `lib/books.ts` — scans BOOKS_DIR for books and chapters, returns structured tree. Reuse for working directory dropdown.
- `EditorProvider.triggerRefresh()` — increments `refreshKey` state. File watcher events can trigger this to auto-refresh the reader.
- `BOOKS_DIR` env var pattern — already established for configurable book directory path.

### Established Patterns
- `serverExternalPackages` in `next.config.ts` — pattern for server-only npm packages. Add `@anthropic-ai/claude-agent-sdk` here.
- API routes in `app/api/*/route.ts` — existing pattern for Route Handlers.

### Integration Points
- Session store will be consumed by new API routes (`/api/chat`, `/api/events`, `/api/session`) in Phase 2.
- File watcher events feed into EventBus, which Phase 2's SSE route will subscribe to.
- Book selection (dropdown) connects to existing `getBookTree()` and will set the `cwd` for Claude Code SDK `query()` calls.

</code_context>

<specifics>
## Specific Ideas

No specific requirements — open to standard approaches. Key constraint: must work reliably on Windows (Felipe's dev environment).

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 01-foundation*
*Context gathered: 2026-03-27*
