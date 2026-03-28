import { NextRequest } from "next/server";
import { createSession, getSession, deleteSession } from "@/lib/session-store";
import { watchBook, unwatchBook } from "@/lib/file-watcher";

// POST /api/session — create session + start file watching
export async function POST(request: NextRequest) {
  const body = await request.json();
  const { tabId, cwd } = body as { tabId?: string; cwd?: string };
  if (!tabId || !cwd) {
    return Response.json({ error: "tabId and cwd required" }, { status: 400 });
  }
  createSession(tabId, cwd);
  watchBook(cwd);
  return Response.json({ tabId });
}

// DELETE /api/session — abort session + stop file watching
// IMPORTANT: read cwd from session BEFORE deleteSession removes the entry.
export async function DELETE(request: NextRequest) {
  const body = await request.json();
  const { tabId } = body as { tabId?: string };
  if (!tabId) {
    return Response.json({ error: "tabId required" }, { status: 400 });
  }
  const entry = getSession(tabId); // capture cwd BEFORE deleteSession removes it
  deleteSession(tabId);
  if (entry) unwatchBook(entry.cwd);
  return Response.json({ ok: true });
}
