// app/api/events/route.ts
// Persistent SSE endpoint — subscribes to EventBus and pushes file-change events to browser.
// Source: PLAN.md 02-03 Task 1 + RESEARCH.md Pattern 2 + CONTEXT.md D-09

import { NextRequest } from "next/server";
import { eventBus, type FileChangeEvent } from "@/lib/event-bus";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const encoder = new TextEncoder();

function sseEvent(data: object): Uint8Array {
  return encoder.encode(`data: ${JSON.stringify(data)}\n\n`);
}

export async function GET(request: NextRequest) {
  let pingInterval: ReturnType<typeof setInterval> | null = null;

  const stream = new ReadableStream({
    start(controller) {
      // File change handler — forward to SSE stream
      const onFileChange = (event: FileChangeEvent) => {
        try {
          controller.enqueue(
            sseEvent({
              type: "file-change",
              path: event.path,
              fileChangeType: event.type, // "change" | "add" | "unlink"
            })
          );
        } catch {
          // Stream already closed — abort handler will clean up the listener
        }
      };

      eventBus.on("file-change", onFileChange);

      // Keep-alive ping every 30s — prevents proxy/LB from closing idle connection
      pingInterval = setInterval(() => {
        try {
          controller.enqueue(sseEvent({ type: "ping" }));
        } catch {
          if (pingInterval) clearInterval(pingInterval);
        }
      }, 30_000);

      // Client disconnect cleanup — CRITICAL: must remove listener to prevent leak
      request.signal.addEventListener("abort", () => {
        eventBus.off("file-change", onFileChange);
        if (pingInterval) clearInterval(pingInterval);
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      });
    },
    // NOTE: do NOT close controller here — stream stays open indefinitely
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      "Connection": "keep-alive",
    },
  });
}
