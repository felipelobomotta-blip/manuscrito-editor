# Technology Stack — Claude Code CLI Chat Integration

**Project:** Manuscrito Editor — Claude Agent SDK streaming chat milestone
**Researched:** 2026-03-27
**Scope:** Adding persistent Claude session + streaming chat to existing Next.js 16 + React 19 + Tailwind 4 app

---

## Existing Stack (Keep As-Is)

| Technology | Version | Role |
|------------|---------|------|
| Next.js | 16.2.1 | Framework (App Router) |
| React | 19 | UI runtime |
| Tailwind | 4 | Styling |
| @anthropic-ai/sdk | 0.80.0 | Already installed (keep for non-agent API calls if any) |
| Node.js | 24.13.0 | Runtime |

Do not re-evaluate these. Research below covers only the new milestone additions.

---

## New Dependencies

### Core: Claude Agent SDK

```bash
npm install @anthropic-ai/claude-agent-sdk
```

| Technology | Version | Purpose | Why |
|------------|---------|---------|-----|
| `@anthropic-ai/claude-agent-sdk` | `^0.2.86` | Programmatic Claude Code sessions | Official SDK from Anthropic — not a wrapper, IS Claude Code |

**Why this over raw `child_process` spawn of the `claude` CLI:**

The `@anthropic-ai/claude-agent-sdk` package IS the Claude Code engine extracted as a library. It does not shell out to the installed CLI — it runs the same agent loop internally. Key advantages for this project:

1. **Typed async iterator** — `query()` returns an `AsyncGenerator<SDKMessage>` that emits discrete typed messages (text blocks, tool calls, system init, result). This maps cleanly to an SSE stream without manual stdout parsing.
2. **Built-in session management** — `resume: sessionId` picks up a conversation exactly where it left off. The session is stored as a JSONL file in `~/.claude/projects/<encoded-cwd>/`. No manual conversation history to track.
3. **`cwd` option** — Pass `cwd: selectedBookDir` and the agent operates in that directory. Changing books means starting a new session with a different `cwd`.
4. **`settingSources: ['user', 'project']`** — This loads the user's `~/.claude/` config, including the book-genesis skills defined there. Without this flag, skills are not loaded.
5. **`permissionMode: 'acceptEdits'`** — Tells the agent to auto-approve file reads, writes, and bash commands without prompting. Required for non-interactive use.
6. **`AbortController` support** — Pass `abortController` to cancel an in-flight query (e.g., when the user closes the tab).
7. **`PostToolUse` hooks** — Hook on `Edit` and `Write` tool calls to trigger file-change notifications to the browser without polling.

**Why NOT raw `child_process` spawn:**

- `claude --output-format stream-json` stdout must be manually parsed — the SDK already does this.
- Session resume requires passing `--resume <session-id>` as a CLI flag — the SDK exposes this as a typed option.
- No `AbortController` — you'd have to `kill()` the process and lose the session cleanly.
- IPC is fragile. The SDK communicates over an internal control socket, not stdout.

**Confidence:** HIGH — verified from official Anthropic docs at `platform.claude.com/docs/en/agent-sdk/typescript`, npm version confirmed.

---

### Streaming Transport: Server-Sent Events

```bash
# No new package needed — native browser EventSource + Next.js ReadableStream
```

| Technology | Version | Purpose | Why |
|------------|---------|---------|-----|
| Web `EventSource` (browser) | Native | Client subscribes to chat stream | Zero-dependency, auto-reconnects |
| `ReadableStream` (Next.js Route Handler) | Native | Server pushes SSE events | Supported natively in Next.js 16 Route Handlers |

**Why SSE over WebSocket:**

This is a unidirectional stream: server pushes tokens → browser displays them. The user's messages go the other direction via a plain `POST /api/chat`. This is the SSE + HTTP POST pattern — SSE for receiving, POST for sending.

WebSocket is bidirectional. For a chat interface the only bidirectional need is "user types → server receives." HTTP POST handles this fine. WebSocket adds:
- A separate Node.js server (Next.js App Router Route Handlers do not support WebSocket upgrades natively)
- Connection state management across tab reloads
- No benefit for token streaming (tokens only flow server → client)

**How it works in Next.js 16:**

```typescript
// app/api/chat/stream/route.ts
export async function GET(req: Request) {
  const sessionId = new URL(req.url).searchParams.get('sessionId');

  const stream = new ReadableStream({
    async start(controller) {
      for await (const message of query({ prompt: '...', options: { resume: sessionId } })) {
        const data = `data: ${JSON.stringify(message)}\n\n`;
        controller.enqueue(new TextEncoder().encode(data));
      }
      controller.close();
    }
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    }
  });
}
```

**Why NOT using `ai` SDK (Vercel AI SDK) for streaming:**

The Vercel AI SDK (`ai` package with `StreamingTextResponse`, `streamText`) is designed around the Anthropic Messages API — it manages the tool loop itself. The Claude Agent SDK does its own tool loop internally. Wrapping the agent SDK's async generator through the Vercel AI SDK adds abstraction layers that don't compose cleanly. Use the Web Streams API directly.

**Confidence:** HIGH — verified from Next.js 16 route handler docs (`node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/route.md`), Hackernoon SSE vs WebSocket article (2025), and Upstash SSE + LLM streaming guide.

---

### File Watching: chokidar

```bash
npm install chokidar
```

| Technology | Version | Purpose | Why |
|------------|---------|---------|-----|
| `chokidar` | `^5.0.0` | Watch manuscript directory for file changes | Industry standard, used in ~30M repos, 1 dependency in v5 |

**Why chokidar over `fs.watch` or `fs.watchFile`:**

- `fs.watch` is unreliable on Windows (misses events, fires duplicates). Felipe runs on Windows 11.
- `fs.watchFile` uses polling — 100ms default is noticeable for a manuscript refresh.
- chokidar 5 uses `fs.watch` where reliable and falls back to stat polling only when needed. One dependency (`readdirp`) as of v5.
- chokidar 5 is ESM-only, requires Node.js >= 20. Current runtime is Node.js 24 — compatible.

**Integration pattern:**

The watcher lives in a singleton module initialized at Next.js server startup. When Claude's `Edit` or `Write` tool fires, it writes to the manuscript directory. chokidar picks it up within ~50ms and signals any connected SSE stream (or a separate SSE endpoint) to tell the browser to re-fetch the current chapter.

**Alternative considered: `PostToolUse` hook on the agent SDK**

The agent SDK supports `hooks: { PostToolUse: [{ matcher: 'Edit|Write', hooks: [callback] }] }`. This fires synchronously after each tool call and is more precise (only triggers on actual Claude edits, not external changes). Use both: the SDK hook for immediate notification of Claude's edits, chokidar as fallback for externally made file changes. The SDK hook is the primary signal; chokidar is the safety net.

**Confidence:** HIGH — npm confirmed v5.0.0, chokidar GitHub readme verified.

---

### Session Store: In-Process Map

```bash
# No new package needed
```

| Technology | Version | Purpose | Why |
|------------|---------|---------|-----|
| `Map<tabId, { sessionId, cwd, abortController }>` | N/A | Track active sessions per browser tab | Project is single-user, local-only — no persistence layer needed |

**Session lifecycle:**

1. Browser tab opens → `POST /api/chat/session` with `{ bookDir }` → server creates a new `query()` call (no `resume`), captures the `session_id` from the `init` system message, stores `{ sessionId, cwd: bookDir, abortController }` in the Map, returns `tabSessionId` to browser.
2. User sends message → `POST /api/chat/message` with `{ tabSessionId, text }` → server looks up session, calls `query()` with `resume: sessionId`, streams response via SSE.
3. Tab closes → browser sends `navigator.sendBeacon('/api/chat/session', { tabSessionId })` DELETE → server calls `abortController.abort()` and removes from Map.

**Why not Redis, SQLite, or persistent store:**

Single user, local-only. In-process Map is O(1), requires zero setup, survives the session's lifetime (one Next.js process per dev instance). If the server restarts, sessions are lost — but the agent SDK stores JSONL files in `~/.claude/projects/` and `continue: true` can pick up the most recent session for the book's `cwd`. This is acceptable for a local-only tool.

**Confidence:** HIGH — appropriate for the stated constraints (single user, local only, no auth).

---

## Full Options Call for a Chat Turn

```typescript
import { query } from '@anthropic-ai/claude-agent-sdk';

for await (const message of query({
  prompt: userText,
  options: {
    cwd: bookDir,                         // manuscript working directory
    resume: sessionId,                    // continue this conversation
    settingSources: ['user'],             // load ~/.claude/ skills & settings
    permissionMode: 'acceptEdits',        // no interactive prompts
    allowedTools: ['Read', 'Write', 'Edit', 'Bash', 'Glob', 'Grep'],
    abortController: session.abortController,
    hooks: {
      PostToolUse: [{
        matcher: 'Edit|Write',
        hooks: [notifyFileChange]         // trigger reader refresh
      }]
    }
  }
})) {
  // stream message to browser via SSE
}
```

---

## Alternatives Considered

| Category | Recommended | Alternative | Why Not |
|----------|-------------|-------------|---------|
| Claude session management | `@anthropic-ai/claude-agent-sdk` | Raw `child_process` spawn of `claude` CLI | Manual stdout parsing, no clean AbortController, no typed session API |
| Claude session management | `@anthropic-ai/claude-agent-sdk` | Direct Anthropic Messages API (`@anthropic-ai/sdk`) | Cannot load user's skills, no built-in tool execution, must reimplement entire tool loop |
| Streaming transport | SSE (native) | WebSocket (`ws` library) | WebSocket requires separate server process; SSE is native to Next.js Route Handlers; chat is unidirectional |
| Streaming transport | SSE (native) | Long polling | 500–2000ms latency on token delivery, high server load |
| File watching | chokidar 5 | `fs.watch` | Unreliable on Windows 11, duplicates events |
| File watching | chokidar 5 + SDK hooks | SDK `PostToolUse` hook only | SDK hook fires only on Claude edits; chokidar catches any external file change |
| Session storage | In-process Map | Redis / SQLite | Overkill for single-user local app; restarts are rare dev events, not production failures |
| Streaming library | Raw Web Streams | Vercel AI SDK (`ai` package) | Vercel AI SDK owns the tool loop; conflicts with Agent SDK's internal tool loop |

---

## Installation

```bash
# Add to the project
npm install @anthropic-ai/claude-agent-sdk chokidar
```

`@anthropic-ai/claude-agent-sdk` version `0.2.86` was current at research time. Pin to `^0.2.86` in package.json. The SDK is actively maintained with frequent patch releases.

`chokidar` version `5.0.0` is current. ESM-only. Node.js >= 20 required (runtime is 24, compatible).

---

## Sources

- [Claude Agent SDK — Overview](https://platform.claude.com/docs/en/agent-sdk/overview) — official Anthropic docs (verified 2026-03-27)
- [Claude Agent SDK — TypeScript reference](https://platform.claude.com/docs/en/agent-sdk/typescript) — full Options interface, Query object methods (verified 2026-03-27)
- [Claude Agent SDK — Sessions guide](https://platform.claude.com/docs/en/agent-sdk/sessions) — resume, continue, fork patterns (verified 2026-03-27)
- [npm: @anthropic-ai/claude-agent-sdk](https://www.npmjs.com/package/@anthropic-ai/claude-agent-sdk) — v0.2.86 confirmed
- [npm: chokidar](https://www.npmjs.com/package/chokidar) — v5.0.0 confirmed
- [Next.js 16 route.md](node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/route.md) — ReadableStream streaming pattern in Route Handlers
- [Hackernoon: Streaming in Next.js 15 — WebSockets vs SSE](https://hackernoon.com/streaming-in-nextjs-15-websockets-vs-server-sent-events) — SSE pattern recommendation
- [Upstash: SSE + LLM streaming in Next.js](https://upstash.com/blog/sse-streaming-llm-responses) — production SSE pattern for LLM responses
