# Project Research Summary

**Project:** Manuscrito Editor — Claude Agent SDK streaming chat milestone
**Domain:** AI-powered manuscript editor with persistent Claude Code CLI session via web frontend
**Researched:** 2026-03-27
**Confidence:** HIGH

## Executive Summary

This milestone adds a persistent Claude Code CLI chat interface to an existing Next.js 16 + React 19 manuscript editor. The product belongs to a well-defined reference class — tools like claude-code-webui, Cursor Composer, and Windsurf Cascade — where the primary pattern is: browser sends prompts via HTTP POST, server runs a Claude Code session, streams tokens back over SSE, and a file watcher pushes file-change events to the reader in real time. The `@anthropic-ai/claude-agent-sdk` is the authoritative approach; it IS the Claude Code engine as a library, not a wrapper, and handles session management, tool execution, and typed streaming natively. The only additional dependencies are chokidar v5 for file watching and native Web Streams for SSE transport.

The recommended architecture is three layers: browser components (ChatPanel, Reader, Sidebar, SessionContext), Next.js API route handlers (POST /api/chat for streaming, GET /api/events for file-change SSE), and module-level Node.js singletons (SessionStore Map, FileWatcher, EventBus). The Agent SDK manages its own Claude child process per `query()` call — there is no long-lived process to manage between messages. Sessions are resumed via `resume: sessionId` across turns, with session IDs stored in React state and a server-side Map. This is appropriate for the project's single-user, local-only constraints.

The dominant risk category is session lifecycle: Claude Code processes can outlive the Next.js server on hot reload, MCP server subprocesses can multiply per session, and tab close does not reliably kill sessions. These are known, documented issues with concrete prevention strategies. The second risk category is streaming correctness: Next.js route handlers buffer unless you use the ReadableStream push pattern explicitly. Both risks are mitigated by patterns documented in detail in PITFALLS.md and are best addressed in Phase 1 and Phase 2 before any UI work.

---

## Key Findings

### Recommended Stack

The existing stack (Next.js 16.2.1, React 19, Tailwind 4, Node.js 24) requires no changes. Two new dependencies are needed: `@anthropic-ai/claude-agent-sdk ^0.2.86` (the Claude Code engine as a programmatic SDK) and `chokidar ^5.0.0` (file watching with Windows reliability). SSE transport uses native browser `EventSource` and Next.js `ReadableStream` — no additional packages. Session storage uses an in-process `Map` — no Redis or SQLite required for single-user local use.

**Core technologies:**
- `@anthropic-ai/claude-agent-sdk`: Programmatic Claude Code sessions — typed async iterator, built-in `resume: sessionId`, `cwd` option, `permissionMode: 'acceptEdits'`, `AbortController` support, `PostToolUse` hooks
- Native SSE (`EventSource` + `ReadableStream`): Streaming transport — unidirectional server-to-browser, no separate WebSocket server required, native to Next.js Route Handlers
- `chokidar v5`: File watching — reliable on Windows 11 where `fs.watch` is not, ESM-only, Node.js 24 compatible
- `Map<sessionId, {...}>` (in-process): Session registry — zero overhead for single-user local app, GC entries older than 24h

### Expected Features

The MVP is: "talk to Claude Code and see it edit your manuscript live." All table stakes features map directly to the SDK capabilities already researched. The differentiator is the side-by-side manuscript reader + chat layout, which no generic Claude Code web UI provides.

**Must have (table stakes for MVP):**
- Streaming token output — SSE from backend; every modern AI chat streams
- Working directory selection (book picker) — Claude Code needs `cwd`
- Persistent Claude Code session per browser tab — `resume: sessionId` on every turn
- Abort/cancel in-progress generation — SDK supports `AbortController`
- Tool call display inline — users need to see what Claude is doing
- File watcher → auto-refresh reader — core value prop; chokidar + SSE push
- Current chapter as context sent with each message — low effort, high relevance

**Should have (differentiators, not blocking MVP):**
- Side-by-side reader + chat layout — unique to this product, already mostly done
- Word-level diff view on file changes — DiffView exists, wire to file-change events
- Book-genesis skill awareness — surface skills as slash commands in chat UI
- Tool permission UI per session — expose `permissionMode` as a session setting

**Defer (v2+):**
- Session resume after browser hard refresh — complex, low-frequency need
- Manuscript-manager state display — useful but not core loop
- Multiple simultaneous Claude sessions — not needed for solo use
- Voice input, WYSIWYG editor, collaboration — explicitly out of scope

### Architecture Approach

Three layers, clearly separated. Browser layer: `ChatPanel` (prompt input + SSE consumer), `Reader` (re-fetches on file-change events), `Sidebar` (sets active book/chapter in context), `SessionContext` (holds `sessionId`, `bookPath`, `activeChapter` in React state). API layer: `POST /api/chat` runs `query()` and streams tokens as SSE, `GET /api/events` is a persistent SSE keep-alive for file-change notifications, `POST /api/session` creates/destroys session entries. Server singletons: `SessionStore` (Map), `FileWatcher` (chokidar), `EventBus` (Node.js EventEmitter). The Agent SDK does NOT require a persistent process — each `query()` starts and stops its own Claude child; `resume: sessionId` restores context from disk JSONL files.

**Major components:**
1. `lib/session-store.ts` — Map-based session registry; singleton; GC via `lastActive` timestamp
2. `lib/file-watcher.ts` — chokidar singleton; emits `file-change` events on EventBus; lazy-adds book paths
3. `lib/event-bus.ts` — Node.js EventEmitter singleton; decouples FileWatcher from SSE route handlers
4. `POST /api/chat` — query() integration, SSE streaming, session resume, abort signal cleanup
5. `GET /api/events` — persistent SSE per tab; subscribes to EventBus; 15s heartbeat
6. `ChatPanel` — message list, text input, EventSource consumer, token render
7. `SessionContext` — React context holding `sessionId`, `bookPath`, `activeChapter`

### Critical Pitfalls

1. **Claude Code processes outliving Next.js hot reload** — Module-level singleton Map for session tracking; register `SIGTERM`/`SIGINT`/`exit` cleanup handlers; on Windows use `taskkill /F /PID` because `child.kill()` does not propagate to grandchildren. Address in Phase 1 before any other work.

2. **Next.js route handler buffering kills streaming** — Use `ReadableStream` with a `start(controller)` push pattern, NOT `async function → return Response`. Export `dynamic = 'force-dynamic'` and `runtime = 'nodejs'` on every streaming route. Never `await` the full Claude response before writing to the controller. Validate in Phase 2 before building UI.

3. **MCP server subprocesses multiplying per session** — Enforce maximum 1 active session per browser tab server-side. Design session teardown to be explicit and synchronous before creating a new one. Known SDK bug (GitHub #29688).

4. **Tab close does not reliably kill sessions** — Implement server-side heartbeat: browser pings every 15s, server marks `lastSeen`, a `setInterval` terminates sessions with `lastSeen > 30s`. Use `keepalive: true` on beacon fetch in `beforeunload`.

5. **chokidar false positives on Windows (LastAccessTime)** — Use `awaitWriteFinish: { stabilityThreshold: 500, pollInterval: 100 }` to filter read-induced false events and partial-write states. Debounce reader refresh by 500ms on the client side.

---

## Implications for Roadmap

Based on research, suggested phase structure mirrors the dependency chain in ARCHITECTURE.md:

### Phase 1: Foundation — Server Infrastructure

**Rationale:** All subsequent phases depend on session management, file watching, and the event bus. These have no UI dependencies and can be tested with simple scripts. The most dangerous pitfalls (process leaks, MCP accumulation) must be addressed here before any UI is layered on.
**Delivers:** `lib/session-store.ts`, `lib/file-watcher.ts`, `lib/event-bus.ts`; session lifecycle with cleanup handlers; chokidar configured with `awaitWriteFinish`
**Addresses features:** Working directory selection (backend), session persistence, file watching infrastructure
**Avoids pitfalls:** Process leak (#1), MCP multiplication (#2), Windows chokidar false positives (#9), rapid-write stale reads (#10)

### Phase 2: API Layer — Streaming + Events

**Rationale:** The streaming route and event SSE are independently testable with `curl`. Streaming correctness must be validated before building a UI that depends on it. The abort/disconnect handling must be airtight before users can trigger it.
**Delivers:** `POST /api/chat` (query() + SSE streaming + resume), `GET /api/events` (file-change SSE + heartbeat), `POST /api/session`
**Uses:** `@anthropic-ai/claude-agent-sdk`, `ReadableStream`, Web Streams API
**Avoids pitfalls:** Next.js buffering (#3), backpressure (#4), ResponseAborted (#12), debug output pollution (#13), rate limit blank stream (#14)

### Phase 3: Browser Layer — ChatPanel + Session Context

**Rationale:** With working API routes, the browser layer can be built and tested against real Claude responses. Layout change from Panel to ChatPanel is low-risk since ChatPanel replaces an existing slot.
**Delivers:** `SessionContext`, `ChatPanel` component, `EventSource` consumer, message list with streaming tokens, abort button, tool call display, session init loading state
**Addresses features:** Streaming token output, abort/cancel, tool call display, "starting session..." vs "generating..." state, working directory picker in UI
**Avoids pitfalls:** Startup latency misread as hang (#5), duplicate requests from impatient users

### Phase 4: Integration — Reader + Sidebar Wiring

**Rationale:** Final wiring of all components into the live editing loop. File-change events connect the agent's edits to the reader refresh. Sidebar navigation updates the session context. FloatingToolbar pre-fills chat with selected text.
**Delivers:** Reader auto-refresh on file-change events, Sidebar → SessionContext updates on book/chapter switch, FloatingToolbar → ChatPanel pre-fill, removal/hiding of old SuggestionPanel / RewritePanel
**Addresses features:** Auto-refresh reader (core value prop), current chapter context awareness, side-by-side layout complete
**Avoids pitfalls:** Encoding issues on Windows (#15) — validate UTF-8 in `/api/chapter` reads

### Phase Ordering Rationale

- Foundation before API: no streaming route can be built safely without the session cleanup handlers in place
- API before UI: streaming correctness is non-obvious in Next.js and must be validated independently of React rendering
- ChatPanel before Reader wiring: renders correctly with mock events before real file-change events are plumbed
- Pitfalls #1, #2, #3 are the three that cause rewrites if discovered late — all are in Phase 1 or Phase 2

### Research Flags

Phases with standard, well-documented patterns (can skip `/gsd:research-phase`):
- **Phase 1 (Foundation):** Session store, EventEmitter, chokidar setup — all patterns are standard Node.js with verified references
- **Phase 3 (Browser):** React context + EventSource chat UI — established patterns, claude-code-webui reference implementation available

Phases that may benefit from targeted research during planning:
- **Phase 2 (API Layer):** Verify current behavior of Next.js 16.2.x `ReadableStream` + `force-dynamic` in production mode (research was done against dev mode docs; differences exist). Check AGENTS.md warning about Next.js breaking changes.
- **Phase 4 (Integration):** DiffView wiring to file-change events — the DiffView component exists but its API surface was not researched; may need a quick read of the component before wiring.

---

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | HIGH | All core packages verified from official Anthropic SDK docs and npm; SDK version confirmed; chokidar v5 ESM compatibility with Node 24 confirmed |
| Features | HIGH for AI chat patterns; MEDIUM for manuscript-specific UX | AI agent chat patterns verified against live reference implementations (claude-code-webui, Windsurf). Manuscript editor feature expectations inferred from domain knowledge rather than user research. |
| Architecture | HIGH | Patterns verified from official SDK sessions/typescript docs; Next.js SSE patterns from Upstash production guide; EventEmitter singleton is standard Node.js |
| Pitfalls | HIGH | All critical pitfalls backed by specific GitHub issue numbers or official Next.js discussions; Windows-specific issues verified against Windows 11 dev environment |

**Overall confidence:** HIGH

### Gaps to Address

- **Next.js 16.2.x streaming behavior in production mode**: Research confirmed the `ReadableStream` pattern in dev mode docs, but AGENTS.md warns that this version has breaking changes from known Next.js. Validate streaming route with `next build && next start` before Phase 2 is considered done.
- **DiffView component API**: The existing `DiffView` component was not inspected during research. Read its props and integration pattern before Phase 4 wires it to file-change events.
- **`@anthropic-ai/claude-agent-sdk` vs `@anthropic-ai/claude-code`**: Both packages exist; STACK.md confirms the programmatic SDK is `claude-agent-sdk` (not `claude-code`). Verify the package name resolves correctly in `npm install` output before Phase 1 begins — the naming is a known source of confusion.
- **`settingSources: ['user']` with book-genesis skills**: Research confirmed this loads `~/.claude/` skills, but the exact skill names/commands available in the current installation were not enumerated. Verify before Phase 3 surfaces them as slash commands.

---

## Sources

### Primary (HIGH confidence)
- [Claude Agent SDK — Overview](https://platform.claude.com/docs/en/agent-sdk/overview) — SDK architecture, query() API
- [Claude Agent SDK — TypeScript Reference](https://platform.claude.com/docs/en/agent-sdk/typescript) — full Options interface, permissionMode, settingSources, hooks
- [Claude Agent SDK — Sessions Guide](https://platform.claude.com/docs/en/agent-sdk/sessions) — resume vs continue, sessionId lifecycle, cwd behavior
- [Claude Agent SDK — Skills Guide](https://platform.claude.com/docs/en/agent-sdk/skills) — settingSources: ["user"] for ~/.claude/skills/
- [npm: @anthropic-ai/claude-agent-sdk](https://www.npmjs.com/package/@anthropic-ai/claude-agent-sdk) — v0.2.86 confirmed
- [npm: chokidar](https://www.npmjs.com/package/chokidar) — v5.0.0 confirmed, ESM-only, Node 20+ requirement
- [Next.js 16 route.md](node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/route.md) — ReadableStream streaming pattern in Route Handlers

### Secondary (MEDIUM confidence)
- [GitHub: sugyan/claude-code-webui](https://github.com/sugyan/claude-code-webui) — reference implementation for session management, streaming, project picker
- [GitHub: siteboon/claudecodeui](https://github.com/siteboon/claudecodeui) — multi-session and session scoping patterns
- [Upstash: SSE + LLM streaming in Next.js](https://upstash.com/blog/sse-streaming-llm-responses) — production SSE pattern
- [Hackernoon: Streaming in Next.js 15 — WebSockets vs SSE](https://hackernoon.com/streaming-in-nextjs-15-websockets-vs-server-sent-events) — SSE pattern rationale
- [Node.js Backpressuring in Streams](https://nodejs.org/en/learn/modules/backpressuring-in-streams) — backpressure prevention

### Primary (Pitfalls — HIGH confidence)
- [Claude Code GitHub Issues #771](https://github.com/anthropics/claude-code/issues/771) — process spawn issues
- [Claude Code GitHub Issues #29688](https://github.com/anthropics/claude-code/issues/29688) — MCP process multiplication (known SDK bug)
- [Claude Code GitHub Issues #2166](https://github.com/anthropics/claude-code/issues/2166) — SDK startup latency
- [Next.js Discussion #48682](https://github.com/vercel/next.js/discussions/48682) — client disconnect detection in route handlers
- [Next.js Discussion #61972](https://github.com/vercel/next.js/discussions/61972) — SSE ResponseAborted error
- [Chokidar Issues #750](https://github.com/paulmillr/chokidar/issues/750) — Windows LastAccessTime false positives

---
*Research completed: 2026-03-27*
*Ready for roadmap: yes*
