# Phase 3: Chat UI - Research

**Researched:** 2026-03-27
**Domain:** React 19 + Next.js 16 — SSE consumption, streaming chat state, layout composition, session lifecycle
**Confidence:** HIGH

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

- **D-19:** 50/50 fixed split — chat and reader each get half the available width (after sidebar). No drag handle, no resize.
- **D-20:** Chat on the LEFT — layout order is `Sidebar(w-64) | Chat(flex-1) | Reader(flex-1)`. Chat is the primary workspace, reader is reference.
- **D-24:** Collapsible cards — tool calls rendered as cards with icon + tool name. Click to expand and see details (file path, content changed, command output). Collapsed by default.

### Claude's Discretion

- Message style (bubbles vs flat)
- Markdown rendering depth
- Input component design (auto-grow vs fixed)
- Skill badge placement and visual style
- Book picker exact placement
- Cold start indicator design
- Auto-scroll behavior on new messages
- Empty state when no messages yet

### Deferred Ideas (OUT OF SCOPE)

None — discussion stayed within phase scope.
</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| CHAT-04 | User can select working directory (book folder) before starting a session | `GET /api/books` returns `BookTree` with `Book.path` (absolute fs path); `POST /api/session` accepts `{tabId, cwd}` — cwd = `book.path`. Book picker in ChatPanel header reads from `/api/books`. |
| AGNT-01 | Chat displays tool calls inline (file edits, reads, commands Claude is executing) | SSE `{type:"tool_call", tools:[{name, input}]}` events contain tool name + input. `ToolCallCard` renders collapsed by default; click to expand. Tool name is the raw Anthropic/Claude Code tool name (e.g. `Write`, `Bash`, `Read`). |
| AGNT-02 | Loading/thinking state indicator with cold start handling | Already complete (Phase 2). SSE `{type:"init"}` signals session ready — frontend transitions from "starting Claude..." to ready. `{type:"token"}` first arrival ends the "thinking" state. |
| AGNT-03 | Skill invocation badges show which book-genesis skill is active | Claude Code emits `tool_call` events with tool name `mcp__*` or slash-command-style names for skill invocations. Skill names found at `~/.claude/skills/`: `narrative-foundation`, `prose-craft`, `ruthless-editor`, `beta-reader`, `editorial-package`, `manuscript-manager`, `book-genesis`, etc. Match tool name or message text against this set for badge display. |
| LAYO-01 | Side-by-side layout: chat panel + manuscript reader | Modify `app/layout.tsx`: wrap `<main>` contents in `Sidebar | ChatPanel | Reader` 3-column flex. `ChatPanel` = `flex-1`, `Reader` wrapper = `flex-1`. No new layout packages needed. |
| LAYO-02 | Sidebar persists for book/chapter navigation | `Sidebar` component stays as-is (`w-64`, `min-h-screen`, `bg-zinc-900`). Layout wrapper changes but Sidebar itself is untouched. |
| LAYO-03 | Switching chapters updates reader and optionally informs chat context | Next.js router navigation already re-renders the chapter page. `Reader` re-fetches on `[bookSlug, chapterSlug]` change. ChatPanel can observe `useParams()` to detect book switches and expose context. |
</phase_requirements>

---

## Summary

Phase 3 is a pure frontend phase. All server-side APIs are complete (Phase 2). The work is: (1) restructure `layout.tsx` and `app/[book]/[chapter]/page.tsx` to implement the 3-column layout, (2) build `SessionContext` as a React context provider managing tabId + session lifecycle, (3) build `ChatPanel` that consumes SSE from `POST /api/chat` via `fetch` + `ReadableStream` (NOT `EventSource`, which only supports GET), (4) subscribe to `GET /api/events` via `EventSource` for file-change notifications, (5) build `ToolCallCard` and `SkillBadge` sub-components, and (6) build the `BookPicker` dropdown.

The most critical technical decision is the SSE consumption pattern for chat. `EventSource` only supports GET requests. Since `POST /api/chat` is a POST, the browser must use `fetch()` with response body streaming: `const reader = response.body.getReader()`, decode chunks with `TextDecoder`, split on `\n\n`, and parse `data:` lines manually. This is a well-established pattern — the Vercel AI SDK uses it internally, but since we cannot use the Vercel AI SDK (it would conflict with the Agent SDK's tool loop), the pattern must be implemented directly in `SessionContext` or `ChatPanel`.

The `GET /api/events` endpoint (file-change notifications) uses `EventSource` correctly because it is a GET. It connects once on mount and routes `file-change` events to `triggerRefresh()` from `EditorProvider`.

**Primary recommendation:** One new context (`SessionContext`) owns tabId, session lifecycle, message list, and the chat SSE connection. `ChatPanel` is a pure display component that reads from context and calls context actions. `EventSource` for file events lives in `SessionContext` or a dedicated `useFileEvents` hook alongside `EditorProvider.triggerRefresh()`.

---

## Standard Stack

### Core (no new installs required)

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `react` | 19.2.4 | `useState`, `useEffect`, `useRef`, `useContext`, `useCallback`, `useReducer` | Already installed; React 19 concurrent features available |
| `react-markdown` | ^10.1.0 | Markdown rendering in chat messages | Already installed, already used in `Reader.tsx` |
| `remark-gfm` | ^4.0.1 | GFM tables/strikethrough/code in markdown | Already installed, already used in `Reader.tsx` |
| `next/navigation` | 16.2.1 | `useParams()` for detecting active book/chapter | Already installed |
| `TextDecoder` + `ReadableStream` | Native (browser) | Decode SSE chunks from fetch response body | Zero-dependency, native browser API |
| `EventSource` | Native (browser) | Subscribe to GET /api/events for file changes | Zero-dependency, native browser API |

**No new npm installs needed for Phase 3.**

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `fetch` + `ReadableStream` for POST SSE | `EventSource` | EventSource only supports GET — cannot POST `{tabId, message}` |
| `fetch` + `ReadableStream` for POST SSE | Vercel AI SDK `useChat` | Vercel AI SDK wraps the tool loop; conflicts with Agent SDK's internal tool loop |
| Manual SSE parsing | `eventsource-parser` npm package | Adds dependency; manual implementation is ~20 lines and well-understood |
| `react-markdown` in chat | Custom markdown | react-markdown already installed + configured in Reader; consistent rendering |

---

## Architecture Patterns

### Recommended Project Structure

```
components/
├── SessionContext.tsx    # Provider: tabId, session lifecycle, messages, SSE
├── ChatPanel.tsx         # Chat UI: message list + input + book picker
├── ToolCallCard.tsx      # Collapsible card for tool_call events
├── SkillBadge.tsx        # Inline badge for book-genesis skill invocations
└── BookPicker.tsx        # Dropdown to select active book folder

app/
├── layout.tsx            # MODIFIED: 3-column layout Sidebar | ChatPanel | Reader wrapper
└── [book]/[chapter]/
    └── page.tsx          # MODIFIED: remove Panel, Reader goes in layout
```

### Pattern 1: SSE consumption from POST endpoint (fetch + ReadableStream)

**What:** Use `fetch()` to POST the message, then stream the response body with `getReader()` + `TextDecoder`. Parse SSE format manually: buffer incoming chunks, split on `\n\n`, extract `data:` lines, parse JSON.

**When to use:** Any time you need to stream from a POST endpoint. EventSource is GET-only.

**Critical detail:** SSE chunks are not guaranteed to arrive on `\n\n` boundaries. A single chunk from `getReader()` may contain multiple events, or split one event across two reads. Always maintain a buffer and process complete `data: ...\n\n` units before parsing.

```typescript
// Source: MDN ReadableStream + established pattern (Vercel AI SDK internals)
// Called inside SessionContext when user sends a message

async function streamChat(tabId: string, message: string, onEvent: (e: SSEEvent) => void) {
  const response = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ tabId, message }),
    signal: abortControllerRef.current.signal,
  });

  if (!response.ok || !response.body) {
    throw new Error("Chat request failed");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });

    // Process all complete SSE events in the buffer
    const parts = buffer.split("\n\n");
    buffer = parts.pop() ?? ""; // Keep incomplete trailing part

    for (const part of parts) {
      const line = part.trim();
      if (!line.startsWith("data:")) continue;
      const json = line.slice("data:".length).trim();
      try {
        const event = JSON.parse(json) as SSEEvent;
        onEvent(event);
      } catch {
        // Malformed JSON — skip
      }
    }
  }
}
```

### Pattern 2: EventSource for GET /api/events (file-change notifications)

**What:** Native `EventSource` connected to `GET /api/events`. Route all `file-change` events to `EditorProvider.triggerRefresh()`.

**When to use:** Persistent, unidirectional, GET-based SSE streams.

**Lifecycle:** Create `EventSource` in `useEffect` after session is established. Destroy on unmount (`eventSource.close()`). The `GET /api/events` endpoint stays open indefinitely — one connection per tab.

```typescript
// Source: MDN EventSource API
// Lives in SessionContext or a useFileEvents() hook

useEffect(() => {
  const es = new EventSource("/api/events");

  es.onmessage = (e) => {
    const event = JSON.parse(e.data);
    if (event.type === "file-change") {
      triggerRefresh(); // from EditorProvider
    }
    // "ping" type: silently ignore
  };

  es.onerror = () => {
    // EventSource auto-reconnects — no manual handling needed
  };

  return () => es.close();
}, []); // mount once per tab lifecycle
```

### Pattern 3: Session lifecycle in React (mount, heartbeat, unmount)

**What:** `SessionContext` generates a stable `tabId` via `crypto.randomUUID()` (stored in `useRef` — survives re-renders without causing them). On mount: POST `/api/session`. On unmount: DELETE `/api/session`. Heartbeat: `setInterval` every 30 seconds, POST `/api/heartbeat`.

**Key constraint:** `tabId` must be stable across re-renders. Use `useRef`, not `useState`.

**Key constraint:** The heartbeat interval must be cleared on unmount and the session deleted — otherwise the server-side GC will clean up the session in 45 seconds, but the heartbeat will log errors.

```typescript
// Source: React docs — useEffect cleanup, useRef stability
// SessionContext.tsx

const tabIdRef = useRef<string>(crypto.randomUUID());
const heartbeatRef = useRef<ReturnType<typeof setInterval> | null>(null);

useEffect(() => {
  const tabId = tabIdRef.current;

  // Create session (no cwd yet — cwd provided after user picks a book)
  // Actual session creation with cwd happens in startSession(book.path)

  heartbeatRef.current = setInterval(() => {
    fetch("/api/heartbeat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tabId }),
    });
  }, 30_000);

  return () => {
    if (heartbeatRef.current) clearInterval(heartbeatRef.current);
    fetch("/api/session", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tabId }),
    });
  };
}, []);
```

**Session creation with cwd** happens when the user selects a book, not on mount. Mount only initializes the heartbeat loop. `POST /api/session` with `{tabId, cwd}` is called when user picks a book from `BookPicker`.

### Pattern 4: Streaming message state (appending tokens without re-rendering full list)

**What:** Store messages as an array. The in-progress assistant message is a mutable ref or separate state. Append token text to the current message; on `done` event, move to messages array.

**Why separate:** Appending a character to a string in `useState` triggers a re-render of the entire message list on every token. With a high-frequency token stream (~30 tokens/sec), this makes the list flicker. The pattern is to accumulate the streaming message in a `useRef` and only call `setState` at a lower rate or on `done`.

**Recommended approach for this project:** Use `useReducer` for message list (clean dispatch pattern). The streaming token accumulates in a `streamingText` state (separate from messages). On `done`, move `streamingText` into messages. This is simple and sufficient for a single-user local app with low concurrent usage — no need for complex ref-batching.

```typescript
// SSEEvent union type — matches app/api/chat/route.ts translateToSSE() output
type SSEEvent =
  | { type: "init"; sessionId: string }
  | { type: "token"; text: string }
  | { type: "tool_call"; tools: Array<{ name: string; input: Record<string, unknown> }> }
  | { type: "done"; sessionId?: string }
  | { type: "error"; message: string; retryAfter?: number };

// Message union type
type ChatMessage =
  | { role: "user"; text: string }
  | { role: "assistant"; text: string; toolCalls: ToolCall[]; skills: string[] }
  | { role: "system"; subtype: "init" | "error" | "cold-start"; text: string };

interface ToolCall {
  name: string;
  input: Record<string, unknown>;
}
```

### Pattern 5: Detecting book-genesis skill invocations

**What:** When Claude Code invokes a skill, the Agent SDK emits a `tool_call` event. Claude Code skills are invoked as slash commands internally — the tool name in the SSE event will be something like `mcp__bash` (for a bash execution) or a direct slash command expansion.

**How skills appear in tool_call events:** Claude Code executes skills by running `claude /skill-name` as a sub-agent or by executing the skill script via bash. The `tool_call` event's `name` field will be `Bash` (for CLI execution) and the `input.command` field will contain the skill invocation string.

**Known book-genesis skills** (from `~/.claude/skills/`): `narrative-foundation`, `prose-craft`, `ruthless-editor`, `beta-reader`, `editorial-package`, `manuscript-manager`, `book-genesis`, `production-prep`, `series-architect`.

**Detection approach:** Scan `tool_call.tools[].input` for strings matching known skill names. When `input.command` contains a skill name pattern (e.g. `"/narrative-foundation"`, `"prose-craft"`, `"ruthless-editor"`), emit a `SkillBadge` for that message.

```typescript
// Source: analysis of ~/.claude/skills/ directory structure
const BOOK_GENESIS_SKILLS = new Set([
  "narrative-foundation",
  "prose-craft",
  "ruthless-editor",
  "beta-reader",
  "editorial-package",
  "manuscript-manager",
  "book-genesis",
  "production-prep",
  "series-architect",
]);

function detectSkill(tools: ToolCall[]): string | null {
  for (const tool of tools) {
    const cmd = typeof tool.input?.command === "string" ? tool.input.command : "";
    for (const skill of BOOK_GENESIS_SKILLS) {
      if (cmd.includes(skill)) return skill;
    }
    // Also check tool.name directly for future MCP-style skill calls
    if (BOOK_GENESIS_SKILLS.has(tool.name)) return tool.name;
  }
  return null;
}
```

### Pattern 6: Layout restructure — 3-column flex

**What:** Modify `app/layout.tsx` to add `ChatPanel` between `Sidebar` and the `<main>` children. The `<main>` becomes the Reader wrapper with `flex-1 overflow-y-auto`.

**Constraint from existing code:** `app/[book]/[chapter]/page.tsx` renders `<Reader>` + `<Panel>`. With the new layout, the Reader column is handled at the layout level. The chapter page should only render `<Reader>` (no `<Panel>` — Panel is being removed). Reader needs to be lifted from the page into a column in the layout.

**Two approaches:**
1. Keep Reader in the page but wrap `<main>` with `overflow-y-auto` and constrain it to `flex-1` — this is the simpler change. The chapter page renders `<Reader>` which fills its column. This avoids moving the Reader out of the page route.
2. Extract Reader into the layout — requires passing book/chapter slugs to the layout, which is complex in Next.js App Router.

**Recommended approach:** Keep Reader in the page. The layout only adds the ChatPanel column. The 3-column structure is:

```
layout.tsx:
<div class="flex h-screen overflow-hidden">
  <Sidebar />                          // w-64, min-h-screen
  <SessionProvider>
    <ChatPanel />                      // flex-1, overflow-y-auto
    <main class="flex-1 overflow-y-auto">
      {children}                       // Reader lives here in [book]/[chapter]/page.tsx
    </main>
  </SessionProvider>
</div>
```

**Height constraint:** Use `h-screen overflow-hidden` on the root flex container — each column scrolls independently. Without this, the whole page scrolls as one unit and both panels move together.

### Pattern 7: BookPicker — fetching book list client-side

**What:** `BookPicker` is a dropdown at the top of `ChatPanel`. It fetches `/api/books` on mount, shows book titles, and on selection calls `startSession(book.path)` from `SessionContext`.

**Key:** `Book.path` is the absolute filesystem path (from `lib/books.ts`). This is what gets passed as `cwd` to `POST /api/session`.

```typescript
// BookPicker.tsx simplified shape
// GET /api/books returns: { books: Array<{ slug, title, path, chapters }> }
// book.path is the absolute fs path needed for cwd
```

### Anti-Patterns to Avoid

- **Using EventSource for POST /api/chat:** EventSource only supports GET. Will fail silently or throw.
- **Storing tabId in useState:** Causes re-renders when tabId is set; use `useRef` instead.
- **Appending tokens in message array state:** Every token triggers full list re-render. Use separate `streamingText` state.
- **Not cleaning up EventSource on unmount:** EventSource stays open and accumulates; must call `.close()` in useEffect cleanup.
- **Creating session on layout mount without cwd:** Session store requires cwd at creation. Do not call `POST /api/session` until user picks a book.
- **Using `layout.tsx` metadata export with SessionContext:** `layout.tsx` exports `metadata` — this is a Server Component. `SessionContext` is a client component (`"use client"`). The provider must be in a separate file imported into `layout.tsx`, not inline.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Markdown in chat messages | Custom markdown parser | `react-markdown` + `remark-gfm` | Already installed, tested, handles edge cases (GFM tables, code blocks, nested lists) |
| SSE parsing | Complex streaming state machine | ~20-line manual `\n\n` split + `data:` extraction | The server sends clean `data: {...}\n\n` format — a simple buffer pattern is all that's needed |
| Auto-scroll to bottom | Intersection Observer, scroll position math | `scrollIntoView()` on the last message ref after state update | Idiomatic React pattern; no library needed |
| Session ID generation | UUID library | `crypto.randomUUID()` | Native browser API in all modern browsers, no dependency |

**Key insight:** This phase has no complex algorithmic problems. The "hard" problems (SSE protocol, session management, file watching) are already solved in Phases 1-2. Phase 3 is React wiring.

---

## Common Pitfalls

### Pitfall 1: EventSource cannot POST
**What goes wrong:** Developer reaches for `EventSource` as the "SSE way" to consume chat, since `GET /api/events` works with it.
**Why it happens:** EventSource is the browser's native SSE API. The POST requirement is non-obvious.
**How to avoid:** Use `fetch()` + `response.body.getReader()` for `POST /api/chat`. Reserve `EventSource` for `GET /api/events` only.
**Warning signs:** `EventSource` constructor only accepts a URL, not options — no way to set method or body.

### Pitfall 2: SSE chunk boundaries
**What goes wrong:** Parsing `data:` lines directly from each `reader.read()` chunk fails when an event spans two chunks or a chunk contains multiple events.
**Why it happens:** TCP/HTTP framing is unrelated to SSE event boundaries. A chunk may be: `"data: {\"type\":\"to"` — incomplete JSON.
**How to avoid:** Always buffer chunks. Accumulate in a string, split on `\n\n`, keep the trailing incomplete part in the buffer for the next iteration.
**Warning signs:** Intermittent JSON parse errors in the console.

### Pitfall 3: layout.tsx is a Server Component — cannot have "use client" hooks directly
**What goes wrong:** Adding `useState` or `useEffect` directly in `layout.tsx`, which exports `metadata`.
**Why it happens:** Next.js App Router `layout.tsx` with `export const metadata` is a Server Component.
**How to avoid:** Create a separate `components/SessionContext.tsx` with `"use client"` and import it into `layout.tsx` as a child wrapper. The layout remains a Server Component; the context is a client boundary.
**Warning signs:** `Error: useState is not supported in Server Components`.

### Pitfall 4: h-screen without overflow-hidden makes columns non-independent
**What goes wrong:** Both ChatPanel and Reader scroll together; long chat or long chapter causes one panel to push the other.
**Why it happens:** Without explicit height constraints, flex children grow with content rather than being fixed-height scrolling containers.
**How to avoid:** Apply `h-screen overflow-hidden` to the root flex container. Each column gets `overflow-y-auto` to scroll independently.
**Warning signs:** Scrolling in chat scrolls the Reader too.

### Pitfall 5: Session created before book is selected
**What goes wrong:** `POST /api/session` called on mount without a cwd → 400 error ("tabId and cwd required").
**Why it happens:** Natural instinct is to initialize everything on mount.
**How to avoid:** On mount, only initialize `tabId` and start heartbeat. Defer `POST /api/session` to when user selects a book (cwd becomes available). Show "pick a book to start" state in ChatPanel if no active session.

### Pitfall 6: Abort controller for fetch stream conflicts with session abort controller
**What goes wrong:** Using the session's AbortController (from `lib/session-store`) for the fetch request on the client — these are different processes. The server has one AbortController; the client needs its own for fetch cancellation.
**Why it happens:** Naming confusion — both sides have an "abort controller".
**How to avoid:** Client-side `ChatPanel`/`SessionContext` creates its own `AbortController` for the `fetch()` call. This controls the HTTP connection. The server-side `abortController` in session-store controls the Agent SDK. They are separate and independent.

### Pitfall 7: Skill detection is fragile if over-specified
**What goes wrong:** Hard-coded exact string match on tool names that may change between Claude Code versions.
**Why it happens:** Attempting to precisely identify skill invocations.
**How to avoid:** Use substring search on `input.command` fields for known skill names. If a tool_call has `Bash` as name and `input.command` contains a skill name pattern, it's a skill invocation. Log unknown tool names to console to discover new patterns during development.

---

## Code Examples

### SSE type definitions aligned with route.ts output

```typescript
// Source: app/api/chat/route.ts translateToSSE() — verified by direct inspection

// These are the EXACT event shapes emitted by POST /api/chat:
type InitEvent    = { type: "init"; sessionId: string };
type TokenEvent   = { type: "token"; text: string };
type ToolCallEvent = { type: "tool_call"; tools: Array<{ name: string; input: Record<string, unknown> }> };
type DoneEvent    = { type: "done"; sessionId?: string };
type ErrorEvent   = { type: "error"; message: string; retryAfter?: number };
type SSEEvent = InitEvent | TokenEvent | ToolCallEvent | DoneEvent | ErrorEvent;

// GET /api/events emits:
type FileChangeEvent = { type: "file-change"; path: string; fileChangeType: "change" | "add" | "unlink" };
type PingEvent = { type: "ping" };
```

### BookPicker fetching books and extracting cwd

```typescript
// Source: GET /api/books → lib/books.ts getBookTree() → lib/types.ts Book interface
// book.path is the absolute filesystem path (e.g. "C:/Users/felip/Documents/livros/my-book")
// This is the value to pass as cwd to POST /api/session

const response = await fetch("/api/books");
const tree: BookTree = await response.json();
// tree.books[0].path === absolute path to book directory
// tree.books[0].title === human-readable title
```

### ToolCallCard: identifying file operations vs commands

```typescript
// Source: Anthropic Claude Code tool names (from Agent SDK usage patterns)
// Common tool names from Claude Code:
// "Write"  — writes file (input.file_path, input.content)
// "Read"   — reads file (input.file_path)
// "Bash"   — runs command (input.command)
// "Edit"   — patches file (input.file_path, input.old_string, input.new_string)
// "Glob"   — file search (input.pattern)
// "Grep"   — content search (input.pattern)
// "LS"     — directory listing (input.path)

function getToolIcon(name: string): string {
  if (["Write", "Edit"].includes(name)) return "✏️";
  if (name === "Read") return "📄";
  if (name === "Bash") return "⚡";
  if (["Glob", "Grep", "LS"].includes(name)) return "🔍";
  return "🔧";
}
```

### Layout change: 3-column from current 2-column

```typescript
// Current layout.tsx (to be modified):
// <div class="flex min-h-screen">
//   <Sidebar />
//   <main class="flex-1 overflow-y-auto">{children}</main>
// </div>

// New layout.tsx:
// <div class="flex h-screen overflow-hidden">
//   <Sidebar />
//   <SessionProvider>  {/* "use client" — separate file */}
//     <ChatPanel />                       {/* flex-1 overflow-y-auto */}
//     <main class="flex-1 overflow-y-auto">{children}</main>
//   </SessionProvider>
// </div>
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `EventSource` for all SSE | `EventSource` for GET, `fetch` + `getReader()` for POST | Industry standard 2020+ | POST SSE requires fetch; EventSource is GET-only |
| Vercel AI SDK `useChat` | Manual SSE parsing when Agent SDK owns tool loop | 2024 | Vercel AI SDK conflicts with Agent SDK's internal tool execution |
| Token-by-token `setState` | Streaming text in separate state, commit on `done` | React 18+ | Reduces re-render frequency during streaming |

---

## Open Questions

1. **Does book.path from GET /api/books work as cwd on Windows?**
   - What we know: `lib/books.ts` uses `path.join(BOOKS_DIR, bookSlug)` — produces Windows-style paths on Windows (backslash or forward-slash depending on Node.js behavior).
   - What's unclear: Whether the Agent SDK / Claude Code CLI accepts Windows-style absolute paths as `cwd` on Windows 11.
   - Recommendation: Pass `book.path` directly (already used in Phase 2 as cwd — if sessions work in Phase 2, the path format is already validated). Low risk.

2. **Skill detection confidence**
   - What we know: Skills at `~/.claude/skills/` are bash scripts. Claude Code invokes them as slash commands or via Bash tool.
   - What's unclear: The exact tool call shape when Claude Code invokes a skill vs runs an arbitrary bash command. The tool name will be `Bash` in both cases; detection relies on `input.command` substring matching.
   - Recommendation: During Phase 3 execution, test by sending a message like "run the prose-craft skill" and log the raw tool_call events to identify the exact invocation pattern. Badge detection can be refined in a follow-up without blocking the initial implementation.

3. **Reader positioning in the layout**
   - What we know: `app/[book]/[chapter]/page.tsx` renders `<Reader>`. With the new layout, the chapter page is `{children}` in the `<main>` column.
   - What's unclear: Whether `Panel` (old rewrite/suggestion panel) should be removed from `page.tsx` in Phase 3 or kept. REQUIREMENTS.md marks CLEN-01 (remove old panels) as Phase 4.
   - Recommendation: Keep `<Panel>` in `page.tsx` for Phase 3. The `Panel` component currently only renders when `panel.type !== "closed"` — it's invisible by default. It will be removed in Phase 4.

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| React 19 | All client components | ✓ | 19.2.4 | — |
| `react-markdown` | Chat message rendering | ✓ | ^10.1.0 | — |
| `remark-gfm` | GFM in chat | ✓ | ^4.0.1 | — |
| `crypto.randomUUID()` | tabId generation | ✓ | Native browser | — |
| `EventSource` | GET /api/events | ✓ | Native browser | — |
| `fetch` + `ReadableStream` | POST /api/chat SSE | ✓ | Native browser | — |
| `GET /api/books` | BookPicker | ✓ | Implemented Phase 1 | — |
| `POST /api/session` | Session creation | ✓ | Implemented Phase 2 | — |
| `POST /api/chat` | Chat streaming | ✓ | Implemented Phase 2 | — |
| `GET /api/events` | File-change notifications | ✓ | Implemented Phase 2 | — |
| `POST /api/heartbeat` | Session keepalive | ✓ | Implemented Phase 2 | — |

**Missing dependencies with no fallback:** None.

**All dependencies are available. Phase 3 is unblocked.**

---

## Sources

### Primary (HIGH confidence)

- Direct inspection of `app/api/chat/route.ts` — exact SSE event format and shapes
- Direct inspection of `app/api/events/route.ts` — file-change event format
- Direct inspection of `app/api/session/route.ts` + `app/api/heartbeat/route.ts` — session API contracts
- Direct inspection of `lib/books.ts` + `lib/types.ts` — Book.path field type and origin
- Direct inspection of `components/EditorProvider.tsx` — triggerRefresh() API
- Direct inspection of `app/layout.tsx` + `app/[book]/[chapter]/page.tsx` — current layout structure
- Direct inspection of `package.json` — installed dependencies confirmed
- Direct inspection of `~/.claude/skills/` listing — book-genesis skill names

### Secondary (MEDIUM confidence)

- MDN Web API: EventSource — GET-only limitation is documented in the spec
- MDN Web API: ReadableStream.getReader() — fetch streaming pattern
- React docs: useEffect cleanup, useRef stability guarantees

### Tertiary (LOW confidence)

- Skill invocation shape in tool_call events — inferred from `~/.claude/skills/` structure + Agent SDK behavior. Not directly observed. Marked as open question.

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all deps verified via package.json inspection
- Architecture: HIGH — all API contracts verified by direct file inspection
- SSE patterns: HIGH — patterns directly match implemented route handlers
- Skill detection: MEDIUM — skill names confirmed from directory listing; exact tool_call shape for skill invocations needs runtime validation

**Research date:** 2026-03-27
**Valid until:** 2026-04-27 (stable dependencies, no fast-moving libraries)
