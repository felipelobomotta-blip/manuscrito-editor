# Manuscrito Editor

## What This Is

A web-based manuscript editor that serves as a frontend for Claude Code CLI with the book-genesis skill pipeline. Users open the app, choose a book/folder to work on, and interact through a chat interface that spawns a persistent Claude Code CLI session behind the scenes. Claude has full access to book-genesis skills (narrative-foundation, prose-craft, ruthless-editor, beta-reader, editorial-package, manuscript-manager, etc.) and decides autonomously which to use. A side-by-side layout shows the chat on one side and the manuscript reader on the other, with the reader auto-refreshing when Claude edits files.

## Core Value

The chat interface must feel like talking to Claude Code directly — with full book-genesis pipeline access — but in a browser with the manuscript visible beside it.

## Requirements

### Validated

- Reader renders markdown chapters with typography optimized for prose — existing
- Sidebar navigates between books and chapters — existing
- DiffView shows word-level diff highlighting — existing
- Session store infrastructure (in-process Map, heartbeat GC, process cleanup) — Phase 1
- File watcher infrastructure (chokidar, EventBus, Windows-safe config) — Phase 1
- Streaming chat API (POST /api/chat with Agent SDK query() → SSE) — Phase 2
- File-change events API (GET /api/events SSE from EventBus) — Phase 2
- Session lifecycle API (POST/DELETE /api/session + POST /api/heartbeat) — Phase 2

### Active

- [ ] Chat interface with streaming responses from Claude Code CLI
- [ ] Persistent Claude Code CLI session per browser tab (spawned on backend)
- [ ] User selects folder/book to set Claude Code working directory
- [ ] Claude Code has book-genesis skills available in the session
- [ ] Reader panel auto-refreshes when Claude edits manuscript files
- [ ] Side-by-side layout: chat + manuscript reader
- [ ] Manuscript-manager state file read/written automatically by Claude Code
- [ ] Chat replaces the old suggestion/rewrite JSON-based system
- [ ] Sidebar navigation persists — switching chapters updates reader context

### Out of Scope

- Multi-user support / authentication — single user (Felipe) for now
- Cloud deployment — runs locally
- Custom AI model selection in UI — uses Claude Code defaults
- Mobile responsive design — desktop-first, manuscript editing is desktop work
- Version control UI for manuscripts — git is handled externally

## Context

**Existing codebase:** Next.js 16 app with React 19, Tailwind 4, Anthropic SDK. Currently has a reader, sidebar, suggestion panel, rewrite panel, floating toolbar, and diff view. The old architecture uses JSON files in `requests/`/`responses/` directories for async communication with Claude — this gets replaced by a direct Claude Code CLI session.

**Claude Code CLI:** Can be spawned as a child process or used via `@anthropic-ai/claude-code` SDK. Supports streaming output. Skills (like book-genesis) are loaded from the user's `~/.claude/` configuration.

**Book-genesis pipeline skills available:**
- `book-genesis` — full pipeline orchestrator
- `narrative-foundation` — characters, emotional arc, theme
- `prose-craft` — opening hooks, dialogue, line-level quality
- `ruthless-editor` — structural surgery
- `beta-reader` — 3 simulated readers
- `editorial-package` — logline, synopsis, query letter, cover brief
- `manuscript-manager` — state tracking between sessions
- `production-prep` — proofreading, formatting
- `series-architect` — series bible, inter-volume hooks

**BOOKS_DIR:** Currently `C:/Users/felip/Desktop/Programacao/livros` — but will become user-selectable.

## Constraints

- **Tech stack**: Next.js 16 + React 19 + Tailwind 4 (existing, keep it)
- **Runtime**: Claude Code CLI must run server-side (Node.js child process or SDK)
- **Single user**: No auth needed, simplifies architecture
- **Local only**: Runs on localhost, no deployment concerns
- **Streaming**: Chat must stream tokens in real-time (not wait for full response)

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Claude Code CLI via SDK/spawn, not Anthropic API directly | Skills, tools, and full Claude Code context needed — raw API can't replicate this | -- Pending |
| Chat replaces old suggestion/rewrite system | One unified interface is simpler than multiple panels with different flows | -- Pending |
| Persistent session per tab | Manuscript work is long-running; re-spawning loses conversation context | -- Pending |
| User selects working directory | Different books live in different folders; Claude Code needs correct cwd | -- Pending |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd:transition`):
1. Requirements invalidated? -> Move to Out of Scope with reason
2. Requirements validated? -> Move to Validated with phase reference
3. New requirements emerged? -> Add to Active
4. Decisions to log? -> Add to Key Decisions
5. "What This Is" still accurate? -> Update if drifted

**After each milestone** (via `/gsd:complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state

---
*Last updated: 2026-03-28 after Phase 2 completion*
