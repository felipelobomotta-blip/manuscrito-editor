# Domain Pitfalls

**Domain:** Web frontend for CLI tool (Claude Code CLI + Next.js 16 + persistent sessions)
**Researched:** 2026-03-27
**Confidence:** HIGH (verified against official docs, GitHub issues, and current community sources)

---

## Critical Pitfalls

Mistakes that cause rewrites, data loss, or sessions that silently break.

---

### Pitfall 1: Claude Code Processes Outliving the Next.js Dev Server

**What goes wrong:** When the Next.js dev server restarts (hot reload, crash, manual restart), spawned Claude Code child processes are NOT killed. They become zombies — orphaned processes still consuming tokens and holding file locks. On Windows, these orphaned processes can hold CLAUDE.md or manuscript file locks, blocking subsequent writes.

**Why it happens:** `process.on('exit')` is NOT fired on SIGKILL, hard crashes, or `process.exit()` calls with uncaught exceptions. HMR in Next.js dev mode can trigger a module re-evaluation that spawns a new child without ever killing the previous one.

**Consequences:** Multiple Claude Code processes running simultaneously against the same working directory, context conflicts, token burn, impossible-to-debug ghost behavior.

**Prevention:**
- Maintain a module-level Map of `sessionId → ChildProcess` in a singleton module (import-cached, not re-evaluated on HMR)
- Register cleanup on `process.on('SIGTERM')`, `process.on('SIGINT')`, `process.on('exit')`, and `process.on('uncaughtException')`
- On Windows, use `process.kill(pid, 'SIGTERM')` followed by a 500ms grace period, then `taskkill /F /PID <pid>` via a second spawn — `child.kill()` on Windows does not propagate to grandchildren
- Add a `/api/sessions/[id]` DELETE endpoint that is called by the browser `beforeunload` event

**Detection:** PID count creep in Task Manager; `claude` processes visible after server restart.

**Phase:** Session management implementation (Phase 1 of the new milestone).

---

### Pitfall 2: MCP Server Processes Multiplying Per Session

**What goes wrong:** When Claude Code is spawned via the SDK or CLI with MCP servers configured in `~/.claude/claude.json`, Claude Code spawns a separate stdio child process for each MCP server on every new session, even when those MCP servers are configured as HTTP transport. Sessions accumulate → MCP processes accumulate.

**Why it happens:** Known SDK bug (GitHub issue #29688). The Claude Code internals spawn stdio wrappers regardless of transport type configuration.

**Consequences:** 10 sessions = 10+ MCP processes. Memory and handle exhaustion over a long editing session.

**Prevention:**
- Limit active sessions aggressively — maximum 1 per browser tab, enforced server-side
- Poll process count and surface it as a health indicator in dev mode
- Design session teardown to be explicit and synchronous before creating a new session

**Detection:** `tasklist | findstr claude` on Windows showing more claude/node processes than expected tab count.

**Phase:** Session management implementation.

---

### Pitfall 3: Next.js Route Handler Buffering Kills Streaming

**What goes wrong:** Returning a `Response` from a Next.js App Router route handler buffers the entire body until the async function resolves. If the Claude Code SDK loop runs inside the handler and returns a Response at the end, users see nothing for 60+ seconds then get the full dump.

**Why it happens:** Next.js waits for the route handler function to complete before sending the Response to the client unless you explicitly use `ReadableStream` with a `start(controller)` push pattern.

**Consequences:** Zero perceived streaming — the entire value proposition of the feature is lost.

**Prevention:**
- Use `ReadableStream` with a `start(controller)` function, not `async function → return Response`
- Export `export const dynamic = 'force-dynamic'` and `export const runtime = 'nodejs'` on every streaming route
- Test the buffer behavior in dev mode early — it differs from production in subtle ways
- Never `await` the full Claude response before writing to the controller

**Detection:** Network tab shows a single large response chunk instead of a stream of small chunks.

**Phase:** Streaming implementation (first deliverable).

---

### Pitfall 4: No Backpressure Between Child Process stdout and SSE Writer

**What goes wrong:** Claude Code writes to stdout faster than the SSE connection can deliver bytes to the browser. Node.js buffers internally but does not block the child process. Under sustained output (long prose generation), the Node.js process heap grows unbounded.

**Why it happens:** `child.stdout` is a readable stream. When the SSE `ReadableStream` controller is not drained (e.g., slow browser connection, buffering proxy), the pipe between stdout and the SSE writer accumulates data in memory without signaling the child to slow down. The child process has no backpressure mechanism — it writes at model generation speed.

**Consequences:** Memory leak visible over long manuscript sessions. Potential OOM crash killing the Next.js server mid-session.

**Prevention:**
- Check `controller.desiredSize` before enqueuing; if it returns `<= 0`, pause `child.stdout` with `child.stdout.pause()` and resume after the next `pull()` call
- Set `highWaterMark` on the ReadableStream to a reasonable value (e.g., 4 chunks)
- Since this runs locally (localhost), network backpressure is unlikely but Node.js internal buffer limits still apply

**Detection:** Node.js heap size creep during long outputs; `process.memoryUsage().heapUsed` logged every 10s.

**Phase:** Streaming implementation.

---

### Pitfall 5: Claude Code Startup Latency Misread as Hang

**What goes wrong:** The first message after spawning a Claude Code session can take 5-30 seconds before the first token arrives. If no loading indicator is shown, the user thinks the chat is broken and sends the message again, creating duplicate requests.

**Why it happens:** Confirmed SDK issue (GitHub issue #2166). Claude Code performs disk reads (skills from `~/.claude/`), MCP server startup, and initial authentication checks before processing the first prompt. Cold start is significantly slower than subsequent messages.

**Consequences:** Duplicate session spawns, confused user, wasted tokens on duplicate requests.

**Prevention:**
- Show a distinct "starting session..." state separate from "generating..." state
- Track session lifecycle explicitly: `spawning → ready → generating → idle`
- Block the send button until the session transitions to `ready` (signaled by a first heartbeat or sentinel message from the backend)
- Pre-warm the session immediately on folder selection, before the user types their first message

**Detection:** Time-to-first-token metric logged per session.

**Phase:** Session lifecycle implementation.

---

### Pitfall 6: Tab Close Does Not Kill the Claude Code Session

**What goes wrong:** Browser tab is closed. The `beforeunload` event fires but `fetch()` calls inside it are not guaranteed to complete — browsers cancel in-flight requests on tab close. The Claude Code child process continues running, billing tokens, writing files.

**Why it happens:** `beforeunload` fetch is a known unreliable pattern. The browser may cancel the request before it reaches the server. `navigator.sendBeacon` works for small POST payloads but does not guarantee delivery on hard kills.

**Consequences:** Runaway sessions. Silent ongoing API cost. Possible mid-sentence file corruption if Claude is writing a chapter when the session is abandoned.

**Prevention:**
- Implement a heartbeat: browser sends a `keepalive` ping every 15 seconds; server marks session `lastSeen`
- A server-side cron (or `setInterval`) checks for sessions where `lastSeen > 30s` and kills them
- Use `keepalive: true` on the beacon fetch in `beforeunload` — this is the only fetch option with delivery guarantees on page unload
- Sessions older than N minutes with no activity are terminated regardless

**Detection:** Session table showing `lastSeen` timestamps; process count audit on schedule.

**Phase:** Session lifecycle implementation.

---

## Moderate Pitfalls

---

### Pitfall 7: Windows spawn ENOENT for `claude` Binary

**What goes wrong:** `child_process.spawn('claude', [...])` throws `ENOENT` on Windows because `claude` is installed as `claude.cmd`, a shell script wrapper, not a native `.exe`. Node.js `spawn` does not resolve `.cmd` extensions without `shell: true`.

**Prevention:**
- Always spawn with `{ shell: true }` on Windows, or detect platform and use `claude.cmd` explicitly
- Or resolve the binary path at startup: `which claude` on Unix, `where claude` on Windows via a shell command, cache the result
- Test spawn in the actual runtime environment before building the session abstraction on top of it

**Phase:** Session spawn implementation (Day 1).

---

### Pitfall 8: Context Window Exhaustion Crashing the Session Mid-Manuscript

**What goes wrong:** Claude Code's context window fills (200k tokens default; 1M tokens with beta header for Tier 4 API users). Auto-compaction triggers around 80-90% utilization, which rewrites the session history. From the SDK consumer's perspective, the session continues but the system prompt and prior manuscript context may be partially lost. The frontend has no signal that this happened.

**Why it happens:** Each Claude Code turn includes system prompt + CLAUDE.md + all loaded skills + conversation history + file contents. A book-genesis skill loading a full manuscript can consume 50,000-150,000 tokens in a single turn.

**Consequences:** Claude silently loses earlier context about character names, established edits, editorial decisions. The user notices inconsistency but cannot diagnose the cause.

**Prevention:**
- Surface token usage from SDK responses in the UI (current tokens / limit)
- Add a warning banner when utilization exceeds 70%
- Provide a "compact and continue" button that explicitly triggers compaction at a good narrative breakpoint
- Keep book-genesis skill payloads small — pass chapter summaries, not full text, when possible

**Phase:** Chat UI implementation.

---

### Pitfall 9: Chokidar False Positives on Windows (LastAccessTime)

**What goes wrong:** On Windows, chokidar fires a `change` event when a file is opened for reading (not writing), because Windows updates `LastAccessTime` on file open. Every time the manuscript reader panel reads a chapter file, it triggers a "file changed" event, which triggers a reader refresh, causing an infinite loop: reader reads → chokidar fires → reader refreshes → reader reads.

**Prevention:**
- Use chokidar's `awaitWriteFinish` option with a stabilityThreshold (e.g., 300ms) — this filters out read-induced false positives since reads don't create sustained write activity
- Alternatively, track file content hash (not mtime) and only trigger refresh if the hash changes
- Set `usePolling: false` and rely on native Windows FSEvents rather than polling to reduce false positives

**Phase:** File watching implementation.

---

### Pitfall 10: Rapid File Edits Causing Stale Reader State

**What goes wrong:** Claude Code writes a chapter in multiple incremental file operations (common with streaming writes). Chokidar fires for each intermediate state. The reader panel fetches the file after the first event, gets a partial file mid-write, and displays truncated/corrupted prose.

**Prevention:**
- Use `awaitWriteFinish: { stabilityThreshold: 500, pollInterval: 100 }` in chokidar config — this waits for write activity to stop before emitting the event
- On the reader side, debounce the refresh trigger with at least 500ms

**Phase:** File watching implementation.

---

### Pitfall 11: SSE 6-Connection Browser Limit (Multi-Tab Scenario)

**What goes wrong:** HTTP/1.1 browsers allow maximum 6 SSE connections per domain. If multiple tabs are opened (e.g., two books being worked on simultaneously), new SSE connections hang silently waiting for a slot.

**Why it matters here:** The app runs locally on `localhost`, which is HTTP/1.1 by default in Next.js dev mode. Production (if ever deployed) would use HTTP/2 and this goes away.

**Prevention:**
- Since this is single-user local use, document that multi-tab use requires HTTP/2 (run `next start` not `next dev` for multi-tab)
- Alternatively, SSE plus a `BroadcastChannel` to share a single SSE connection across tabs for the same book

**Phase:** Deployment/local setup documentation.

---

### Pitfall 12: Unhandled ResponseAborted Error Crashing the Route Handler

**What goes wrong:** When the client disconnects from an SSE stream (tab close, network blip, page navigation), writing to an already-closed `ReadableStream` controller throws `ResponseAborted`. If uncaught, this crashes the route handler and may leave the Claude Code child process without cleanup.

**Prevention:**
- Wrap all `controller.enqueue()` calls in try/catch
- Listen for `request.signal.addEventListener('abort', cleanup)` at the top of the route handler and perform cleanup (kill child, remove session from Map) there
- The abort signal is the canonical Next.js way to detect client disconnect; it fires reliably in Node.js runtime

**Phase:** Streaming implementation.

---

## Minor Pitfalls

---

### Pitfall 13: Claude Code SDK Debug Output Polluting stdout

**What goes wrong:** When using the `@anthropic-ai/claude-code` SDK's `query()` function, the spawned subprocess writes debug/log messages to stderr. If stderr is piped to the parent's stdout or combined with the streaming output, these messages appear in the chat as text tokens.

**Prevention:**
- Pipe stderr to a separate handler: `{ stdio: ['pipe', 'pipe', 'pipe'] }`
- Log stderr to a dev-mode debug file, not to the SSE stream
- Filter SDK output: only forward messages that match the expected SDK event envelope schema

**Phase:** Streaming implementation.

---

### Pitfall 14: API Rate Limit Errors Surfaced as Blank Stream

**What goes wrong:** Claude Code hits a rate limit (429) mid-session. The SDK throws or the stream ends without an error event. The browser SSE client sees the connection close and auto-reconnects (default EventSource behavior), creating a new session and losing conversation context.

**Prevention:**
- Parse SDK error output and emit a structured `{ type: 'error', code: 'rate_limit', retryAfter: N }` SSE event rather than closing the stream
- On the client, intercept `type: 'error'` events and show a "rate limited — retrying in Ns" banner instead of reconnecting
- Do not rely on EventSource auto-reconnect — disable it and implement manual reconnect with the existing session ID

**Phase:** Error handling pass.

---

### Pitfall 15: Manuscript Files Read as Wrong Encoding

**What goes wrong:** On Windows, files written by external editors (VS Code, Word export) may use Windows-1252 or UTF-16 LE encoding. `fs.readFile` defaults to UTF-8. Non-ASCII characters (em dashes, curly quotes, accented characters common in literary prose) become replacement characters (`\uFFFD`) in the reader.

**Prevention:**
- Always specify `encoding: 'utf8'` explicitly on reads, and validate that incoming files are valid UTF-8 before displaying
- Add encoding detection (check for BOM bytes) and either reject non-UTF-8 files with a clear error or convert on load

**Phase:** Reader/file access implementation.

---

## Phase-Specific Warning Map

| Phase Topic | Likely Pitfall | Mitigation |
|---|---|---|
| Session spawn | Windows ENOENT (#7), Startup latency (#5), Process leak (#1) | Spawn with `shell:true`, pre-warm sessions, singleton session Map |
| Streaming route | Next.js buffering (#3), Backpressure (#4), ResponseAborted (#12), Debug output (#13) | ReadableStream pattern, abort signal cleanup, stderr isolation |
| Session lifecycle | Tab close leak (#6), MCP process multiplication (#2), Rate limit handling (#14) | Heartbeat/keepalive, session count limit, structured error events |
| File watching | Chokidar false positives (#9), Rapid writes (#10) | `awaitWriteFinish`, content hash comparison |
| Chat UI | Context exhaustion (#8) | Token usage indicator, compact trigger |
| File reading | Encoding (#15) | UTF-8 explicit + BOM check |
| Multi-tab | SSE connection limit (#11) | Document HTTP/2 requirement or BroadcastChannel |

---

## Sources

- Node.js Child Process Docs: https://nodejs.org/api/child_process.html
- Node.js Backpressuring in Streams: https://nodejs.org/en/learn/modules/backpressuring-in-streams
- Claude Code GitHub Issues — Process spawn: https://github.com/anthropics/claude-code/issues/771
- Claude Code GitHub Issues — MCP process multiplication: https://github.com/anthropics/claude-code/issues/29688
- Claude Code GitHub Issues — SDK startup latency: https://github.com/anthropics/claude-code/issues/2166
- Next.js Discussion — Client disconnect detection: https://github.com/vercel/next.js/discussions/48682
- Next.js Discussion — SSE ResponseAborted: https://github.com/vercel/next.js/discussions/61972
- Chokidar Windows LastAccessTime bug: https://github.com/paulmillr/chokidar/issues/750
- SSE browser connection limits: https://www.javascriptroom.com/blog/server-sent-events-and-browser-limits/
- Claude Code rate limiting (2026): https://www.sitepoint.com/claude-code-rate-limits-explained/
- Claude Code context management: https://claudefa.st/blog/guide/mechanics/context-buffer-management
- Claude Agent SDK sessions: https://platform.claude.com/docs/en/agent-sdk/sessions
