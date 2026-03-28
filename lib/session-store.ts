// lib/session-store.ts
// In-process session registry. Module-level singleton — import-cached by Node.js.
// Stores session metadata only. The Agent SDK manages the actual Claude subprocess.
// Source: RESEARCH.md "Session Store — Full Module" + CONTEXT.md D-01, D-02, D-03

export interface SessionEntry {
  sessionId: string;        // populated via setSessionId() after Agent SDK init message
  cwd: string;              // absolute path to the book directory (set at creation, per D-04/D-05)
  abortController: AbortController;
  lastSeen: number;         // ms timestamp — updated by heartbeat()
}

const sessions = new Map<string, SessionEntry>();

/** Create a new session for a browser tab. Aborts any prior session for that tabId (handles HMR respawn, per D-03). */
export function createSession(tabId: string, cwd: string): SessionEntry {
  deleteSession(tabId); // abort + remove any existing session for this tab
  const entry: SessionEntry = {
    sessionId: "",            // filled by setSessionId() once Agent SDK emits its init message
    cwd,
    abortController: new AbortController(),
    lastSeen: Date.now(),
  };
  sessions.set(tabId, entry);
  return entry;
}

/** Retrieve an existing session by tabId. Returns undefined if not found. */
export function getSession(tabId: string): SessionEntry | undefined {
  return sessions.get(tabId);
}

/** Update the sessionId after the Agent SDK emits its init message. Required for resume: in subsequent turns. */
export function setSessionId(tabId: string, sessionId: string): void {
  const entry = sessions.get(tabId);
  if (entry) entry.sessionId = sessionId;
}

/** Update lastSeen timestamp — call from a client heartbeat endpoint every ~30s to prevent stale GC. */
export function heartbeat(tabId: string): void {
  const entry = sessions.get(tabId);
  if (entry) entry.lastSeen = Date.now();
}

/** Abort the in-flight query (if any) and remove the session from the store. */
export function deleteSession(tabId: string): void {
  const entry = sessions.get(tabId);
  if (entry) {
    entry.abortController.abort();
    sessions.delete(tabId);
  }
}

/** Read-only access to the full sessions map — for diagnostics only. Do not mutate. */
export function getAllSessions(): Map<string, SessionEntry> {
  return sessions;
}

// Stale session GC — fires every 15s, removes sessions idle for >45s (no heartbeat received).
// unref() prevents this interval from keeping the process alive on clean shutdown.
const gcInterval = setInterval(() => {
  const cutoff = Date.now() - 45_000;
  for (const [tabId, entry] of sessions) {
    if (entry.lastSeen < cutoff) {
      deleteSession(tabId);
    }
  }
}, 15_000);
gcInterval.unref();

// Process-level cleanup — runs on all shutdown paths to abort in-flight Claude queries.
// Prevents zombie Claude child processes after Next.js HMR restart or server shutdown.
// Registered at module scope: runs exactly once per Node.js process start (not per HMR cycle).
function cleanupAll(): void {
  clearInterval(gcInterval);
  for (const [tabId] of sessions) {
    deleteSession(tabId);
  }
}

process.on("SIGTERM", cleanupAll);
process.on("SIGINT",  cleanupAll);
process.on("exit",    cleanupAll);
