"use client";

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  useCallback,
} from "react";
import type {
  SSEEvent,
  ChatMessage,
  AssistantMessage,
  ToolCall,
} from "@/lib/chat-types";
import { detectSkill } from "@/lib/chat-types";
import { useEditor } from "@/components/EditorProvider";

// ─── Context shape ───────────────────────────────────────────────────────────

interface SessionContextType {
  tabId: string;
  sessionId: string | null;       // null until init event received
  cwd: string | null;             // null until startSession() called
  messages: ChatMessage[];
  streamingText: string;          // current in-progress assistant response
  isLoading: boolean;             // true from sendMessage() call until done/error
  isColdStart: boolean;           // true from sendMessage() call until first token OR done
  startSession: (cwd: string) => Promise<void>;
  sendMessage: (text: string) => Promise<void>;
  abort: () => void;
}

const SessionContext = createContext<SessionContextType | null>(null);

// ─── SSE stream consumer ─────────────────────────────────────────────────────
// Copy this exactly — do not simplify. Handles chunk boundaries correctly.

async function consumeStream(
  response: Response,
  onEvent: (e: SSEEvent) => void
) {
  if (!response.body) return;
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split("\n\n");
    buffer = parts.pop() ?? "";
    for (const part of parts) {
      const line = part.trim();
      if (!line.startsWith("data:")) continue;
      const json = line.slice("data:".length).trim();
      try {
        const event = JSON.parse(json) as SSEEvent;
        onEvent(event);
      } catch { /* malformed chunk — skip */ }
    }
  }
}

// ─── SessionProvider ─────────────────────────────────────────────────────────

export function SessionProvider({ children }: { children: React.ReactNode }) {
  // tabId is stable across re-renders — useRef, NOT useState
  const tabIdRef = useRef<string>(crypto.randomUUID());

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [cwd, setCwd] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [streamingText, setStreamingText] = useState<string>("");
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isColdStart, setIsColdStart] = useState<boolean>(false);

  // Abort controller for current fetch — client-side only
  const abortControllerRef = useRef<AbortController | null>(null);

  // Pending tool calls per turn
  const pendingToolCallsRef = useRef<ToolCall[]>([]);
  const pendingSkillsRef = useRef<Set<string>>(new Set());

  const { triggerRefresh } = useEditor();

  // ─── Heartbeat + file-change EventSource ──────────────────────────────────

  useEffect(() => {
    const tabId = tabIdRef.current;

    // Start heartbeat immediately — session creation deferred to startSession()
    const heartbeat = setInterval(() => {
      fetch("/api/heartbeat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tabId }),
      }).catch(() => { /* heartbeat fire-and-forget */ });
    }, 30_000);

    // File-change event subscription — GET /api/events (EventSource = correct for GET)
    const es = new EventSource("/api/events");

    es.onmessage = (e) => {
      try {
        const event = JSON.parse(e.data as string);
        if (event.type === "file-change") {
          triggerRefresh();
        }
        // "ping" type: silently ignore
      } catch { /* malformed ping — skip */ }
    };

    es.onerror = () => {
      // EventSource auto-reconnects — no manual handling needed
    };

    return () => {
      clearInterval(heartbeat);
      es.close();

      // Delete session on unmount (fire-and-forget)
      fetch("/api/session", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tabId }),
      }).catch(() => { /* cleanup fire-and-forget */ });
    };
  }, [triggerRefresh]);

  // ─── startSession ─────────────────────────────────────────────────────────
  // Called when user selects a book. Creates the server-side session with cwd.

  const startSession = useCallback(async (bookCwd: string) => {
    const tabId = tabIdRef.current;
    try {
      const res = await fetch("/api/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tabId, cwd: bookCwd }),
      });
      if (!res.ok) {
        const err = await res.json() as { error?: string };
        console.error("startSession failed:", err.error);
        return;
      }
      setCwd(bookCwd);
      // Reset session state when switching books
      setSessionId(null);
      setMessages([]);
      setStreamingText("");
    } catch (err) {
      console.error("startSession error:", err);
    }
  }, []);

  // ─── sendMessage ──────────────────────────────────────────────────────────

  const sendMessage = useCallback(async (text: string) => {
    // Guard: if already loading or no session (cwd) yet, return early
    if (isLoading || !cwd) return;

    const tabId = tabIdRef.current;

    // Fresh AbortController for this turn only
    const abortController = new AbortController();
    abortControllerRef.current = abortController;

    // Reset per-turn accumulators
    pendingToolCallsRef.current = [];
    pendingSkillsRef.current = new Set();

    // Add user message immediately
    const userMsg: ChatMessage = {
      role: "user",
      id: crypto.randomUUID(),
      text,
    };
    setMessages((prev) => [...prev, userMsg]);

    // Set loading state
    setIsLoading(true);
    setIsColdStart(true);
    setStreamingText("");

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tabId, message: text }),
        signal: abortController.signal,
      });

      if (!response.ok) {
        const errMsg = `Chat request failed: ${response.status}`;
        setMessages((prev) => [
          ...prev,
          { role: "system", id: crypto.randomUUID(), subtype: "error", text: errMsg },
        ]);
        return;
      }

      await consumeStream(response, (event: SSEEvent) => {
        switch (event.type) {
          case "init":
            // Store sessionId for future turns (resume)
            setSessionId(event.sessionId);
            // Still in cold start — first token ends it
            break;

          case "token":
            // First token ends cold start
            setIsColdStart(false);
            setStreamingText((prev) => prev + event.text);
            break;

          case "tool_call":
            // Accumulate tool calls for this turn
            pendingToolCallsRef.current = [
              ...pendingToolCallsRef.current,
              ...event.tools,
            ];
            // Detect book-genesis skills
            for (const tool of event.tools) {
              const skill = detectSkill([tool]);
              if (skill) pendingSkillsRef.current.add(skill);
            }
            break;

          case "done": {
            // Commit the completed assistant message to messages[]
            const finalText = streamingTextRef.current;
            const assistantMsg: AssistantMessage = {
              role: "assistant",
              id: crypto.randomUUID(),
              text: finalText,
              toolCalls: pendingToolCallsRef.current,
              skills: Array.from(pendingSkillsRef.current),
            };
            setMessages((prev) => [...prev, assistantMsg]);
            setStreamingText("");
            setIsLoading(false);
            setIsColdStart(false);

            // Update sessionId from done event if provided
            if (event.sessionId) {
              setSessionId(event.sessionId);
            }
            break;
          }

          case "error": {
            // Push system error message
            const errText =
              event.message === "rate_limit" && event.retryAfter
                ? `Rate limited — retrying in ${Math.ceil(event.retryAfter / 1000)}s...`
                : `Error: ${event.message}`;
            setMessages((prev) => [
              ...prev,
              { role: "system", id: crypto.randomUUID(), subtype: "error", text: errText },
            ]);
            setStreamingText("");
            setIsLoading(false);
            setIsColdStart(false);
            break;
          }
        }
      });
    } catch (err: unknown) {
      // AbortError is normal (user called abort()) — don't show error message
      if (err instanceof Error && err.name === "AbortError") {
        // Aborted — commit whatever was streamed so far (if any)
        const finalText = streamingTextRef.current;
        if (finalText.trim()) {
          const assistantMsg: AssistantMessage = {
            role: "assistant",
            id: crypto.randomUUID(),
            text: finalText + " [aborted]",
            toolCalls: pendingToolCallsRef.current,
            skills: Array.from(pendingSkillsRef.current),
          };
          setMessages((prev) => [...prev, assistantMsg]);
        }
        setStreamingText("");
      } else {
        const errMsg = err instanceof Error ? err.message : String(err);
        setMessages((prev) => [
          ...prev,
          { role: "system", id: crypto.randomUUID(), subtype: "error", text: `Error: ${errMsg}` },
        ]);
      }
    } finally {
      setIsLoading(false);
      setIsColdStart(false);
    }
  }, [isLoading, cwd]);

  // ─── Streaming text ref for "done" handler ────────────────────────────────
  // useState updates are async — the "done" event handler reads stale state.
  // Keep a ref in sync so "done" can read the final accumulated text.
  const streamingTextRef = useRef<string>("");

  useEffect(() => {
    streamingTextRef.current = streamingText;
  }, [streamingText]);

  // ─── abort ────────────────────────────────────────────────────────────────

  const abort = useCallback(() => {
    abortControllerRef.current?.abort();
  }, []);

  // ─── Context value ────────────────────────────────────────────────────────

  const value: SessionContextType = {
    tabId: tabIdRef.current,
    sessionId,
    cwd,
    messages,
    streamingText,
    isLoading,
    isColdStart,
    startSession,
    sendMessage,
    abort,
  };

  return (
    <SessionContext.Provider value={value}>
      {children}
    </SessionContext.Provider>
  );
}

// ─── useSession hook ──────────────────────────────────────────────────────────

export function useSession(): SessionContextType {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession must be used within SessionProvider");
  return ctx;
}
