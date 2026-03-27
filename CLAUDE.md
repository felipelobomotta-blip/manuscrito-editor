@AGENTS.md

<!-- GSD:project-start source:PROJECT.md -->
## Project

**Manuscrito Editor**

A web-based manuscript editor that serves as a frontend for Claude Code CLI with the book-genesis skill pipeline. Users open the app, choose a book/folder to work on, and interact through a chat interface that spawns a persistent Claude Code CLI session behind the scenes. Claude has full access to book-genesis skills (narrative-foundation, prose-craft, ruthless-editor, beta-reader, editorial-package, manuscript-manager, etc.) and decides autonomously which to use. A side-by-side layout shows the chat on one side and the manuscript reader on the other, with the reader auto-refreshing when Claude edits files.

**Core Value:** The chat interface must feel like talking to Claude Code directly — with full book-genesis pipeline access — but in a browser with the manuscript visible beside it.

### Constraints

- **Tech stack**: Next.js 16 + React 19 + Tailwind 4 (existing, keep it)
- **Runtime**: Claude Code CLI must run server-side (Node.js child process or SDK)
- **Single user**: No auth needed, simplifies architecture
- **Local only**: Runs on localhost, no deployment concerns
- **Streaming**: Chat must stream tokens in real-time (not wait for full response)
<!-- GSD:project-end -->

<!-- GSD:stack-start source:research/STACK.md -->
## Technology Stack

## Existing Stack (Keep As-Is)
| Technology | Version | Role |
|------------|---------|------|
| Next.js | 16.2.1 | Framework (App Router) |
| React | 19 | UI runtime |
| Tailwind | 4 | Styling |
| @anthropic-ai/sdk | 0.80.0 | Already installed (keep for non-agent API calls if any) |
| Node.js | 24.13.0 | Runtime |
## New Dependencies
### Core: Claude Agent SDK
| Technology | Version | Purpose | Why |
|------------|---------|---------|-----|
| `@anthropic-ai/claude-agent-sdk` | `^0.2.86` | Programmatic Claude Code sessions | Official SDK from Anthropic — not a wrapper, IS Claude Code |
- `claude --output-format stream-json` stdout must be manually parsed — the SDK already does this.
- Session resume requires passing `--resume <session-id>` as a CLI flag — the SDK exposes this as a typed option.
- No `AbortController` — you'd have to `kill()` the process and lose the session cleanly.
- IPC is fragile. The SDK communicates over an internal control socket, not stdout.
### Streaming Transport: Server-Sent Events
# No new package needed — native browser EventSource + Next.js ReadableStream
| Technology | Version | Purpose | Why |
|------------|---------|---------|-----|
| Web `EventSource` (browser) | Native | Client subscribes to chat stream | Zero-dependency, auto-reconnects |
| `ReadableStream` (Next.js Route Handler) | Native | Server pushes SSE events | Supported natively in Next.js 16 Route Handlers |
- A separate Node.js server (Next.js App Router Route Handlers do not support WebSocket upgrades natively)
- Connection state management across tab reloads
- No benefit for token streaming (tokens only flow server → client)
### File Watching: chokidar
| Technology | Version | Purpose | Why |
|------------|---------|---------|-----|
| `chokidar` | `^5.0.0` | Watch manuscript directory for file changes | Industry standard, used in ~30M repos, 1 dependency in v5 |
- `fs.watch` is unreliable on Windows (misses events, fires duplicates). Felipe runs on Windows 11.
- `fs.watchFile` uses polling — 100ms default is noticeable for a manuscript refresh.
- chokidar 5 uses `fs.watch` where reliable and falls back to stat polling only when needed. One dependency (`readdirp`) as of v5.
- chokidar 5 is ESM-only, requires Node.js >= 20. Current runtime is Node.js 24 — compatible.
### Session Store: In-Process Map
# No new package needed
| Technology | Version | Purpose | Why |
|------------|---------|---------|-----|
| `Map<tabId, { sessionId, cwd, abortController }>` | N/A | Track active sessions per browser tab | Project is single-user, local-only — no persistence layer needed |
## Full Options Call for a Chat Turn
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
## Installation
# Add to the project
## Sources
- [Claude Agent SDK — Overview](https://platform.claude.com/docs/en/agent-sdk/overview) — official Anthropic docs (verified 2026-03-27)
- [Claude Agent SDK — TypeScript reference](https://platform.claude.com/docs/en/agent-sdk/typescript) — full Options interface, Query object methods (verified 2026-03-27)
- [Claude Agent SDK — Sessions guide](https://platform.claude.com/docs/en/agent-sdk/sessions) — resume, continue, fork patterns (verified 2026-03-27)
- [npm: @anthropic-ai/claude-agent-sdk](https://www.npmjs.com/package/@anthropic-ai/claude-agent-sdk) — v0.2.86 confirmed
- [npm: chokidar](https://www.npmjs.com/package/chokidar) — v5.0.0 confirmed
- [Next.js 16 route.md](node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/route.md) — ReadableStream streaming pattern in Route Handlers
- [Hackernoon: Streaming in Next.js 15 — WebSockets vs SSE](https://hackernoon.com/streaming-in-nextjs-15-websockets-vs-server-sent-events) — SSE pattern recommendation
- [Upstash: SSE + LLM streaming in Next.js](https://upstash.com/blog/sse-streaming-llm-responses) — production SSE pattern for LLM responses
<!-- GSD:stack-end -->

<!-- GSD:conventions-start source:CONVENTIONS.md -->
## Conventions

Conventions not yet established. Will populate as patterns emerge during development.
<!-- GSD:conventions-end -->

<!-- GSD:architecture-start source:ARCHITECTURE.md -->
## Architecture

Architecture not yet mapped. Follow existing patterns found in the codebase.
<!-- GSD:architecture-end -->

<!-- GSD:workflow-start source:GSD defaults -->
## GSD Workflow Enforcement

Before using Edit, Write, or other file-changing tools, start work through a GSD command so planning artifacts and execution context stay in sync.

Use these entry points:
- `/gsd:quick` for small fixes, doc updates, and ad-hoc tasks
- `/gsd:debug` for investigation and bug fixing
- `/gsd:execute-phase` for planned phase work

Do not make direct repo edits outside a GSD workflow unless the user explicitly asks to bypass it.
<!-- GSD:workflow-end -->

<!-- GSD:profile-start -->
## Developer Profile

> Profile not yet configured. Run `/gsd:profile-user` to generate your developer profile.
> This section is managed by `generate-claude-profile` -- do not edit manually.
<!-- GSD:profile-end -->
