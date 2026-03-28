# Phase 3: Chat UI - Context

**Gathered:** 2026-03-28
**Status:** Ready for planning

<domain>
## Phase Boundary

Frontend components that let a user pick a book, chat with Claude Code, and see the conversation streaming in real-time alongside the manuscript reader. New components: ChatPanel, SessionContext (provider), BookPicker, ToolCallCard, SkillBadge. Modified: layout.tsx (side-by-side split), EditorProvider (session state).

</domain>

<decisions>
## Implementation Decisions

### Layout Split
- **D-19:** 50/50 fixed split — chat and reader each get half the available width (after sidebar). No drag handle, no resize.
- **D-20:** Chat on the LEFT — layout order is `Sidebar(w-64) | Chat(flex-1) | Reader(flex-1)`. Chat is the primary workspace, reader is reference.

### Chat Visual
- **D-21:** Message rendering — Claude's discretion. Recommended: flat list (clean, terminal-like, matches Claude Code web aesthetic). Dark theme consistent with existing zinc-950/zinc-900.
- **D-22:** Markdown in responses — Claude's discretion. Recommended: full markdown with react-markdown (already installed) + code blocks.
- **D-23:** Input area — Claude's discretion. Recommended: auto-grow textarea, Enter sends, Shift+Enter new line.

### Tool Call Display
- **D-24:** Collapsible cards — tool calls rendered as cards with icon + tool name. Click to expand and see details (file path, content changed, command output). Collapsed by default.
- **D-25:** Skill badges — Claude's discretion on placement. Recommended: inline with the message when Claude invokes a book-genesis skill.

### Book Picker
- **D-26:** Book picker location — Claude's discretion. Recommended: top of chat panel as dropdown showing active book.
- **D-27:** Cold start UI — Claude's discretion. Recommended: spinner + text message in chat area.

### Claude's Discretion
- Message style (bubbles vs flat)
- Markdown rendering depth
- Input component design (auto-grow vs fixed)
- Skill badge placement and visual style
- Book picker exact placement
- Cold start indicator design
- Auto-scroll behavior on new messages
- Empty state when no messages yet

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Phase 2 API (MUST READ — these are the data sources)
- `app/api/chat/route.ts` — SSE event format: `{type: 'token'|'tool_call'|'init'|'done'|'error', ...}`. POST accepts `{tabId, message}`.
- `app/api/events/route.ts` — SSE file-change events: `{type: 'file-change', path, fileChangeType}`. GET with persistent connection.
- `app/api/session/route.ts` — POST `{tabId, cwd}` creates session, DELETE `{tabId}` destroys.
- `app/api/heartbeat/route.ts` — POST `{tabId}` updates lastSeen.

### Existing UI Components (MUST READ — maintain consistency)
- `app/layout.tsx` — current layout structure: `Sidebar + main`. Must be modified for 3-column split.
- `components/EditorProvider.tsx` — context provider with `refreshKey`, `triggerRefresh()`, panel state.
- `components/Sidebar.tsx` — w-64, dark zinc-900, book tree with expand/collapse.
- `components/Reader.tsx` — markdown rendering with react-markdown + remarkGfm, text selection.
- `app/globals.css` — existing styles, dark theme.

### Research
- `.planning/research/FEATURES.md` — feature landscape and reference patterns
- `.planning/phases/02-api-layer/02-RESEARCH.md` — SDK message types for SSE parsing

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `react-markdown` + `remark-gfm` — already installed, used by Reader. Reuse for chat message markdown rendering.
- `EditorProvider` — has `refreshKey`/`triggerRefresh()`. Extend or create parallel `SessionContext` for chat state.
- `Sidebar` — w-64, complete with book tree. Keep as-is, only change layout wrapper.
- `Reader` — full markdown reader with text selection. Keep as-is, just reposition in layout.
- Dark theme (zinc-950 bg, zinc-900 sidebar, zinc-100 text) — established, maintain.

### Established Patterns
- Client components use `"use client"` directive
- Data fetching via `fetch()` to API routes
- Context providers at layout level
- Tailwind CSS for all styling, no CSS modules

### Integration Points
- New `SessionContext` provider wraps the app — manages tabId, session lifecycle, SSE connections
- `ChatPanel` consumes SSE from `POST /api/chat` via `EventSource` or `fetch` with ReadableStream
- `ChatPanel` sends messages via `POST /api/chat` with `{tabId, message}`
- Layout.tsx modified: `Sidebar | ChatPanel | Reader` (3-column)
- `EditorProvider.triggerRefresh()` called when file-change events arrive (from `GET /api/events`)

</code_context>

<specifics>
## Specific Ideas

No specific visual references given — open to standard approaches that match the existing dark zinc theme and feel like a professional manuscript editing tool, not a generic chatbot.

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 03-chat-ui*
*Context gathered: 2026-03-28*
