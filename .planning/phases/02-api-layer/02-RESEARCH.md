# Phase 2: API Layer - Research

**Researched:** 2026-03-27
**Domain:** Next.js 16 Route Handlers — SSE streaming, Agent SDK query() integration, EventBus subscription
**Confidence:** HIGH

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

- **D-09:** SSE event format — Claude's discretion. Recommended: JSON structured `{type: 'token'|'tool_call'|'error'|'done', data: ...}` for easy frontend parsing.
- **D-10:** Event types emitted: tokens (text), tool calls (when Claude executes tools), errors (SDK/process), done signal (end of response). All four required.
- **D-11:** `POST /api/chat` accepts `{tabId, message}`, returns SSE stream. Must use `ReadableStream` + `export const dynamic = "force-dynamic"` + `export const runtime = "nodejs"` to prevent Next.js buffering.
- **D-12:** Three session management endpoints:
  - `POST /api/session` — creates session (calls `createSession(tabId, cwd)`), returns `{tabId}`
  - `DELETE /api/session` — ends session (calls `deleteSession(tabId)`)
  - `POST /api/heartbeat` — updates `lastSeen` (calls `heartbeat(tabId)`)
- **D-13:** `GET /api/events` — dedicated SSE route for file-change events, separate from chat stream. Subscribes to EventBus `"file-change"` events and pushes to client. Persistent connection per tab.
- **D-14:** System prompt — Claude's discretion. Recommended: light custom prompt mentioning book-genesis skills availability + manuscript editing context.
- **D-15:** Skills loading — Claude's discretion. Recommended: `settingSources: ["user"]` minimum to load book-genesis from `~/.claude/`. Add `"project"` if needed.
- **D-16:** First turn uses `query()` with `cwd` from SessionEntry. Subsequent turns use `resume: sessionId` to continue conversation context.
- **D-17:** Permission mode: `dangerouslySkipPermissions: true` + `permissionMode: 'bypassPermissions'` (from Phase 1 D-08).
- **D-18:** Abort handling — Claude's discretion. Recommended: call `abortController.abort()` from SessionEntry, which signals the Agent SDK to stop generation. Stream closes cleanly.

### Claude's Discretion

- SSE event JSON schema (exact field names, nesting)
- System prompt content for book-genesis context
- settingSources array composition
- Abort stream close behavior (silent vs event before close)
- Next.js route handler patterns for SSE reliability

### Deferred Ideas (OUT OF SCOPE)

None — discussion stayed within phase scope.
</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| CHAT-01 | User can send messages via chat interface and receive streaming token responses | `POST /api/chat` uses `query()` async generator → ReadableStream → SSE; `SDKAssistantMessage.message.content` contains `BetaTextBlock[]` with `.text` field |
| CHAT-03 | User can abort/cancel generation mid-stream | `request.signal` (AbortSignal from Next.js) wired to `entry.abortController.abort()` on `'abort'` event; SDK stops generator on abort |
| FILE-01 | Reader panel auto-refreshes when Claude edits manuscript files | `GET /api/events` SSE route subscribes to `eventBus.on("file-change")` and pushes `{type:"file-change", path}` to browser |
| FILE-02 | File watcher monitors active book directory for changes | `POST /api/session` calls `watchBook(cwd)` on session create; Phase 1 FileWatcher already implemented |
| AGNT-02 | Loading/thinking state indicator with cold start handling (5-30s SDK startup) | `system/init` message signals session ready; `type:"init"` SSE event enables frontend to transition from "starting" to "ready" state |
</phase_requirements>

---

## Summary

Phase 2 creates five Next.js Route Handlers that expose Phase 1's infrastructure over HTTP. The primary challenge is streaming the Agent SDK's async generator correctly through Next.js without buffering. The SDK emits typed `SDKMessage` objects; the route handler must translate these into SSE events (`data: {...}\n\n`) using a `ReadableStream` with a `start(controller)` push pattern.

The Agent SDK's `query()` returns a `Query` object (extends `AsyncGenerator<SDKMessage, void>`). For streaming chat, the route opens a `ReadableStream`, iterates the generator inside `start()`, and encodes each relevant message as an SSE event. The critical correctness requirement is that `ReadableStream.start()` must be used — not `async function → return Response` — because Next.js only streams when the controller pushes data incrementally.

The `GET /api/events` route is structurally different from `POST /api/chat`: it is a persistent long-lived connection that subscribes to the Node.js `EventEmitter` (eventBus) and keeps the stream open until the client disconnects. A keep-alive ping every 30 seconds prevents proxy timeouts.

**Primary recommendation:** Five files, one per route. `POST /api/chat` and `GET /api/events` use `ReadableStream`. `POST /api/session`, `DELETE /api/session`, `POST /api/heartbeat` use standard `Response.json()`. All streaming routes export `dynamic = "force-dynamic"` and `runtime = "nodejs"`.

---

## Standard Stack

### Core (no new installs — all already present from Phase 1)

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `@anthropic-ai/claude-agent-sdk` | `^0.2.86` | `query()` async generator — chat engine | Already installed; is the Claude Code engine |
| `ReadableStream` (Web Streams API) | Native (Node 24) | SSE delivery from route handler | Native to Next.js 16 Route Handlers; no `ai` package needed |
| Node.js `EventEmitter` | Built-in | EventBus subscription in `/api/events` | Already in `lib/event-bus.ts` |
| `lib/session-store.ts` | Phase 1 | `createSession`, `getSession`, `setSessionId`, `heartbeat`, `deleteSession` | Phase 1 output |
| `lib/event-bus.ts` | Phase 1 | `eventBus` singleton + `FileChangeEvent` type | Phase 1 output |
| `lib/file-watcher.ts` | Phase 1 | `watchBook`, `unwatchBook` | Phase 1 output |

### Route Layout

| File | Method | Purpose |
|------|--------|---------|
| `app/api/chat/route.ts` | POST | Run `query()`, stream SSE tokens |
| `app/api/events/route.ts` | GET | Persistent SSE for file-change events |
| `app/api/session/route.ts` | POST + DELETE | Create / destroy session + file watcher |
| `app/api/heartbeat/route.ts` | POST | Update `lastSeen` |

**Installation:** None needed. All dependencies are in place from Phase 1.

---

## Architecture Patterns

### Recommended Project Structure

```
app/api/
├── chat/
│   └── route.ts      # POST — query() → SSE stream
├── events/
│   └── route.ts      # GET  — eventBus → SSE keep-alive
├── session/
│   └── route.ts      # POST (create) + DELETE (destroy)
└── heartbeat/
    └── route.ts      # POST — update lastSeen
```

### Pattern 1: POST route with ReadableStream SSE (chat streaming)

**What:** The route opens a `ReadableStream`, iterates the Agent SDK generator inside `start(controller)`, encodes each message as an SSE event, and returns `new Response(stream, sseHeaders)`.

**When to use:** Any route where the server pushes a bounded stream of events to a single HTTP request (client waits for the response to complete).

**Key correctness rules:**
- Use `start(controller)` — not `pull(controller)`. The SDK generator pushes data; `start` is the right hook.
- `controller.enqueue()` must encode with `TextEncoder` before calling.
- Always `controller.close()` after the generator completes.
- Always handle client disconnect via `request.signal.addEventListener('abort', cleanup)`.
- Export `export const dynamic = "force-dynamic"` and `export const runtime = "nodejs"`.

```typescript
// app/api/chat/route.ts
// Source: Next.js 16 route.md (node_modules/next/dist/docs/) + sdk.d.ts verified types

import { query } from "@anthropic-ai/claude-agent-sdk";
import type { SDKMessage } from "@anthropic-ai/claude-agent-sdk";
import { NextRequest } from "next/server";
import { getSession, setSessionId } from "@/lib/session-store";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const encoder = new TextEncoder();

function sseEvent(data: object): Uint8Array {
  return encoder.encode(`data: ${JSON.stringify(data)}\n\n`);
}

export async function POST(request: NextRequest) {
  const { tabId, message } = await request.json();

  const entry = getSession(tabId);
  if (!entry) {
    return Response.json({ error: "Session not found" }, { status: 404 });
  }

  const stream = new ReadableStream({
    async start(controller) {
      // Wire HTTP request abort → SDK abort
      request.signal.addEventListener("abort", () => {
        entry.abortController.abort();
        controller.close();
      });

      try {
        const q = query({
          prompt: message,
          options: {
            cwd: entry.cwd,
            resume: entry.sessionId || undefined,
            settingSources: ["user"],
            permissionMode: "bypassPermissions",
            allowDangerouslySkipPermissions: true,
            abortController: entry.abortController,
          },
        });

        for await (const msg of q) {
          const event = translateToSSE(msg);
          if (event) controller.enqueue(sseEvent(event));

          // Capture sessionId from init message for subsequent resume:
          if (msg.type === "system" && msg.subtype === "init") {
            setSessionId(tabId, msg.session_id);
          }
        }

        controller.enqueue(sseEvent({ type: "done" }));
      } catch (err: unknown) {
        if (!request.signal.aborted) {
          const message = err instanceof Error ? err.message : String(err);
          controller.enqueue(sseEvent({ type: "error", message }));
        }
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      "Connection": "keep-alive",
    },
  });
}

function translateToSSE(msg: SDKMessage): object | null {
  // Text token — assistant is typing
  if (msg.type === "assistant") {
    const textBlocks = msg.message.content.filter((b) => b.type === "text");
    if (textBlocks.length > 0) {
      return {
        type: "token",
        text: textBlocks.map((b) => ("text" in b ? b.text : "")).join(""),
      };
    }
    // Tool use blocks
    const toolBlocks = msg.message.content.filter((b) => b.type === "tool_use");
    if (toolBlocks.length > 0) {
      return {
        type: "tool_call",
        tools: toolBlocks.map((b) => ({
          name: "name" in b ? b.name : "",
          input: "input" in b ? b.input : {},
        })),
      };
    }
  }

  // Session ready signal — fires once at session start with session_id
  if (msg.type === "system" && msg.subtype === "init") {
    return { type: "init", sessionId: msg.session_id };
  }

  // Query complete
  if (msg.type === "result") {
    if (msg.subtype === "success") {
      return { type: "done", sessionId: msg.session_id };
    }
    return { type: "error", message: `SDK error: ${msg.subtype}` };
  }

  return null; // Ignore other system messages (status, hooks, etc.)
}
```

### Pattern 2: GET route with persistent SSE (file events)

**What:** The route opens a `ReadableStream`, subscribes to `eventBus` with `.on("file-change", handler)`, and keeps the stream open until the client disconnects. A keep-alive ping is sent every 30 seconds.

**When to use:** Any route that delivers an unbounded stream of events pushed from a server-side emitter.

**Key correctness rules:**
- The `ReadableStream` `start(controller)` must NOT close the controller — it stays open.
- Client disconnect is detected via `request.signal.addEventListener('abort', cleanup)`.
- The EventEmitter listener MUST be removed on disconnect to prevent memory leaks (each SSE connection adds a listener to the shared `eventBus`).
- Keep-alive ping prevents load balancers and proxies from closing idle connections.

```typescript
// app/api/events/route.ts
// Source: Node.js EventEmitter docs + ARCHITECTURE.md EventBus pattern

import { NextRequest } from "next/server";
import { eventBus, type FileChangeEvent } from "@/lib/event-bus";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const encoder = new TextEncoder();

function sseEvent(data: object): Uint8Array {
  return encoder.encode(`data: ${JSON.stringify(data)}\n\n`);
}

export async function GET(request: NextRequest) {
  let pingInterval: ReturnType<typeof setInterval>;

  const stream = new ReadableStream({
    start(controller) {
      // File change handler — push to SSE stream
      const onFileChange = (event: FileChangeEvent) => {
        try {
          controller.enqueue(sseEvent({ type: "file-change", ...event }));
        } catch {
          // Stream already closed — cleanup will handle listener removal
        }
      };

      eventBus.on("file-change", onFileChange);

      // Keep-alive ping every 30s — prevents proxy/LB connection timeout
      pingInterval = setInterval(() => {
        try {
          controller.enqueue(sseEvent({ type: "ping" }));
        } catch {
          clearInterval(pingInterval);
        }
      }, 30_000);

      // Client disconnect cleanup
      request.signal.addEventListener("abort", () => {
        eventBus.off("file-change", onFileChange);
        clearInterval(pingInterval);
        controller.close();
      });
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      "Connection": "keep-alive",
    },
  });
}
```

### Pattern 3: Session management (non-streaming)

**What:** Standard `Response.json()` handlers. No streaming, no special exports.

```typescript
// app/api/session/route.ts

import { NextRequest } from "next/server";
import { createSession, deleteSession } from "@/lib/session-store";
import { watchBook, unwatchBook } from "@/lib/file-watcher";

export async function POST(request: NextRequest) {
  const { tabId, cwd } = await request.json();
  if (!tabId || !cwd) {
    return Response.json({ error: "tabId and cwd required" }, { status: 400 });
  }
  createSession(tabId, cwd);
  watchBook(cwd);
  return Response.json({ tabId });
}

export async function DELETE(request: NextRequest) {
  const { tabId } = await request.json();
  if (!tabId) {
    return Response.json({ error: "tabId required" }, { status: 400 });
  }
  const entry = /* getSession(tabId) — need cwd before deleting */ undefined;
  // Note: deleteSession aborts the controller; unwatchBook needs cwd
  // Pattern: read session before deleting, then unwatch
  deleteSession(tabId);
  return Response.json({ ok: true });
}
```

> **Note on DELETE session:** `deleteSession(tabId)` aborts the controller and removes from Map — but `unwatchBook(cwd)` needs the cwd. The route must call `getSession(tabId)` BEFORE `deleteSession(tabId)` to capture the cwd, then call `unwatchBook(cwd)`.

### Pattern 4: Heartbeat (simple)

```typescript
// app/api/heartbeat/route.ts

import { NextRequest } from "next/server";
import { heartbeat } from "@/lib/session-store";

export async function POST(request: NextRequest) {
  const { tabId } = await request.json();
  if (!tabId) {
    return Response.json({ error: "tabId required" }, { status: 400 });
  }
  heartbeat(tabId);
  return Response.json({ ok: true });
}
```

### Anti-Patterns to Avoid

- **`async function → await fullResult → return Response`:** Buffers the entire response. Must use `ReadableStream` with incremental `controller.enqueue()`.
- **Missing `export const dynamic = "force-dynamic"`:** Next.js may attempt to statically cache the route. Streaming routes must opt out.
- **Missing `export const runtime = "nodejs"`:** Edge runtime does not support Node.js APIs (EventEmitter, chokidar, SDK native modules).
- **Not removing EventBus listener on disconnect:** Every SSE connection adds a listener to `eventBus`. If not removed, listener count grows until `setMaxListeners(50)` warning fires, then connections fail silently.
- **Using `controller.error()` instead of `controller.enqueue()` for SDK errors:** `controller.error()` closes the stream with an error status — the client cannot parse a structured error event. Always enqueue a `{type:"error"}` event, then close.
- **`resume: ""` (empty string) on first turn:** The `SessionEntry.sessionId` starts as `""`. Must pass `resume: entry.sessionId || undefined` — the SDK treats `undefined` as a new session; `""` may cause a lookup error.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| SSE token streaming | Custom chunked transfer encoding | `ReadableStream` + Web Streams API | Already supported natively in Next.js 16 Route Handlers |
| Session conversation history | JSONL file management, in-memory message array | `query({ resume: sessionId })` | SDK stores all history at `~/.claude/projects/<cwd>/<sessionId>.jsonl` automatically |
| Tool loop execution | Manual tool dispatch, permission prompts | `permissionMode: 'bypassPermissions'` + `allowDangerouslySkipPermissions: true` | SDK runs the full tool loop internally |
| Client disconnect detection | Polling, timeout-based heuristics | `request.signal.addEventListener('abort', ...)` | Next.js Route Handlers expose the request AbortSignal natively |
| Keep-alive for SSE | Custom ping frame protocol | `setInterval` sending `{type:"ping"}` SSE event | Browsers ignore unknown event types; simple and sufficient |

**Key insight:** The Agent SDK's `query()` is a complete agent loop. Phase 2 is pure I/O translation: SDK messages → SSE events, HTTP requests → SDK calls. No logic should be duplicated between the route handlers and the SDK.

---

## SDK Message Types — What query() Emits

This is the exact type union that `for await (const msg of query(...))` yields. Understanding these is essential for writing `translateToSSE()` correctly.

```typescript
// From sdk.d.ts — SDKMessage union (abridged to relevant types)
type SDKMessage =
  | SDKAssistantMessage      // type: 'assistant' — contains BetaMessage with content blocks
  | SDKResultMessage         // type: 'result'    — subtype: 'success' | 'error_*'
  | SDKSystemMessage         // type: 'system', subtype: 'init' — session ready, has session_id
  | SDKStatusMessage         // type: 'system', subtype: 'status' — thinking/working status
  | SDKCompactBoundaryMessage // type: 'system', subtype: 'compact_boundary' — context compacted
  | SDKToolProgressMessage   // type: 'tool_progress' — long-running tool update
  | SDKPartialAssistantMessage // type: 'stream_event' — raw BetaRawMessageStreamEvent
  | SDKAPIRetryMessage       // type: 'system', subtype: 'api_retry' — rate limit retry
  | SDKRateLimitEvent        // type: 'rate_limit_event'
  // ... plus many internal system messages the route should ignore
```

**The ones that matter for the SSE stream:**

| SDK Message | Condition | SSE Event to Emit |
|-------------|-----------|-------------------|
| `SDKSystemMessage` (subtype: `'init'`) | First message of session | `{type:"init", sessionId: msg.session_id}` — signals session ready for AGNT-02 |
| `SDKAssistantMessage` | `msg.message.content` has `BetaTextBlock[]` | `{type:"token", text: textBlocks.map(b => b.text).join("")}` |
| `SDKAssistantMessage` | `msg.message.content` has `BetaToolUseBlock[]` | `{type:"tool_call", tools: [{name, input}]}` |
| `SDKResultSuccess` | `msg.type === "result" && msg.subtype === "success"` | `{type:"done", sessionId: msg.session_id}` |
| `SDKResultError` | `msg.type === "result" && msg.subtype !== "success"` | `{type:"error", message: msg.subtype}` |
| `SDKAPIRetryMessage` | `msg.type === "system" && msg.subtype === "api_retry"` | `{type:"error", message: "rate_limit", retryAfter: msg.retry_delay_ms}` |

**All other message types should be silently ignored** (do not emit to client). Internal system messages (`status`, `hook_started`, `hook_progress`, `mcp_message`, etc.) are implementation details of the SDK loop.

**Critical:** `SDKAssistantMessage.message` is a `BetaMessage` from `@anthropic-ai/sdk`. Its `.content` is `Array<BetaContentBlock>`. Each block has `.type`: `'text'`, `'tool_use'`, `'thinking'`, etc. Text content is in `block.text`; tool use is `block.name` + `block.input`.

---

## AbortController Wiring — The Exact Pattern

The `SessionEntry.abortController` created in Phase 1 serves a dual purpose in Phase 2:

1. It is passed to `query({ options: { abortController: entry.abortController } })` so the SDK stops on abort.
2. The HTTP request's `request.signal` triggers `entry.abortController.abort()` on client disconnect.

**Sequence:**

```
Browser closes tab or user clicks Cancel
  → HTTP connection closes
  → request.signal fires 'abort' event
  → request.signal handler calls entry.abortController.abort()
  → SDK query() generator throws AbortError / closes
  → for-await loop exits
  → ReadableStream.start() catches (or the loop simply ends)
  → controller.close()
```

**The key constraint:** A single `AbortController` instance is stored per session. If the user sends a second message before the first completes, the existing `abortController` is already spent (aborted). The route handler should create a NEW `AbortController` for each `query()` call and store it back on the session entry, OR the session endpoint must create a fresh one on each request.

**Recommended approach:** Replace `entry.abortController` with a fresh `new AbortController()` at the start of each `POST /api/chat` handler, wire `request.signal` to it, then pass it to `query()`. This ensures each turn has its own clean abort signal.

---

## Session Resume — First Turn vs. Subsequent Turns

The `SessionEntry.sessionId` starts as `""` (empty string, Phase 1 design).

- **First turn:** `entry.sessionId === ""` → pass `resume: undefined` to `query()`. The SDK starts a new session and emits `system/init` with `session_id`.
- **After init:** `setSessionId(tabId, msg.session_id)` stores the UUID in the session entry.
- **All subsequent turns:** `entry.sessionId` is a UUID string → pass `resume: entry.sessionId`. SDK loads conversation history from `~/.claude/projects/<cwd>/<sessionId>.jsonl`.

**Code:**
```typescript
resume: entry.sessionId || undefined,
```

This correctly handles both cases: empty string falsy → `undefined` (new session), UUID truthy → resume existing.

---

## Common Pitfalls

### Pitfall 1: Next.js Buffers the Entire Response

**What goes wrong:** If the route handler `awaits` the full SDK response before returning, the client sees nothing for the entire generation duration, then gets everything at once.

**Why it happens:** Next.js only streams when `ReadableStream.start(controller)` enqueues data incrementally. Using `async function → return new Response(...)` after a completed async operation defeats streaming entirely.

**How to avoid:** The `ReadableStream.start()` callback must enqueue data AS it arrives from the generator. Never collect all results before returning.

**Warning signs:** Network tab shows 0 bytes until the full response arrives, then one large chunk.

### Pitfall 2: EventBus Listener Leak in /api/events

**What goes wrong:** Each `GET /api/events` connection adds a listener to `eventBus`. Tab refreshes, network blips, and navigation add new connections without removing old ones. After ~50 connections (setMaxListeners cap), Node.js emits memory leak warnings and may throttle.

**Why it happens:** `eventBus.on("file-change", handler)` is not automatically removed when the SSE connection closes unless explicitly coded.

**How to avoid:** Always use `request.signal.addEventListener('abort', cleanup)` where `cleanup` calls `eventBus.off("file-change", handler)` and `clearInterval(pingInterval)`. The `abort` signal fires reliably on client disconnect in Next.js Node.js runtime.

**Warning signs:** `(node:...) MaxListenersExceededWarning: Possible EventEmitter memory leak detected. 11 file-change listeners added`.

### Pitfall 3: `resume: ""` Causes SDK Lookup Error

**What goes wrong:** Passing `resume: ""` (empty string) to `query()` instead of `undefined` may cause the SDK to attempt to find a session with an empty UUID, throwing an error.

**How to avoid:** Use `resume: entry.sessionId || undefined`. The empty string is falsy, so `||` returns `undefined` correctly for new sessions.

### Pitfall 4: AbortController Reuse Across Turns

**What goes wrong:** An `AbortController` that has already been aborted cannot be reused — subsequent `abort()` calls are no-ops and signals are permanently aborted. Passing a spent controller to the second `query()` call means the SDK immediately sees an aborted signal and stops.

**How to avoid:** Create a fresh `AbortController` at the start of each `POST /api/chat` request. Update `entry.abortController` so the GC cleanup path still works.

**Warning signs:** Second message from a user who previously cancelled never gets a response.

### Pitfall 5: Missing `runtime = "nodejs"` Causes Module Not Found

**What goes wrong:** Without `export const runtime = "nodejs"`, Next.js may attempt to run the route in the Edge runtime. Edge runtime cannot use Node.js native modules (`events`, native `.node` binaries used by the Agent SDK).

**Warning signs:** Build error: `Module not found: Can't resolve 'events'` or `Error: The edge runtime does not support Node.js APIs`.

### Pitfall 6: Unhandled `controller.enqueue()` After Stream Close

**What goes wrong:** If the client disconnects while the SDK is mid-generation, `controller.close()` is called from the abort handler. If the `for await` loop then tries to `controller.enqueue()` a subsequent message, it throws `TypeError: Invalid state: Controller is already closed`.

**How to avoid:** Wrap `controller.enqueue()` calls inside the `start()` function in try/catch. Alternatively, check `request.signal.aborted` before enqueuing.

### Pitfall 7: DELETE /api/session Loses cwd Before Removing Session

**What goes wrong:** `deleteSession(tabId)` removes the entry from the Map. If `getSession(tabId)` is called after `deleteSession()` to get the `cwd` for `unwatchBook()`, it returns `undefined`.

**How to avoid:** Call `getSession(tabId)` FIRST, capture `entry.cwd`, then call `deleteSession(tabId)`, then call `unwatchBook(entry.cwd)`. Order matters.

---

## Code Examples

### SSE Event Schema (D-09 / D-10)

The agreed JSON schema for all SSE events in this phase:

```typescript
// Source: CONTEXT.md D-09, D-10 — confirmed with SDK type inspection

// Chat stream events (POST /api/chat)
type ChatSSEEvent =
  | { type: "init"; sessionId: string }              // SDK session ready — AGNT-02
  | { type: "token"; text: string }                  // Text token — CHAT-01
  | { type: "tool_call"; tools: Array<{ name: string; input: unknown }> } // AGNT-01 (future)
  | { type: "error"; message: string }               // SDK/process error
  | { type: "done"; sessionId?: string }             // Turn complete

// File-change stream events (GET /api/events)
type EventsSSEEvent =
  | { type: "file-change"; path: string; eventType: "change" | "add" | "unlink" } // FILE-01
  | { type: "ping" }                                 // Keep-alive
```

### query() Call — Full Options for This Phase

```typescript
// Source: sdk.d.ts Options interface (verified from installed package)

const q = query({
  prompt: message,                           // string — user's message text
  options: {
    cwd: entry.cwd,                          // absolute book directory path
    resume: entry.sessionId || undefined,    // empty string → undefined (new session)
    settingSources: ["user"],                // load ~/.claude/ skills (book-genesis)
    permissionMode: "bypassPermissions",     // full auto-accept (D-08, D-17)
    allowDangerouslySkipPermissions: true,   // required when bypassPermissions
    abortController: newAbortController,     // fresh controller per request (see Pitfall 4)
    // systemPrompt omitted → SDK uses Claude Code default + appended context (D-14)
  },
});
```

### Extracting Text From SDKAssistantMessage

```typescript
// Source: sdk.d.ts SDKAssistantMessage + @anthropic-ai/sdk BetaMessage types

import type { SDKAssistantMessage } from "@anthropic-ai/claude-agent-sdk";

function extractText(msg: SDKAssistantMessage): string {
  return msg.message.content
    .filter((block): block is { type: "text"; text: string; citations: unknown } =>
      block.type === "text"
    )
    .map((block) => block.text)
    .join("");
}

function extractToolCalls(msg: SDKAssistantMessage) {
  return msg.message.content
    .filter((block): block is { type: "tool_use"; name: string; input: unknown; id: string } =>
      block.type === "tool_use"
    )
    .map((block) => ({ name: block.name, input: block.input }));
}
```

### Curl Verification Commands

These are the curl commands that satisfy Phase 2's success criteria:

```bash
# 1. Create session
curl -X POST http://localhost:3000/api/session \
  -H "Content-Type: application/json" \
  -d '{"tabId":"test-tab-1","cwd":"/path/to/book"}'
# Expected: {"tabId":"test-tab-1"}

# 2. Stream chat (tokens must appear progressively, not all at once)
curl -X POST http://localhost:3000/api/chat \
  -H "Content-Type: application/json" \
  -d '{"tabId":"test-tab-1","message":"Say hello in one sentence"}' \
  --no-buffer
# Expected: data: {"type":"init","sessionId":"..."}
#           data: {"type":"token","text":"Hello"}
#           data: {"type":"token","text":", how"}
#           ...
#           data: {"type":"done","sessionId":"..."}

# 3. Subscribe to file events (keep-alive, fires on file save)
curl http://localhost:3000/api/events --no-buffer
# Expected: periodic data: {"type":"ping"}
#           on file save: data: {"type":"file-change","path":"...","eventType":"change"}

# 4. Heartbeat
curl -X POST http://localhost:3000/api/heartbeat \
  -H "Content-Type: application/json" \
  -d '{"tabId":"test-tab-1"}'
# Expected: {"ok":true}

# 5. Delete session
curl -X DELETE http://localhost:3000/api/session \
  -H "Content-Type: application/json" \
  -d '{"tabId":"test-tab-1"}'
# Expected: {"ok":true}
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Vercel AI SDK `StreamingTextResponse` | Raw `ReadableStream` + SSE | N/A for this project | Vercel AI SDK owns the tool loop; incompatible with Agent SDK |
| `res.write()` in Express/custom server | `ReadableStream.start(controller)` in Route Handler | Next.js 13+ App Router | No separate server needed; native Web Streams |
| `agent.on('message')` event emitter pattern | `for await (const msg of query(...))` | Agent SDK design | Typed async generator; natural backpressure via async iteration |

**Deprecated in this project:**
- `app/api/rewrite/route.ts` pattern (file-based request/response queue): superseded by direct streaming chat. This file can be removed in Phase 4 (CLEN-01).

---

## Open Questions

1. **AbortController behavior on Windows when query() is mid-tool-execution**
   - What we know: `AbortController.abort()` signals the SDK to stop. From Phase 1 research, the abort path is cleaner via SDK than `child.kill()`.
   - What's unclear: If Claude is mid-Bash execution (running a long script), does abort terminate the bash subprocess immediately, or does it wait for the bash command to complete?
   - Recommendation: Test with a deliberate slow command (`sleep 10`) in Phase 2 verification. If bash subprocess survives abort, document as known limitation.

2. **Fresh AbortController per query() turn — session GC cleanup**
   - What we know: `deleteSession(tabId)` calls `entry.abortController.abort()`. If the controller on the entry is replaced per-turn, the GC may abort an already-completed or already-replaced controller (no-op).
   - What's unclear: Whether the GC path needs to be updated to track the current in-flight controller separately.
   - Recommendation: Store the current-turn controller on the entry (`entry.abortController = newController` at start of each `POST /api/chat`). GC will always abort the latest controller, which is correct behavior — abort an in-flight turn if the session goes stale.

3. **SDK init message timing — when is session_id available?**
   - What we know: `SDKSystemMessage` with `subtype: 'init'` is the first message emitted by `query()` and contains `session_id`. `setSessionId()` is called at this point.
   - What's unclear: Whether `session_id` is always the first message or whether other messages can precede it.
   - Recommendation: Guard `setSessionId` with an early-exit check (`if (entry.sessionId) return` to avoid overwriting on subsequent turns where `init` may re-emit with the same ID).

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js | All routes (runtime: nodejs) | ✓ | 24.13.0 | — |
| `@anthropic-ai/claude-agent-sdk` | `POST /api/chat` | ✓ | `0.2.86` | — (installed Phase 1) |
| `lib/session-store.ts` | All routes | ✓ | Phase 1 | — |
| `lib/event-bus.ts` | `GET /api/events` | ✓ | Phase 1 | — |
| `lib/file-watcher.ts` | `POST /api/session` | ✓ | Phase 1 | — |
| `serverExternalPackages` in next.config.ts | Agent SDK, chokidar | ✓ | Phase 1 | — |

**Missing dependencies with no fallback:** None.

**Missing dependencies with fallback:** None.

All dependencies are in place from Phase 1. Phase 2 is pure application code.

---

## Project Constraints (from CLAUDE.md)

| Directive | Impact on Phase 2 |
|-----------|------------------|
| Next.js 16 (App Router) — read docs in `node_modules/next/dist/docs/` | Route handler pattern verified from local docs. `params` is now a Promise (v15+). Use `export const runtime = "nodejs"` and `export const dynamic = "force-dynamic"` on streaming routes. |
| `@anthropic-ai/claude-agent-sdk ^0.2.86` | Use `query()` from this package. `SDKMessage` union and `Options` interface verified from installed `sdk.d.ts`. |
| Streaming: chat must stream tokens in real-time | `ReadableStream` + incremental `controller.enqueue()` — confirmed pattern. Never await full response. |
| Single user, local only | No auth headers, no multi-tenant routing needed. |
| Windows 11 dev environment | `runtime = "nodejs"` required (no Edge runtime). EventEmitter available. `request.signal` abort works in Node.js runtime. |
| `serverExternalPackages` already configured | No changes to `next.config.ts` needed for Phase 2. |
| GSD workflow enforcement | Do not edit files outside GSD workflow context. |

---

## Sources

### Primary (HIGH confidence)

- `node_modules/@anthropic-ai/claude-agent-sdk/sdk.d.ts` — Direct inspection of installed v0.2.86. Verified: `query()` signature, `SDKMessage` union, `SDKAssistantMessage` (type: `'assistant'`, message: `BetaMessage`), `SDKSystemMessage` (subtype: `'init'`, has `session_id`), `SDKResultSuccess`, `SDKResultError`, `Options.resume`, `Options.permissionMode`, `Options.allowDangerouslySkipPermissions`, `Options.abortController`, `Options.settingSources`.
- `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/route.md` — Direct inspection. Verified: `ReadableStream` streaming pattern (`pull` with `iteratorToStream`), `export const runtime = 'nodejs'`, `export const dynamic = 'auto'` (force-dynamic for streaming). `params` is Promise in Next.js 15+.
- `lib/session-store.ts` (Phase 1 output) — `SessionEntry` interface: `sessionId: string`, `cwd: string`, `abortController: AbortController`, `lastSeen: number`. APIs: `createSession`, `getSession`, `setSessionId`, `heartbeat`, `deleteSession`.
- `lib/event-bus.ts` (Phase 1 output) — `eventBus` EventEmitter singleton, `FileChangeEvent` interface.
- `lib/file-watcher.ts` (Phase 1 output) — `watchBook(bookPath)`, `unwatchBook(bookPath)`.
- `next.config.ts` (codebase) — `serverExternalPackages` already includes `@anthropic-ai/claude-agent-sdk` and `chokidar`.
- `.planning/research/STACK.md` — Full `query()` options call, session resume pattern, SSE transport rationale (verified 2026-03-27).
- `.planning/research/ARCHITECTURE.md` — SSE communication protocol, data flow diagrams (verified 2026-03-27).
- `.planning/research/PITFALLS.md` — Pitfall 3 (Next.js buffering), Pitfall 12 (ResponseAborted), Pitfall 6 (tab close/abort) — directly applicable to Phase 2.

### Secondary (MEDIUM confidence)

- `.planning/phases/02-api-layer/02-CONTEXT.md` — Decisions D-09 through D-18 (project-internal, locked).
- `node_modules/@anthropic-ai/sdk/resources/beta/messages/messages.d.mts` — `BetaMessage`, `BetaTextBlock` (`.text: string`, `.type: 'text'`), `BetaToolUseBlock` (`.name: string`, `.input: unknown`, `.type: 'tool_use'`), `BetaContentBlock` union.

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all dependencies verified from installed packages and Phase 1 output files
- SDK message types: HIGH — verified directly from installed `sdk.d.ts` v0.2.86
- Next.js SSE pattern: HIGH — verified from local `node_modules/next/dist/docs/` (this exact version)
- Abort/resume patterns: HIGH — verified from SDK types + Phase 1 architecture decisions
- Pitfalls: HIGH — sourced from project PITFALLS.md (cross-referenced against GitHub issues)

**Research date:** 2026-03-27
**Valid until:** 2026-04-27 (Agent SDK actively maintained — re-verify if version increments before implementation)
