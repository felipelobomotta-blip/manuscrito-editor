# Architecture Patterns

**Domain:** Next.js web frontend for Claude Agent SDK — persistent session, streaming chat, file watcher
**Researched:** 2026-03-27
**Confidence:** HIGH (SDK docs verified, patterns verified against official sources)

---

## Recommended Architecture

Three distinct layers with clear ownership:

```
Browser
  ├── ChatPanel        — sends prompts, renders streaming tokens
  ├── Reader           — renders markdown, re-fetches on file-change events
  ├── Sidebar          — navigates books/chapters, sets active context
  └── SessionContext   — holds sessionId, activeBook, activeChapter in React state

Next.js API Routes (Node.js process, same process for entire server lifetime)
  ├── POST /api/chat   — starts a query(), streams SSE tokens to browser
  ├── GET  /api/events — persistent SSE connection, emits file-change events
  └── GET  /api/books, /api/chapter  — existing, unchanged

Singleton Services (module-level singletons, initialized once at server startup)
  ├── SessionStore     — Map<sessionId, { bookPath, lastActive }>
  └── FileWatcher      — chokidar instance, emits to EventEmitter bus
```

---

## Component Boundaries

### Browser — React Components

| Component | Responsibility | Communicates With |
|-----------|---------------|-------------------|
| `ChatPanel` | Text input, message list, streaming render | POST /api/chat (SSE stream), SessionContext |
| `Reader` | Markdown render, chapter content display | GET /api/chapter, FileWatcher events via /api/events |
| `Sidebar` | Book/chapter navigation, triggers context change | GET /api/books, SessionContext |
| `SessionContext` | Holds sessionId, activeBook, activeChapter | All components read from it; ChatPanel + Sidebar write to it |
| `EditorProvider` | Existing — panel open/close, refreshKey | Reader (refreshKey still used for manual refresh) |

`Panel`, `RewritePanel`, `SuggestionPanel`, `FloatingToolbar` — remove or keep as dead code; they are superseded by ChatPanel. Do not delete until ChatPanel is stable.

### API Layer — Next.js Route Handlers

| Route | Method | Purpose | Streaming |
|-------|--------|---------|-----------|
| `/api/chat` | POST | Accept prompt + sessionId + bookPath, run `query()`, stream SSE tokens back | YES — SSE |
| `/api/events` | GET | Persistent SSE connection per browser tab; receives file-change notifications | YES — SSE keep-alive |
| `/api/books` | GET | Existing — unchanged | NO |
| `/api/chapter` | GET | Existing — unchanged | NO |
| `/api/session` | POST | Create/destroy session entry in SessionStore | NO |

### Server Singletons (module-level, Node.js process)

| Module | File | Responsibility |
|--------|------|---------------|
| `SessionStore` | `lib/session-store.ts` | Map of sessionId → { bookPath, sessionAgentId, lastActive }. No process management — the Agent SDK manages its own process per `query()` call. |
| `FileWatcher` | `lib/file-watcher.ts` | chokidar instance watching active book directories. Emits events on Node.js EventEmitter bus. |
| `EventBus` | `lib/event-bus.ts` | Node.js EventEmitter singleton. FileWatcher emits to it; /api/events SSE handlers subscribe to it per connection. |

---

## Data Flow

### 1. User sends a chat message

```
Browser ChatPanel
  → POST /api/chat { prompt, sessionId, bookPath }
  → API route calls query() with { cwd: bookPath, resume: sessionId, settingSources: ["user"], allowedTools: ["Skill", "Read", "Write", "Edit", "Bash", ...] }
  → Agent SDK spawns Claude, streams SDKMessage events
  → API route translates each message to SSE data: event
  → Browser ChatPanel reads EventSource, appends tokens to message list
  → When query() ends, API route sends data: [DONE]\n\n
  → API route extracts new sessionId from ResultMessage, returns it in final SSE event
  → ChatPanel stores new sessionId in SessionContext
```

### 2. Claude edits a manuscript file

```
Claude (via Agent SDK) writes to bookPath/chapter.md
  → chokidar detects change event on that path
  → FileWatcher emits { path, bookSlug, chapterSlug } on EventBus
  → /api/events SSE handler receives event, writes data: { type: "file-change", ... }\n\n
  → Browser Reader receives SSE event, re-fetches /api/chapter
  → Reader re-renders with new content
```

### 3. User switches chapter in Sidebar

```
Browser Sidebar → Link navigation → Next.js router
  → New URL /{book}/{chapter}
  → ChapterPage re-renders Reader with new bookSlug + chapterSlug
  → SessionContext.activeChapter updated
  → ChatPanel sends "Context: now editing {chapter}" as system note (optional UX decision)
```

### 4. User selects a new book/working directory

```
Browser Sidebar (or BookSelector component)
  → POST /api/session { action: "new", bookPath }
  → Server creates new sessionId, registers in SessionStore
  → FileWatcher.watch(bookPath) if not already watching
  → Response: { sessionId }
  → SessionContext stores sessionId + bookPath
```

---

## SSE Communication Protocol

### /api/chat SSE event types

```typescript
// Streaming token (assistant is typing)
data: { type: "text", text: "..." }

// Tool use in progress (Claude is reading/editing files)
data: { type: "tool_use", tool: "Edit", input: { file_path: "..." } }

// Query complete — new sessionId for continuation
data: { type: "done", sessionId: "...", result: "..." }

// Error
data: { type: "error", message: "..." }
```

### /api/events SSE event types

```typescript
// File was changed by Claude or externally
data: { type: "file-change", bookSlug: "...", chapterSlug: "...", path: "..." }

// Keep-alive heartbeat (prevent proxy timeout)
data: { type: "ping" }
```

---

## Session Management Strategy

The Agent SDK (v2.1.85, renamed from claude-code SDK) manages conversation history on disk at `~/.claude/projects/<encoded-cwd>/<sessionId>.jsonl`. Key decisions:

**Use `resume: sessionId`** (not `continue: true`) because:
- Multiple books = multiple `cwd` values. `continue: true` only resumes the most recent session in a given directory — it will find the wrong session if user has switched books.
- Explicit sessionId survives process restarts (the server) and tab navigation.

**SessionStore is NOT a process manager.** The Agent SDK starts and stops its own child process per `query()` call. The server does not keep a long-lived Claude process open between messages. Each POST /api/chat call invokes a new `query()` but passes `resume: sessionId` to restore context.

**SessionId lifecycle:**
- Created: first message in a new book context (no prior session)
- Stored: in browser SessionContext (React state) and in `SessionStore` (server map)
- Resumed: every subsequent message in the same conversation
- Abandoned: user switches to a different book (new sessionId created)
- Never explicitly deleted: SDK manages its own files; server SessionStore GCs entries older than 24h

---

## File Watcher Integration

```typescript
// lib/file-watcher.ts — singleton
import chokidar from "chokidar";
import { eventBus } from "./event-bus";

let watcher: chokidar.FSWatcher | null = null;
const watchedPaths = new Set<string>();

export function watchBook(bookPath: string) {
  if (watchedPaths.has(bookPath)) return;
  watchedPaths.add(bookPath);
  if (!watcher) {
    watcher = chokidar.watch(bookPath, { ignoreInitial: true, depth: 2 });
  } else {
    watcher.add(bookPath);
  }
  watcher.on("change", (filePath) => {
    // derive bookSlug + chapterSlug from filePath
    eventBus.emit("file-change", { path: filePath });
  });
}
```

**chokidar** is the right choice over `fs.watch` because:
- `fs.watch` on Windows (the target platform) is unreliable and misses some events
- chokidar wraps `fs.watch` with fallback polling and normalizes events cross-platform
- Already transitively present in the project via Next.js devDependencies (HIGH confidence)

---

## Layout Change: from Panel to Chat

Current layout:
```
[Sidebar 256px] [Reader flex-1] [Panel 400px — conditional]
```

New layout:
```
[Sidebar 256px] [Reader flex-1] [ChatPanel 400px — always visible]
```

`Panel` becomes `ChatPanel`. The old `Panel` conditional visibility (closed/rewrite/suggestion) is replaced by the always-visible chat. The `EditorProvider` `refreshKey` mechanism is retained — file-watcher events trigger `triggerRefresh()` instead of the user manually accepting a suggestion.

The `FloatingToolbar` can remain — selecting text and clicking "Edit" can pre-fill the chat input with the selection as context. This is a low-effort upgrade to the existing feature.

---

## Suggested Build Order (dependency chain)

```
Phase 1 — Foundation (no UI yet)
  1a. Install @anthropic-ai/claude-agent-sdk (separate package from @anthropic-ai/sdk)
  1b. lib/event-bus.ts — EventEmitter singleton
  1c. lib/session-store.ts — Map-based session registry
  1d. lib/file-watcher.ts — chokidar watcher, emits to event-bus

Phase 2 — API layer
  2a. POST /api/chat — query() integration, SSE streaming, session resume logic
  2b. GET /api/events — SSE keep-alive, subscribe to event-bus, heartbeat
  2c. POST /api/session — create/lookup session entries

Phase 3 — Browser layer
  3a. SessionContext — React context holding sessionId, bookPath, activeChapter
  3b. ChatPanel component — message list, input, SSE EventSource consumer
  3c. Wire ChatPanel into layout (replace Panel)
  3d. Wire Reader to /api/events for auto-refresh

Phase 4 — Integration
  4a. Sidebar triggers SessionContext updates on book/chapter switch
  4b. FloatingToolbar pre-fills chat input with selected text
  4c. Remove or hide old SuggestionPanel / RewritePanel
```

Each phase is independently testable. Phase 1 can be verified with a simple test script. Phase 2 can be tested with curl. Phase 3 doesn't depend on a real Claude session for layout work.

---

## Key Architecture Decisions

| Decision | Rationale |
|----------|-----------|
| No long-lived Claude process | Agent SDK manages its own process per query(); resume: sessionId restores context without keeping a process alive between messages. Simplifies cleanup, avoids zombie processes. |
| SSE over WebSocket for streaming | One-directional (server → browser) for both chat and file events. SSE is simpler, works with fetch/EventSource natively, no ws library needed. POST /api/chat is the browser → server direction. |
| Module-level singletons (not in-memory DB) | Single user, local only — no need for Redis or a separate process. Module singletons survive across requests in the same Node.js process. |
| chokidar over fs.watch | Windows platform reliability. chokidar is already in node_modules via Next.js. |
| SessionContext in React state (not URL) | sessionId is transient browser state; should not appear in URL or survive a hard refresh (hard refresh should start a new session naturally). |
| settingSources: ["user"] not ["project"] | Book-genesis skills live in ~/.claude/ (user-level). The manuscript book directory should not be required to have a .claude/skills/ folder. |

---

## Scalability Considerations

This is single-user local. Not relevant. If multi-user ever needed:
- Move SessionStore to a persistent store (SQLite or Redis)
- FileWatcher needs per-user book tracking
- SSE /api/events needs per-user subscription routing
- Agent SDK currently has known issues in some containerized environments (WSL2, Docker) — stay on native Windows for now

---

## Sources

- [Claude Agent SDK Overview](https://platform.claude.com/docs/en/agent-sdk/overview) — HIGH confidence (official docs)
- [Claude Agent SDK TypeScript Reference](https://platform.claude.com/docs/en/agent-sdk/typescript) — HIGH confidence (official docs)
- [Claude Agent SDK Sessions Guide](https://platform.claude.com/docs/en/agent-sdk/sessions) — HIGH confidence (official docs, confirmed resume/continue/cwd behavior)
- [Claude Agent SDK Skills Guide](https://platform.claude.com/docs/en/agent-sdk/skills) — HIGH confidence (confirmed settingSources: ["user"] for ~/.claude/skills/)
- [chokidar npm](https://www.npmjs.com/package/chokidar) — HIGH confidence
- [Next.js SSE patterns](https://upstash.com/blog/sse-streaming-llm-responses) — MEDIUM confidence (community, verified against Next.js App Router behavior)
- SDK version confirmed installed: @anthropic-ai/claude-code 2.1.85 (the CLI); @anthropic-ai/claude-agent-sdk is the separate programmatic SDK to install
