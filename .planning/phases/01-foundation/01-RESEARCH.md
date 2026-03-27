# Phase 1: Foundation - Research

**Researched:** 2026-03-27
**Domain:** Node.js server singletons — session store, file watcher, event bus, process cleanup
**Confidence:** HIGH

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01:** One session per browser tab — each tab gets an independent Claude Code session with its own conversation context
- **D-02:** Session spawns immediately when the app opens (not on first message) — eliminates cold start wait when user is ready to type
- **D-03:** Session death and hot-reload behavior — Claude's discretion. Recommended: heartbeat-based detection for tab close, kill+respawn on Next.js hot reload (simpler, safer)
- **D-04:** Working directory = dropdown of known books — scan BOOKS_DIR and present discovered book folders (reuses existing `getBookTree()` from `lib/books.ts`)
- **D-05:** Switching books in sidebar does NOT kill the session — the session continues with prior context, only the reader panel changes. Claude Code's cwd is set at session creation; subsequent book navigation is a reader-only concern.
- **D-06:** Watch the active book's directory only — when user selects a book, watcher targets that folder. Switching books = switch watcher target.
- **D-07:** Events of interest: file content changed, file created, file deleted (all three)
- **D-08:** Full auto-accept — `dangerouslySkipPermissions: true` + `acceptEdits`. Claude edits freely without user confirmation.

### Claude's Discretion
- Session timeout strategy (inactivity-based vs tab-close only)
- Hot reload survival strategy (kill+restart vs preserve)
- EventBus implementation pattern (EventEmitter vs custom pub/sub)
- chokidar configuration for Windows reliability (`awaitWriteFinish`, debounce, ignore patterns)

### Deferred Ideas (OUT OF SCOPE)
None — discussion stayed within phase scope.
</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| CHAT-02 | Session persists across messages within the same browser tab (resume via sessionId) | SessionStore Map keyed by tabId stores sessionId for SDK `resume:` option; no DB needed |
| CHAT-04 | User can select working directory (book folder) before starting a session | `getBookTree()` already scans `BOOKS_DIR`; book selection sets `cwd` on session creation |
</phase_requirements>

---

## Summary

Phase 1 builds three server-side singletons that all subsequent phases depend on: a `SessionStore` (in-process Map tracking tabId → session metadata), a `FileWatcher` (chokidar instance watching the active book directory), and an `EventBus` (Node.js EventEmitter connecting the watcher to Phase 2's SSE routes). No API routes or UI are created here — only the library modules and their cleanup handlers.

The critical constraint is that this runs on Windows 11 with Next.js hot-module reloading (HMR). HMR re-evaluates modules but the Node.js process itself persists, so singletons survive reloads if implemented correctly at module scope. Process cleanup handlers must be registered once and must forcibly kill any Claude child processes to prevent zombie accumulation.

The Agent SDK manages its own child process lifecycle per `query()` call — Phase 1's session store does NOT manage processes. It stores only the `sessionId` string (from the SDK's init message), the `cwd` string, and an `AbortController` instance. The `AbortController` is the kill switch for the in-flight `query()`.

**Primary recommendation:** Build three files — `lib/event-bus.ts`, `lib/session-store.ts`, `lib/file-watcher.ts` — plus `next.config.ts` additions. Register process cleanup as a module-level side effect in `session-store.ts`. Wire `file-watcher.ts` to call `eventBus.emit()`. All three are import-cached module singletons.

---

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `@anthropic-ai/claude-agent-sdk` | `^0.2.86` | Programmatic Claude Code sessions — provides typed `query()` async generator, session resume, AbortController support | Official Anthropic SDK; is Claude Code extracted as a library, not a wrapper |
| `chokidar` | `^5.0.0` | File system watching for manuscript directory changes | Industry standard; handles Windows FSEvents unreliability; `awaitWriteFinish` prevents false positives |
| Node.js `EventEmitter` | built-in (Node 24) | EventBus connecting watcher events to SSE consumers | Zero dependency; import-cached singleton pattern fits perfectly |
| `Map<string, SessionEntry>` | built-in | In-process session registry | Single-user local tool — no external store needed |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `AbortController` | built-in (Node 24) | Cancel in-flight `query()` on tab close or hot reload | Required for clean session teardown without zombie Claude processes |
| `process.on('SIGTERM' / 'exit')` | Node.js built-in | Cleanup handlers for zombie process prevention | Register once at module load in `session-store.ts` |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `EventEmitter` (EventBus) | Custom pub/sub class | No benefit; EventEmitter is battle-tested, typed, has `.once()` / `.removeAllListeners()` for cleanup |
| `Map<>` (SessionStore) | Redis / SQLite | Overkill for single-user local app; adds setup, running service, and connection management |
| chokidar 5 | `fs.watch` native | `fs.watch` on Windows misses events and fires duplicates — not acceptable |

**Installation:**
```bash
npm install @anthropic-ai/claude-agent-sdk chokidar
```

**Version verification (confirmed 2026-03-27):**
- `@anthropic-ai/claude-agent-sdk`: `0.2.86` (latest)
- `chokidar`: `5.0.0` (latest)

---

## Architecture Patterns

### Recommended Project Structure
```
lib/
├── event-bus.ts      # Node.js EventEmitter singleton — shared message channel
├── session-store.ts  # Map<tabId, SessionEntry> + process cleanup handlers
└── file-watcher.ts   # chokidar instance, emits to event-bus on file changes
next.config.ts        # Add @anthropic-ai/claude-agent-sdk to serverExternalPackages
```

No new API routes or UI components in Phase 1. All three files are pure server-side modules.

### Pattern 1: Module-Level Singleton
**What:** Export a single instance created at module evaluation time. Node.js module cache guarantees one instance per process.
**When to use:** EventBus, SessionStore, FileWatcher — all must survive individual request lifecycles and be shared across multiple Route Handlers.
**Example:**
```typescript
// lib/event-bus.ts
import { EventEmitter } from "events";

// Module-level singleton — created once, import-cached
export const eventBus = new EventEmitter();
eventBus.setMaxListeners(50); // one per SSE connection
```

### Pattern 2: SessionStore with AbortController
**What:** Store `{ sessionId, cwd, abortController, lastSeen }` per tabId. The `sessionId` is the string from the Agent SDK init message. The `abortController` is the kill switch for the active `query()`.
**When to use:** Every time a browser tab creates a new Claude session.
**Example:**
```typescript
// lib/session-store.ts
interface SessionEntry {
  sessionId: string;       // from Agent SDK init message (used for resume:)
  cwd: string;             // absolute path to book directory
  abortController: AbortController;
  lastSeen: number;        // Date.now() — used by heartbeat cleanup
}

const sessions = new Map<string, SessionEntry>();

export function createSession(tabId: string, cwd: string): SessionEntry {
  const abortController = new AbortController();
  const entry: SessionEntry = {
    sessionId: "",         // filled after first SDK init message
    cwd,
    abortController,
    lastSeen: Date.now(),
  };
  sessions.set(tabId, entry);
  return entry;
}

export function getSession(tabId: string): SessionEntry | undefined {
  return sessions.get(tabId);
}

export function deleteSession(tabId: string): void {
  const entry = sessions.get(tabId);
  if (entry) {
    entry.abortController.abort();
    sessions.delete(tabId);
  }
}

export function heartbeat(tabId: string): void {
  const entry = sessions.get(tabId);
  if (entry) entry.lastSeen = Date.now();
}

// Stale session cleanup — kills sessions with no heartbeat for 45s
setInterval(() => {
  const cutoff = Date.now() - 45_000;
  for (const [tabId, entry] of sessions) {
    if (entry.lastSeen < cutoff) {
      deleteSession(tabId);
    }
  }
}, 15_000);

// Process-level cleanup — runs on server shutdown and Next.js HMR restart
function cleanupAll(): void {
  for (const [tabId] of sessions) {
    deleteSession(tabId);
  }
}

process.on("SIGTERM", cleanupAll);
process.on("SIGINT", cleanupAll);
process.on("exit", cleanupAll);
```

### Pattern 3: chokidar Singleton with Windows Guards
**What:** One chokidar FSWatcher instance shared across the server. Books are added/removed via `.add()` / `.unwatch()`. Never create multiple watchers.
**When to use:** When a session is created with a `cwd`, `watchBook(cwd)` is called.
**Example:**
```typescript
// lib/file-watcher.ts
import chokidar from "chokidar";
import { eventBus } from "./event-bus";

let watcher: ReturnType<typeof chokidar.watch> | null = null;
const watchedPaths = new Set<string>();

export function watchBook(bookPath: string): void {
  if (watchedPaths.has(bookPath)) return;
  watchedPaths.add(bookPath);

  if (!watcher) {
    watcher = chokidar.watch(bookPath, {
      ignoreInitial: true,
      depth: 3,
      awaitWriteFinish: {
        stabilityThreshold: 300,  // prevents false positives on Windows LastAccessTime
        pollInterval: 100,
      },
      ignored: /(^|[/\\])\..|(node_modules)/,  // ignore dotfiles and node_modules
    });
    watcher.on("change", (filePath) => eventBus.emit("file-change", { path: filePath, type: "change" }));
    watcher.on("add",    (filePath) => eventBus.emit("file-change", { path: filePath, type: "add" }));
    watcher.on("unlink", (filePath) => eventBus.emit("file-change", { path: filePath, type: "unlink" }));
  } else {
    watcher.add(bookPath);
  }
}

export function unwatchBook(bookPath: string): void {
  if (!watcher || !watchedPaths.has(bookPath)) return;
  watcher.unwatch(bookPath);
  watchedPaths.delete(bookPath);
}

export async function closeWatcher(): Promise<void> {
  if (watcher) {
    await watcher.close();
    watcher = null;
    watchedPaths.clear();
  }
}
```

### Pattern 4: next.config.ts serverExternalPackages
**What:** Mark the Agent SDK as a server-external package so Next.js does not attempt to bundle it through webpack. Required for native Node.js modules used by the SDK.
**Example:**
```typescript
// next.config.ts
const nextConfig: NextConfig = {
  serverExternalPackages: [
    "@anthropic-ai/sdk",
    "@anthropic-ai/claude-agent-sdk",  // ADD THIS
    "chokidar",                          // ADD THIS
  ],
};
```

### Anti-Patterns to Avoid
- **Creating watcher inside an API Route Handler:** Route handlers run per-request — a new watcher per request creates leaks. Always use the module-level singleton.
- **Storing AbortController in React state or a cookie:** AbortController is a server-side object. It lives in the Node.js process, indexed by tabId (a string the browser holds).
- **Using `process.on('exit')` alone for cleanup:** `exit` fires only on clean exit — not on SIGKILL or crashes. Register SIGTERM and SIGINT too.
- **chokidar with `persistent: false`:** Default is `persistent: true` (keeps the process alive). Do not override this — the watcher must survive between requests.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| File change detection on Windows | Custom `fs.watch` wrapper with retry logic | chokidar 5 | Windows FSEvents drops events; chokidar has 10+ years of cross-platform normalization |
| Session persistence between messages | JSONL file, SQLite, Redis | In-process Map + Agent SDK's own `~/.claude/projects/` JSONL | SDK already stores conversation state on disk; Map is the lookup index only |
| Inter-module pub/sub | Custom observer registry | Node.js `EventEmitter` | EventEmitter is battle-tested, memory-safe with `setMaxListeners`, has built-in cleanup |
| Process termination on Windows | Node `child.kill()` only | `AbortController.abort()` via SDK | `child.kill()` on Windows does not propagate to grandchildren; the SDK's abort path handles this correctly |

**Key insight:** The Agent SDK manages the Claude process lifecycle. Phase 1 manages only the session _metadata_ (sessionId string, cwd, AbortController). Never try to manage the actual Claude subprocess directly.

---

## Common Pitfalls

### Pitfall 1: Zombie Claude Processes After HMR
**What goes wrong:** Next.js HMR re-evaluates modules. If cleanup handlers are not idempotent module-level registrations, new handlers are registered on each reload without deregistering the old ones. In the worst case, the old Claude process keeps running while a new one is spawned for the same session.
**Why it happens:** `process.on('exit', handler)` accumulates listeners. Each HMR cycle adds another handler.
**How to avoid:** The `session-store.ts` module must be structured so the `setInterval` and `process.on` calls are guarded — either by module cache (they're at the top level and only run once per Node.js process lifetime) or with a `Symbol` flag. Since Next.js HMR keeps the same Node.js process, module-level code runs exactly once per process start.
**Warning signs:** Multiple `claude.exe` or `claude` processes visible in Task Manager after hot reload.

### Pitfall 2: chokidar False Positives from Reader Fetches (Windows LastAccessTime)
**What goes wrong:** On Windows, opening a file for reading updates `LastAccessTime`. chokidar interprets this as a `change` event. The reader's file fetch triggers a change event, which triggers another reader fetch — infinite loop.
**Why it happens:** Windows filesystem metadata behavior differs from Linux/macOS.
**How to avoid:** Use `awaitWriteFinish: { stabilityThreshold: 300 }`. This requires write activity to persist for 300ms before emitting — read-only access does not sustain that pattern and is filtered out.
**Warning signs:** Reader panel flickering in a loop with no actual file edits occurring.

### Pitfall 3: Rapid Incremental Writes Show Partial Chapter Content
**What goes wrong:** Claude writes a chapter file in multiple small operations. chokidar fires on the first write. Reader fetches the file, gets partial content, displays truncated prose.
**Why it happens:** Streaming writes are not atomic — the file exists but is incomplete between writes.
**How to avoid:** `awaitWriteFinish.stabilityThreshold: 300` (same config as above). Also debounce the reader refresh trigger server-side by at least 300ms.
**Warning signs:** Reader shows cut-off sentences that later complete on the next refresh.

### Pitfall 4: Multiple chokidar Watchers Created
**What goes wrong:** `watchBook()` is called from an API route handler on each request. Each call creates a new `chokidar.watch()` instance. After 10 chapter loads, 10 watcher processes are running against the same directory.
**Why it happens:** The singleton guard (`if (watchedPaths.has(bookPath)) return`) is bypassed if `watchBook` is not using a module-level variable.
**How to avoid:** The `watcher` and `watchedPaths` variables in `file-watcher.ts` MUST be `let`/`const` at module scope, not inside a function or class that gets re-instantiated.
**Warning signs:** `watcher.on('change')` fires multiple times for a single file save.

### Pitfall 5: Missing `serverExternalPackages` Causes webpack Bundling Errors
**What goes wrong:** Without `serverExternalPackages`, Next.js attempts to bundle `@anthropic-ai/claude-agent-sdk` through webpack. The SDK uses native Node.js binaries (`.node` files) and dynamic requires that webpack cannot resolve. Build fails or runtime throws `MODULE_NOT_FOUND`.
**Why it happens:** Next.js 16 bundles server code by default for edge compatibility.
**How to avoid:** Add both `@anthropic-ai/claude-agent-sdk` and `chokidar` to `serverExternalPackages` in `next.config.ts` before installing and testing either package.
**Warning signs:** Build error referencing `@anthropic-ai/claude-agent-sdk` in a webpack context, or `Error: Cannot find module` for `.node` binary files.

---

## Code Examples

### Session Store — Full Module
```typescript
// lib/session-store.ts
// Source: ARCHITECTURE.md + PITFALLS.md (this project's research)

interface SessionEntry {
  sessionId: string;        // populated after Agent SDK init message
  cwd: string;              // absolute path to book directory (set at creation)
  abortController: AbortController;
  lastSeen: number;         // ms timestamp — updated by heartbeat pings
}

const sessions = new Map<string, SessionEntry>();

export function createSession(tabId: string, cwd: string): SessionEntry {
  // Abort any existing session for this tabId (defensive — handles HMR respawn)
  deleteSession(tabId);
  const entry: SessionEntry = {
    sessionId: "",
    cwd,
    abortController: new AbortController(),
    lastSeen: Date.now(),
  };
  sessions.set(tabId, entry);
  return entry;
}

export function getSession(tabId: string): SessionEntry | undefined {
  return sessions.get(tabId);
}

export function setSessionId(tabId: string, sessionId: string): void {
  const entry = sessions.get(tabId);
  if (entry) entry.sessionId = sessionId;
}

export function heartbeat(tabId: string): void {
  const entry = sessions.get(tabId);
  if (entry) entry.lastSeen = Date.now();
}

export function deleteSession(tabId: string): void {
  const entry = sessions.get(tabId);
  if (entry) {
    entry.abortController.abort();
    sessions.delete(tabId);
  }
}

export function getAllSessions(): Map<string, SessionEntry> {
  return sessions;
}

// Stale session GC — fires every 15s, kills sessions idle for 45s
const gcInterval = setInterval(() => {
  const cutoff = Date.now() - 45_000;
  for (const [tabId, entry] of sessions) {
    if (entry.lastSeen < cutoff) {
      deleteSession(tabId);
    }
  }
}, 15_000);
gcInterval.unref(); // do not keep process alive just for GC

// Process cleanup — runs on all shutdown paths
function cleanupAll(): void {
  clearInterval(gcInterval);
  for (const [tabId] of sessions) {
    deleteSession(tabId);
  }
}

process.on("SIGTERM", cleanupAll);
process.on("SIGINT",  cleanupAll);
process.on("exit",    cleanupAll);
```

### EventBus — Full Module
```typescript
// lib/event-bus.ts
// Source: Node.js EventEmitter docs (built-in)

import { EventEmitter } from "events";

export interface FileChangeEvent {
  path: string;             // absolute path to changed file
  type: "change" | "add" | "unlink";
}

// Module-level singleton — one instance per Node.js process
export const eventBus = new EventEmitter();

// Cap at 50 listeners (one per SSE connection) — avoids Node memory leak warning
eventBus.setMaxListeners(50);
```

### File Watcher — Full Module
```typescript
// lib/file-watcher.ts
// Source: chokidar README (v5.0.0), PITFALLS.md sections 9 and 10

import chokidar from "chokidar";
import { eventBus, type FileChangeEvent } from "./event-bus";

let watcher: ReturnType<typeof chokidar.watch> | null = null;
const watchedPaths = new Set<string>();

function onFsEvent(type: FileChangeEvent["type"]) {
  return (filePath: string) => {
    // Only emit for .md files — ignore lock files, temp files, etc.
    if (!filePath.endsWith(".md")) return;
    eventBus.emit("file-change", { path: filePath, type } satisfies FileChangeEvent);
  };
}

export function watchBook(bookPath: string): void {
  if (watchedPaths.has(bookPath)) return;
  watchedPaths.add(bookPath);

  if (!watcher) {
    watcher = chokidar.watch(bookPath, {
      ignoreInitial: true,
      depth: 3,
      awaitWriteFinish: {
        stabilityThreshold: 300,
        pollInterval: 100,
      },
      ignored: /(^|[/\\])\..|(node_modules)/,
    });
    watcher.on("change", onFsEvent("change"));
    watcher.on("add",    onFsEvent("add"));
    watcher.on("unlink", onFsEvent("unlink"));
  } else {
    watcher.add(bookPath);
  }
}

export function unwatchBook(bookPath: string): void {
  if (!watcher || !watchedPaths.has(bookPath)) return;
  watcher.unwatch(bookPath);
  watchedPaths.delete(bookPath);
}

export async function closeWatcher(): Promise<void> {
  if (watcher) {
    await watcher.close();
    watcher = null;
    watchedPaths.clear();
  }
}
```

### next.config.ts Update
```typescript
// next.config.ts
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: [
    "@anthropic-ai/sdk",
    "@anthropic-ai/claude-agent-sdk",
    "chokidar",
  ],
};

export default nextConfig;
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `fs.watch` for file monitoring | chokidar 5 (single dependency: `readdirp`) | chokidar v5 released 2024 | ESM-only, Node 20+ required; matches project's Node 24 runtime |
| chokidar 3 with 11+ dependencies | chokidar 5 with 1 dependency | v5 released 2024 | Leaner install, same API surface |
| Manual stdout parsing of `claude` CLI | `@anthropic-ai/claude-agent-sdk` `query()` | SDK released 2025 | Typed async generator, built-in session resume, AbortController |

**Deprecated/outdated:**
- `fs.watch` direct usage: Unreliable on Windows — replaced by chokidar.
- `child_process.spawn('claude', ...)` pattern: Still works but the SDK is preferred for typed message stream and clean abort.

---

## Open Questions

1. **AbortController behavior on Windows when `query()` is aborted mid-stream**
   - What we know: The Agent SDK accepts `abortController` and the SDK docs state abort cancels the query.
   - What's unclear: Whether abort cleanly terminates the underlying Claude subprocess on Windows, or requires an additional `taskkill` call.
   - Recommendation: Test abort behavior on Windows in Phase 1 verification. If the process survives abort, add a fallback `taskkill /F /PID` for Windows.

2. **Module re-evaluation during Next.js HMR — does singleton survive?**
   - What we know: Node.js module cache (`require.cache`) persists across HMR for server-side code in Next.js. Module-level code runs once per Node.js process start.
   - What's unclear: Whether Next.js 16.2.x's Turbopack (if enabled) has different module caching semantics.
   - Recommendation: Test by logging a unique timestamp at module load in `session-store.ts` and verifying it only appears once across multiple HMR cycles. If re-evaluation occurs, wrap in a `globalThis` guard.

3. **`getBookTree()` dependency on `getSuggestionsForChapter()` in books.ts**
   - What we know: `getBookTree()` calls `getSuggestionsForChapter()` from `lib/suggestions.ts`. The working directory dropdown will call `getBookTree()`.
   - What's unclear: Whether `getSuggestionsForChapter()` has side effects or slow I/O that would make it undesirable to call at session creation time.
   - Recommendation: Session creation only needs the book path, not chapter suggestion counts. Consider a lightweight `getBookDirs()` function that only scans `BOOKS_DIR` for subdirectories — skip the chapter/suggestion scan for the working directory dropdown.

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js | All server singletons | ✓ | 24.13.0 | — |
| `@anthropic-ai/claude-agent-sdk` | SessionStore (AbortController target) | not yet installed | — | Install: `npm install @anthropic-ai/claude-agent-sdk` |
| `chokidar` | FileWatcher | not yet installed | — | Install: `npm install chokidar` |
| `@anthropic-ai/sdk` | Already in project | ✓ | 0.80.0 | — |
| `next` | Framework | ✓ | 16.2.1 | — |

**Missing dependencies with no fallback:**
- `@anthropic-ai/claude-agent-sdk` — required; install before writing `session-store.ts` (used for type imports)
- `chokidar` — required; install before writing `file-watcher.ts`

**Missing dependencies with fallback:**
- None.

---

## Project Constraints (from CLAUDE.md)

| Directive | Impact on Phase 1 |
|-----------|------------------|
| Keep existing stack (Next.js 16, React 19, Tailwind 4) | No framework changes — only add `lib/*.ts` files and update `next.config.ts` |
| `@anthropic-ai/claude-agent-sdk ^0.2.86` | Use this version; confirmed as current on npm |
| chokidar `^5.0.0` | ESM-only; Node 24 is compatible; no CommonJS require |
| `serverExternalPackages` pattern already in `next.config.ts` | Extend existing array — do not replace |
| `settingSources: ["user"]` | Set at query() time (Phase 2), not in Phase 1 — but the SessionStore must store `cwd` to support this |
| `permissionMode: "acceptEdits"` | Set at query() time (Phase 2) — Phase 1 stores session metadata only |
| Single user, local only | In-process Map is appropriate — no Redis/SQLite |
| Windows 11 dev environment | chokidar `awaitWriteFinish` mandatory; process cleanup requires testing abort behavior |
| `BOOKS_DIR` env pattern from `lib/books.ts` | Reuse for working directory dropdown — do not hardcode paths |
| GSD workflow enforcement | Do not edit files outside GSD workflow context |

---

## Sources

### Primary (HIGH confidence)
- `.planning/research/STACK.md` — SDK integration patterns, versions, installation, session lifecycle (verified 2026-03-27)
- `.planning/research/ARCHITECTURE.md` — Component boundaries, singleton patterns, data flow, session store design (verified 2026-03-27)
- `.planning/research/PITFALLS.md` — Windows zombie processes (P1), chokidar false positives (P9), rapid writes (P10), HMR process leak patterns (verified 2026-03-27)
- `lib/books.ts` (codebase) — `getBookTree()`, `BOOKS_DIR` pattern, `getChapterPath()` — direct code inspection
- `next.config.ts` (codebase) — existing `serverExternalPackages` pattern — direct code inspection
- `components/EditorProvider.tsx` (codebase) — `refreshKey` / `triggerRefresh()` mechanism — direct code inspection
- npm registry: `@anthropic-ai/claude-agent-sdk@0.2.86` confirmed current (2026-03-27)
- npm registry: `chokidar@5.0.0` confirmed current (2026-03-27)

### Secondary (MEDIUM confidence)
- Node.js EventEmitter docs — `setMaxListeners`, cleanup patterns (stable API)
- chokidar v5 README — `awaitWriteFinish`, `ignoreInitial`, `depth` options

### Tertiary (LOW confidence)
- Next.js 16 Turbopack HMR module caching behavior (not yet verified against v16.2.x specifically)

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — versions confirmed on npm, packages verified against project constraints
- Architecture: HIGH — patterns derived from project's own ARCHITECTURE.md and STACK.md, both verified against official Anthropic docs
- Pitfalls: HIGH — sourced from PITFALLS.md which cross-referenced GitHub issues and official Node.js docs
- Open Questions: MEDIUM — known unknowns flagged for Phase 1 verification steps

**Research date:** 2026-03-27
**Valid until:** 2026-04-27 (stable libraries; SDK is actively maintained so re-check if patch version increments before implementation)
