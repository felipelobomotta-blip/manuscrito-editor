# Roadmap: Manuscrito Editor

## Overview

Replace the old JSON-based suggestion system with a persistent Claude Code CLI chat interface. Four phases follow the dependency chain: server infrastructure first, streaming API second, chat UI third, and full integration last. Each phase is independently verifiable before the next begins.

## Phases

- [x] **Phase 1: Foundation** - Server-side session store, file watcher, and event bus (completed 2026-03-28)
- [x] **Phase 2: API Layer** - Streaming chat route, file-change SSE, session endpoint (completed 2026-03-28)
- [x] **Phase 3: Chat UI** - ChatPanel, SessionContext, book picker, agent visibility (completed 2026-03-28)
- [ ] **Phase 4: Integration** - DiffView wiring, FloatingToolbar, sidebar context, cleanup

## Phase Details

### Phase 1: Foundation
**Goal**: Server infrastructure that all other phases depend on is in place and safe from known process-leak pitfalls.
**Depends on**: Nothing (first phase)
**Requirements**: CHAT-02, CHAT-04
**Success Criteria** (what must be TRUE):
  1. A session can be created, stored, and retrieved by ID in the server-side Map without restarting the Next.js dev server
  2. The file watcher detects changes in a book directory and emits events to the EventBus without false positives on Windows
  3. Process cleanup handlers fire on `SIGTERM`/`exit` and do not leave orphaned Claude child processes after hot reload
**Plans**: 2 plans
Plans:
- [x] 01-01-PLAN.md — Install packages, update next.config.ts, create lib/event-bus.ts
- [x] 01-02-PLAN.md — Create lib/session-store.ts and lib/file-watcher.ts
**UI hint**: no

### Phase 2: API Layer
**Goal**: Streaming chat and file-change events are deliverable via HTTP and verifiable with curl before any UI is built.
**Depends on**: Phase 1
**Requirements**: CHAT-01, CHAT-03, FILE-01, FILE-02, AGNT-02
**Success Criteria** (what must be TRUE):
  1. `POST /api/chat` streams tokens in real-time (tokens appear progressively in curl output, not all at once after completion)
  2. A mid-stream `AbortController` signal from the client stops generation and closes the SSE stream cleanly
  3. `GET /api/events` delivers a file-change event to the browser within 1 second of a file being saved in the watched directory
  4. Session resume (`resume: sessionId`) carries conversation context across multiple sequential requests
**Plans**: 3 plans
Plans:
- [x] 02-01-PLAN.md — Create app/api/session/route.ts (POST + DELETE) and app/api/heartbeat/route.ts (POST)
- [x] 02-02-PLAN.md — Create app/api/chat/route.ts — streaming SSE via Agent SDK query()
- [x] 02-03-PLAN.md — Create app/api/events/route.ts — persistent SSE for file-change events
**UI hint**: no

### Phase 3: Chat UI
**Goal**: User can open the app, pick a book folder, and have a real streaming conversation with Claude Code visible in the browser.
**Depends on**: Phase 2
**Requirements**: CHAT-04, AGNT-01, AGNT-02, AGNT-03, LAYO-01, LAYO-02, LAYO-03
**Success Criteria** (what must be TRUE):
  1. User can select a book folder from a picker before the first message; Claude Code session uses that folder as its working directory
  2. Chat messages stream token by token; a spinner appears during the cold-start window (5-30s) and switches to a streaming indicator once tokens flow
  3. Tool calls (file reads, edits, commands) appear inline in the message list as Claude executes them
  4. Skill invocation badges surface which book-genesis skill Claude is using
  5. Side-by-side layout renders chat panel and manuscript reader simultaneously; sidebar book/chapter navigation remains functional
**Plans**: 5 plans
Plans:
- [x] 03-01-PLAN.md — Create lib/chat-types.ts — shared SSE types, ChatMessage union, skill detection
- [x] 03-02-PLAN.md — Create components/SessionContext.tsx — session lifecycle, SSE streaming, file events
- [x] 03-03-PLAN.md — Create components/ToolCallCard.tsx + components/SkillBadge.tsx — agent visibility
- [x] 03-04-PLAN.md — Create components/ChatPanel.tsx + components/BookPicker.tsx — full chat interface
- [x] 03-05-PLAN.md — Modify app/layout.tsx + app/[book]/[chapter]/page.tsx — 3-column layout wiring
**UI hint**: yes

### Phase 4: Integration
**Goal**: The live editing loop is complete — Claude edits a file, the reader refreshes, diff highlighting shows what changed, and old panels are removed.
**Depends on**: Phase 3
**Requirements**: FILE-03, FILE-04, CLEN-01, CLEN-02
**Success Criteria** (what must be TRUE):
  1. When Claude edits a chapter file, the reader panel auto-refreshes and shows the updated content without a manual reload
  2. The DiffView shows word-level inline diff highlighting when a file is modified by Claude
  3. Selecting text in the reader and using the FloatingToolbar pre-fills the chat input with that text as context
  4. The old SuggestionPanel and RewritePanel are removed from the default layout (accessible only via a hidden fallback toggle)
**Plans**: TBD
**UI hint**: yes

## Progress

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. Foundation | 2/2 | Complete   | 2026-03-28 |
| 2. API Layer | 3/3 | Complete   | 2026-03-28 |
| 3. Chat UI | 5/5 | Complete   | 2026-03-28 |
| 4. Integration | 0/TBD | Not started | - |
