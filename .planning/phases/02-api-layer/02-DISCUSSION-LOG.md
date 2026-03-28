# Phase 2: API Layer - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-03-28
**Phase:** 02-api-layer
**Areas discussed:** Chat streaming, Session endpoints, SDK integration, Abort behavior

---

## Chat Streaming

### Q1: SSE event format?

| Option | Description | Selected |
|--------|-------------|----------|
| JSON structured | {type: 'token'|'tool_call'|'error'|'done', data: ...} | |
| Text + markers | Tokens as plain text, special blocks for tools | |
| You decide | Claude chooses | ✓ |

**User's choice:** You decide

### Q2: Event types?

| Option | Description | Selected |
|--------|-------------|----------|
| Tokens (text) | Token-by-token text | ✓ |
| Tool calls | When Claude executes tools | ✓ |
| Errors | SDK/process errors | ✓ |
| Done signal | End of response | ✓ |

**User's choice:** All four selected

---

## Session Endpoints

### Q1: Which endpoints?

| Option | Description | Selected |
|--------|-------------|----------|
| POST /api/session | Create session | ✓ |
| DELETE /api/session | End session | ✓ |
| POST /api/heartbeat | GC keepalive | ✓ |

**User's choice:** All three

### Q2: File events route?

| Option | Description | Selected |
|--------|-------------|----------|
| SSE dedicado | Separate SSE route for file changes | ✓ |
| Dentro do chat | File changes in same chat stream | |
| You decide | Claude chooses | |

**User's choice:** SSE dedicado

---

## SDK Integration

### Q1: System prompt?

| Option | Description | Selected |
|--------|-------------|----------|
| Sim, custom | Custom prompt mentioning book-genesis | |
| Nao, default | Trust Claude Code + loaded skills | |
| You decide | Claude chooses | ✓ |

**User's choice:** You decide

### Q2: Skills loading?

| Option | Description | Selected |
|--------|-------------|----------|
| settingSources: ['user'] | Load from ~/.claude/ | |
| user + project | Both user and project skills | |
| You decide | Claude chooses | ✓ |

**User's choice:** You decide

---

## Abort Behavior

### Q1: Stream behavior on cancel?

| Option | Description | Selected |
|--------|-------------|----------|
| Silent close | Stream closes, frontend shows [Cancelled] | |
| Event + close | Sends {type:'aborted'} before closing | |
| You decide | Claude chooses | ✓ |

**User's choice:** You decide

---

## Claude's Discretion

- SSE event JSON schema
- System prompt content
- settingSources composition
- Abort stream close pattern
- Next.js route handler SSE patterns

## Deferred Ideas

None
