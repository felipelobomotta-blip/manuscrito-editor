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

function translateToSSE(msg: SDKMessage): object | null {
  // Session ready signal — first message of every session
  if (msg.type === "system" && msg.subtype === "init") {
    return { type: "init", sessionId: msg.session_id };
  }

  // Text tokens and tool calls from assistant
  if (msg.type === "assistant") {
    const textBlocks = msg.message.content.filter((b) => b.type === "text");
    if (textBlocks.length > 0) {
      return {
        type: "token",
        text: textBlocks.map((b) => ("text" in b ? b.text : "")).join(""),
      };
    }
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

  // Query complete (success)
  if (msg.type === "result" && msg.subtype === "success") {
    return { type: "done", sessionId: msg.session_id };
  }

  // Query complete (error variant)
  if (
    msg.type === "result" &&
    (msg.subtype === "error_during_execution" ||
      msg.subtype === "error_max_turns" ||
      msg.subtype === "error_max_budget_usd" ||
      msg.subtype === "error_max_structured_output_retries")
  ) {
    return { type: "error", message: `SDK error: ${msg.subtype}` };
  }

  // Rate limit retry — surface as error event so UI can show "retrying..."
  if (msg.type === "system" && msg.subtype === "api_retry") {
    return { type: "error", message: "rate_limit", retryAfter: (msg as Record<string, unknown>).retry_delay_ms };
  }

  return null; // Silently ignore: status, hook_started, compact_boundary, mcp_message, etc.
}

export async function POST(request: NextRequest) {
  const { tabId, message } = await request.json() as { tabId: string; message: string };

  const entry = getSession(tabId);
  if (!entry) {
    return Response.json({ error: "Session not found. Call POST /api/session first." }, { status: 404 });
  }

  // Replace abortController with a fresh one for this turn.
  // The prior one may already be spent (aborted by a previous turn or disconnect).
  const abortController = new AbortController();
  entry.abortController = abortController;

  const stream = new ReadableStream({
    async start(controller) {
      // Wire HTTP disconnect → SDK abort
      request.signal.addEventListener("abort", () => {
        abortController.abort();
        try { controller.close(); } catch { /* already closed */ }
      });

      try {
        const q = query({
          prompt: message,
          options: {
            cwd: entry.cwd,
            resume: entry.sessionId || undefined,   // "" falsy → undefined (new session)
            settingSources: ["user"],
            permissionMode: "bypassPermissions",
            allowDangerouslySkipPermissions: true,
            abortController,
          },
        });

        for await (const msg of q) {
          // Store sessionId from init for subsequent resume:
          if (msg.type === "system" && msg.subtype === "init") {
            setSessionId(tabId, msg.session_id);
          }

          const event = translateToSSE(msg);
          if (event) {
            controller.enqueue(sseEvent(event));
          }
        }

        // Generator exhausted without explicit done event → send done now
        controller.enqueue(sseEvent({ type: "done" }));
      } catch (err: unknown) {
        if (!request.signal.aborted) {
          const errMessage = err instanceof Error ? err.message : String(err);
          controller.enqueue(sseEvent({ type: "error", message: errMessage }));
        }
      } finally {
        try { controller.close(); } catch { /* already closed by abort handler */ }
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
