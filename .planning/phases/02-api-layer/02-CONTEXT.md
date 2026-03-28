# Phase 2: API Layer - Context

**Gathered:** 2026-03-28
**Status:** Ready for planning

<domain>
## Phase Boundary

HTTP API routes that deliver streaming chat tokens and file-change events, verifiable with curl before any UI exists. Four new route handlers: `POST /api/chat` (streaming chat via SSE), `GET /api/events` (file-change SSE), `POST /api/session` + `DELETE /api/session` (lifecycle), and `POST /api/heartbeat` (GC keepalive). Consumes Phase 1 infrastructure (SessionStore, EventBus, FileWatcher).

</domain>

<decisions>
## Implementation Decisions

### Chat Streaming
- **D-09:** SSE event format — Claude's discretion. Recommended: JSON structured `{type: 'token'|'tool_call'|'error'|'done', data: ...}` for easy frontend parsing.
- **D-10:** Event types emitted: tokens (text), tool calls (when Claude executes tools), errors (SDK/process), done signal (end of response). All four required.
- **D-11:** `POST /api/chat` accepts `{tabId, message}`, returns SSE stream. Must use `ReadableStream` + `export const dynamic = "force-dynamic"` + `export const runtime = "nodejs"` to prevent Next.js buffering.

### Session Endpoints
- **D-12:** Three session management endpoints:
  - `POST /api/session` — creates session (calls `createSession(tabId, cwd)`), returns `{tabId}`
  - `DELETE /api/session` — ends session (calls `deleteSession(tabId)`)
  - `POST /api/heartbeat` — updates `lastSeen` (calls `heartbeat(tabId)`)
- **D-13:** `GET /api/events` — dedicated SSE route for file-change events, separate from chat stream. Subscribes to EventBus `"file-change"` events and pushes to client. Persistent connection per tab.

### SDK Integration
- **D-14:** System prompt — Claude's discretion. Recommended: light custom prompt mentioning book-genesis skills availability + manuscript editing context. User guides through conversation.
- **D-15:** Skills loading — Claude's discretion. Recommended: `settingSources: ["user"]` minimum to load book-genesis from `~/.claude/`. Add `"project"` if needed.
- **D-16:** First turn uses `query()` with `cwd` from SessionEntry. Subsequent turns use `resume: sessionId` to continue conversation context.
- **D-17:** Permission mode: `dangerouslySkipPermissions: true` (from Phase 1 D-08).

### Abort Behavior
- **D-18:** Abort handling — Claude's discretion. Recommended: call `abortController.abort()` from SessionEntry, which signals the Agent SDK to stop generation. Stream closes cleanly.

### Claude's Discretion
- SSE event JSON schema (exact field names, nesting)
- System prompt content for book-genesis context
- settingSources array composition
- Abort stream close behavior (silent vs event before close)
- Next.js route handler patterns for SSE reliability

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Phase 1 Infrastructure (MUST READ)
- `lib/session-store.ts` — SessionEntry interface, createSession/getSession/setSessionId/heartbeat/deleteSession APIs
- `lib/event-bus.ts` — eventBus singleton, FileChangeEvent interface
- `lib/file-watcher.ts` — watchBook/unwatchBook/closeWatcher APIs

### Research
- `.planning/research/STACK.md` — Agent SDK `query()` API, session resume, settingSources, streaming patterns
- `.planning/research/ARCHITECTURE.md` — SSE route patterns, component boundaries
- `.planning/research/PITFALLS.md` — Next.js streaming buffering (force-dynamic + runtime nodejs), SDK cold start

### Existing Code Patterns
- `app/api/rewrite/route.ts` — existing API route pattern (to be replaced but shows conventions)
- `next.config.ts` — serverExternalPackages already configured

### Phase 1 Context (prior decisions)
- `.planning/phases/01-foundation/01-CONTEXT.md` — D-01 through D-08

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `SessionEntry` from `lib/session-store.ts` — has `sessionId`, `cwd`, `abortController`, `lastSeen`. API routes import and use directly.
- `eventBus` from `lib/event-bus.ts` — SSE events route subscribes to `"file-change"` events.
- `watchBook()`/`unwatchBook()` from `lib/file-watcher.ts` — called when session is created/book is selected.
- Existing `app/api/*/route.ts` patterns — 5 existing routes show the project's API handler conventions.

### Established Patterns
- `serverExternalPackages` in `next.config.ts` — already includes `@anthropic-ai/claude-agent-sdk` and `chokidar`.
- Route Handlers use `NextResponse.json()` for non-streaming, will need `new Response(ReadableStream)` for SSE.

### Integration Points
- `POST /api/chat` → `getSession(tabId)` → `query({cwd, resume, abortSignal})` → stream tokens as SSE
- `GET /api/events` → `eventBus.on("file-change")` → push to SSE client
- `POST /api/session` → `createSession(tabId, cwd)` + `watchBook(cwd)`
- `DELETE /api/session` → `deleteSession(tabId)` + `unwatchBook(cwd)`
- `POST /api/heartbeat` → `heartbeat(tabId)`

</code_context>

<specifics>
## Specific Ideas

No specific requirements — open to standard approaches. Must be curl-verifiable before any UI exists (success criteria from ROADMAP.md).

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 02-api-layer*
*Context gathered: 2026-03-28*
