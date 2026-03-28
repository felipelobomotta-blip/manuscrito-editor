import { NextRequest } from "next/server";
import { heartbeat } from "@/lib/session-store";

// POST /api/heartbeat — update lastSeen for the session associated with tabId.
// heartbeat() is a no-op if the session does not exist — silent, no 404.
// This prevents race conditions where a heartbeat fires before the session is created.
export async function POST(request: NextRequest) {
  const body = await request.json();
  const { tabId } = body as { tabId?: string };
  if (!tabId) {
    return Response.json({ error: "tabId required" }, { status: 400 });
  }
  heartbeat(tabId);
  return Response.json({ ok: true });
}
