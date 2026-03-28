# Requirements: Manuscrito Editor

**Defined:** 2026-03-27
**Core Value:** Chat interface that feels like talking to Claude Code directly — with full book-genesis pipeline access — in a browser with the manuscript visible beside it.

## v1 Requirements

### Chat & Session

- [x] **CHAT-01**: User can send messages via chat interface and receive streaming token responses
- [x] **CHAT-02**: Session persists across messages within the same browser tab (resume via sessionId)
- [x] **CHAT-03**: User can abort/cancel generation mid-stream
- [x] **CHAT-04**: User can select working directory (book folder) before starting a session

### Agent Visibility

- [x] **AGNT-01**: Chat displays tool calls inline (file edits, reads, commands Claude is executing)
- [x] **AGNT-02**: Loading/thinking state indicator with cold start handling (5-30s SDK startup)
- [x] **AGNT-03**: Skill invocation badges show which book-genesis skill is active

### File Integration

- [x] **FILE-01**: Reader panel auto-refreshes when Claude edits manuscript files
- [x] **FILE-02**: File watcher monitors active book directory for changes
- [ ] **FILE-03**: Diff view shows inline changes when files are modified
- [ ] **FILE-04**: FloatingToolbar sends selected text to chat as context/prompt prefix

### Layout & Navigation

- [x] **LAYO-01**: Side-by-side layout: chat panel + manuscript reader
- [x] **LAYO-02**: Sidebar persists for book/chapter navigation
- [x] **LAYO-03**: Switching chapters updates reader and optionally informs chat context

### Cleanup

- [ ] **CLEN-01**: Remove old SuggestionPanel, RewritePanel, and request/response JSON system
- [ ] **CLEN-02**: Keep old panels accessible as fallback mode

## v2 Requirements

### Session Management

- **SESS-01**: Session resume after browser refresh (reconnect to existing backend session)
- **SESS-02**: Conversation history export (save chat as markdown)
- **SESS-03**: Multiple concurrent sessions (different books in different tabs)

### Advanced Features

- **ADVN-01**: Chat context automatically updates when switching chapters
- **ADVN-02**: Pinned system prompts per book (custom instructions per project)
- **ADVN-03**: Markdown rendering in chat messages (formatted AI responses)

## Out of Scope

| Feature | Reason |
|---------|--------|
| Multi-user / authentication | Single user (Felipe), local only |
| Cloud deployment | Runs on localhost |
| Custom model selection in UI | Uses Claude Code defaults |
| Mobile responsive | Desktop manuscript editing |
| Git integration in UI | Git handled externally |
| Voice input | Text-based workflow |

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| CHAT-01 | Phase 2 | Complete |
| CHAT-02 | Phase 1 | Complete |
| CHAT-03 | Phase 2 | Complete |
| CHAT-04 | Phase 1 | Complete |
| AGNT-01 | Phase 3 | Complete |
| AGNT-02 | Phase 2 | Complete |
| AGNT-03 | Phase 3 | Complete |
| FILE-01 | Phase 2 | Complete |
| FILE-02 | Phase 2 | Complete |
| FILE-03 | Phase 4 | Pending |
| FILE-04 | Phase 4 | Pending |
| LAYO-01 | Phase 3 | Complete |
| LAYO-02 | Phase 3 | Complete |
| LAYO-03 | Phase 3 | Complete |
| CLEN-01 | Phase 4 | Pending |
| CLEN-02 | Phase 4 | Pending |

**Coverage:**
- v1 requirements: 16 total
- Mapped to phases: 16
- Unmapped: 0

---
*Requirements defined: 2026-03-27*
*Last updated: 2026-03-27 — traceability filled after roadmap creation*
