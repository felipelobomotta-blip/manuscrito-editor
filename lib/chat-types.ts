// lib/chat-types.ts
// Shared types for the Phase 3 chat UI.
// All downstream components (SessionContext, ChatPanel, ToolCallCard, SkillBadge) import from here.

// ─── SSE event union — matches translateToSSE() in app/api/chat/route.ts ───
export type InitEvent      = { type: "init"; sessionId: string };
export type TokenEvent     = { type: "token"; text: string };
export type ToolCallEvent  = { type: "tool_call"; tools: ToolCall[] };
export type DoneEvent      = { type: "done"; sessionId?: string };
export type ErrorEvent     = { type: "error"; message: string; retryAfter?: number };

export type SSEEvent = InitEvent | TokenEvent | ToolCallEvent | DoneEvent | ErrorEvent;

// ─── File-change event from GET /api/events ───
export type FileChangeEvent = {
  type: "file-change";
  path: string;
  fileChangeType: "change" | "add" | "unlink";
};
export type PingEvent = { type: "ping" };
export type EventsSSEEvent = FileChangeEvent | PingEvent;

// ─── Tool call shape ───
export interface ToolCall {
  name: string;
  input: Record<string, unknown>;
}

// ─── Chat message union ───
export type UserMessage = {
  role: "user";
  id: string;
  text: string;
};

export type AssistantMessage = {
  role: "assistant";
  id: string;
  text: string;
  toolCalls: ToolCall[];
  skills: string[];          // detected book-genesis skill names
};

export type SystemMessage = {
  role: "system";
  id: string;
  subtype: "init" | "error" | "cold-start";
  text: string;
};

export type ChatMessage = UserMessage | AssistantMessage | SystemMessage;

// ─── Book-genesis skill names (from ~/.claude/skills/) ───
export const BOOK_GENESIS_SKILLS = new Set([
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

// ─── Skill detection utility ───
// Scans tool_call tools[] looking for known skill names in tool.name or tool.input.command.
// Returns the first match, or null if no skill detected.
export function detectSkill(tools: ToolCall[]): string | null {
  for (const tool of tools) {
    // Direct tool name match (future MCP-style skill calls)
    if (BOOK_GENESIS_SKILLS.has(tool.name)) return tool.name;
    // Substring match in input.command (Bash-executed slash commands)
    const cmd = typeof tool.input?.command === "string" ? tool.input.command : "";
    for (const skill of BOOK_GENESIS_SKILLS) {
      if (cmd.includes(skill)) return skill;
    }
  }
  return null;
}

// ─── Tool icon helper ───
export function getToolIcon(name: string): string {
  if (["Write", "Edit"].includes(name)) return "\u270f\ufe0f";
  if (name === "Read") return "\ud83d\udcc4";
  if (name === "Bash") return "\u26a1";
  if (["Glob", "Grep", "LS"].includes(name)) return "\ud83d\udd0d";
  return "\ud83d\udd27";
}
