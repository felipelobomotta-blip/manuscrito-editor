# Feature Landscape

**Domain:** AI-powered manuscript editor with chat-based Claude Code CLI integration
**Researched:** 2026-03-27
**Confidence:** HIGH for AI agent chat patterns (verified against live projects), MEDIUM for manuscript editor features

---

## Context: What This Milestone Is Adding

The existing codebase already has: markdown reader, sidebar navigation, diff view, suggestion panel, rewrite panel. The milestone adds a **chat interface that drives a persistent Claude Code CLI session**, replacing the old JSON-based async suggestion/rewrite flow.

The reference class is tools like Cursor, Windsurf Cascade, claude-code-webui, and siteboon's claudecodeui — not general writing assistants like Scrivener.

---

## Table Stakes

Features users expect. Missing = the product doesn't work or feels broken.

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| Streaming token output | Every modern AI chat streams — waiting for full response feels broken | Medium | SSE from backend to frontend; Claude Code SDK supports streaming natively |
| Abort/cancel in-progress generation | Agent might go down wrong path; must be stoppable | Low | SDK supports abort; needs UI button + backend cleanup |
| Message history display within session | Can't have a conversation without seeing what was said | Low | Standard chat bubble UI; already known pattern |
| Working directory selection | Claude Code must know which book/folder to work in | Low | Dropdown or file-picker; backend spawns process with correct cwd |
| Session persistence across page interactions | Long manuscript sessions; re-spawning loses context mid-edit | High | Claude Code SDK has `--resume` / session ID; backend must track per-tab |
| Auto-refresh reader when files change | Core value prop — watch Claude edit and see it live | Medium | chokidar v5 on server + SSE push to client; poll fallback acceptable |
| Indication that Claude is actively working | Users need to know agent is running vs idle | Low | Typing indicator or spinner; standard chat pattern |
| Display of tool calls / actions taken | Users need to know what Claude did (read file, edit file, run command) | Medium | Windsurf and claude-code-webui both show tool execution inline |
| Error display (Claude errors, process errors) | Silent failures are unacceptable | Low | Display stderr, process crash messages in chat |
| Current chapter context awareness | Claude should know which chapter is open in the reader | Low | Send chapter path as context with each message or session init |

---

## Differentiators

Features that make this product better than generic Claude Code web UIs. Not expected, but high value.

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| Side-by-side manuscript reader + chat | No other Claude Code web UI shows the actual content being edited alongside the chat | Low | Layout only; reader already exists |
| Word-level diff view on file changes | Shows exactly what Claude changed, not just "file was modified" | Medium | DiffView component already exists; trigger on file-change events |
| Book-genesis skill awareness in UI | Show available skills (narrative-foundation, ruthless-editor, etc.) as slash commands or suggested prompts | Medium | Skills are just Claude Code slash commands; surface them as UI affordances |
| Chapter-scoped file watching | Only watch and refresh files in the currently open book, not all books | Low | Filter chokidar events by current BOOKS_DIR/bookname path |
| Manuscript-manager state display | Show current manuscript state (word count, chapter status, edit stage) from the state file | High | Requires parsing state file format and rendering it; deferrable |
| Tool permission UI per session | Let user choose "auto-approve" vs "confirm each tool call" — relevant for destructive edits | Medium | Claude Code SDK supports permission modes; expose as session setting |
| Session resume after browser refresh | Reconnect to still-running Claude Code session if tab is refreshed | High | Requires session registry on backend with session IDs, reconnect logic |

---

## Anti-Features

Features to explicitly NOT build in this milestone.

| Anti-Feature | Why Avoid | What to Do Instead |
|--------------|-----------|-------------------|
| Multiple simultaneous Claude sessions per window | Adds state management complexity with near-zero benefit for solo use | One session per book; user switches books to change context |
| Voice input | Distraction from core; adds infrastructure complexity | Text-only chat; voice is a future v2 feature if ever |
| AI model selector in UI | Out of scope per PROJECT.md; Claude Code uses its own defaults | Use whatever Claude Code spawns with |
| Inline suggestion acceptance UI (old pattern) | The new chat replaces the suggestion/rewrite panel flow entirely | Route all edit commands through the chat interface |
| Markdown WYSIWYG editor | This is a reader + AI agent interface, not a manual writing tool | Keep the reader read-only; Claude does all edits via CLI |
| Collaboration / multi-user | Out of scope per PROJECT.md; single user local tool | No auth, no shared sessions |
| Chat history persistence across application restarts | Local tool, restarts are rare; history in the session is sufficient | Keep history in-memory per session; don't add a DB for this |
| Undo/redo for AI edits in the chat UI | Git is the version control layer; don't duplicate it | User uses git externally for rollbacks |
| Prompt templates library | Adds UI complexity; book-genesis skills already serve this purpose | Surface book-genesis skills as slash commands instead |

---

## Feature Dependencies

```
Working directory selection
  → Session spawn (Claude Code process needs cwd)
    → Session persistence (process must stay alive)
      → Session resume (reconnect to existing process after refresh)

Streaming token output
  → SSE or WebSocket transport
    → Abort/cancel (close the stream and kill generation)

File watcher (chokidar)
  → Auto-refresh reader (push SSE event when file changes)
    → Diff view on change (compare old/new content on change event)

Tool call display
  → Tool permission UI (show what's happening, allow/deny)
```

---

## MVP Feature Set

Minimum to make the core value proposition work: "talk to Claude Code and see it edit your manuscript live."

**Must ship:**
1. Working directory selection (book picker)
2. Persistent Claude Code CLI session per browser tab (backend)
3. Streaming chat with token output
4. Abort/cancel
5. Tool call display (inline, not blocking)
6. File watcher → auto-refresh reader panel
7. Current chapter as context sent with each message

**Defer to later:**
- Session resume after browser refresh (complex, low-frequency need)
- Manuscript-manager state display (useful but not core loop)
- Tool permission UI (default to auto-approve; add controls later)
- Diff-on-change integration (DiffView exists but wiring it to file events adds scope)

---

## Reference Implementations Studied

- **claude-code-webui (sugyan)**: Streaming, session management, tool permissions, project picker, conversation history restore — closest reference to what we're building
- **siteboon/claudecodeui**: Multi-session support, mobile-responsive, session scoping
- **Windsurf Cascade**: Per-file diff preview after changes, plan mode before execution, real-time awareness of all editor actions
- **Cursor Composer**: Autonomous multi-file agent, chain-of-thought visibility, parallel agent sessions

---

## Sources

- [GitHub: sugyan/claude-code-webui](https://github.com/sugyan/claude-code-webui)
- [GitHub: siteboon/claudecodeui](https://github.com/siteboon/claudecodeui)
- [Cursor Features](https://cursor.com/features)
- [Windsurf Cascade docs](https://docs.windsurf.com/windsurf/cascade/cascade)
- [Claude Code on the web — official docs](https://code.claude.com/docs/en/claude-code-on-the-web)
- [chokidar npm](https://www.npmjs.com/package/chokidar) — v5, ESM-only, Node 20+
- [SSE vs WebSockets for real-time updates — DEV Community](https://dev.to/okrahul/real-time-updates-in-web-apps-why-i-chose-sse-over-websockets-k8k)
- [Writing software comparison 2026 — Laterpress](https://www.laterpress.com/comparisons/writing-software-compared/)
- [AI UX patterns 2026 — Substack](https://nurxmedov.substack.com/p/ai-ux-patterns-in-2026-from-assistants)
