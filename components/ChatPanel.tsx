"use client";

import { useRef, useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { useSession } from "@/components/SessionContext";
import { BookPicker } from "@/components/BookPicker";
import { ToolCallCard } from "@/components/ToolCallCard";
import { SkillBadge } from "@/components/SkillBadge";
import type { ChatMessage, AssistantMessage, UserMessage, SystemMessage } from "@/lib/chat-types";

// ─── Message renderers ────────────────────────────────────────────────────────

function UserMessageRow({ msg }: { msg: UserMessage }) {
  return (
    <div className="px-4 py-3">
      <p className="text-xs text-zinc-500 mb-1">You</p>
      <div className="bg-zinc-900/50 rounded-lg px-4 py-3 text-zinc-200 text-sm whitespace-pre-wrap">
        {msg.text}
      </div>
    </div>
  );
}

function AssistantMessageRow({ msg }: { msg: AssistantMessage }) {
  return (
    <div className="px-4 py-3">
      {/* Header: label + skill badges */}
      <div className="flex items-center flex-wrap gap-2 mb-2">
        <span className="text-violet-400 text-sm font-medium">Claude</span>
        {msg.skills.map((skill) => (
          <SkillBadge key={skill} skill={skill} />
        ))}
      </div>

      {/* Tool calls — above the text content */}
      {msg.toolCalls.length > 0 && (
        <div className="space-y-1 mb-2">
          {msg.toolCalls.map((tc, i) => (
            <ToolCallCard key={`${tc.name}-${i}`} tool={tc} />
          ))}
        </div>
      )}

      {/* Message text — markdown */}
      {msg.text && (
        <div className="text-zinc-200 text-sm prose prose-invert prose-sm max-w-none">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.text}</ReactMarkdown>
        </div>
      )}
    </div>
  );
}

function SystemMessageRow({ msg }: { msg: SystemMessage }) {
  // Omit "init" subtype — not useful to show
  if (msg.subtype === "init") return null;

  if (msg.subtype === "error") {
    return (
      <div className="px-4 py-2">
        <div className="bg-amber-900/20 border border-amber-800/50 text-amber-400 rounded px-3 py-2 text-sm">
          {msg.text}
        </div>
      </div>
    );
  }

  // "cold-start" subtype — shouldn't normally appear here (it's a state flag),
  // but render gracefully if it does
  return (
    <div className="px-4 py-2">
      <p className="text-zinc-500 text-xs text-center">{msg.text}</p>
    </div>
  );
}

function MessageRow({ msg }: { msg: ChatMessage }) {
  if (msg.role === "user") return <UserMessageRow msg={msg} />;
  if (msg.role === "assistant") return <AssistantMessageRow msg={msg} />;
  return <SystemMessageRow msg={msg as SystemMessage} />;
}

// ─── ChatPanel ────────────────────────────────────────────────────────────────

export function ChatPanel() {
  const {
    cwd,
    messages,
    streamingText,
    isLoading,
    isColdStart,
    sendMessage,
    abort,
  } = useSession();

  const [inputText, setInputText] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom on new messages or streaming updates
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streamingText]);

  // Auto-grow textarea
  const handleInput = (e: React.FormEvent<HTMLTextAreaElement>) => {
    const ta = e.currentTarget;
    ta.style.height = "auto";
    ta.style.height = Math.min(ta.scrollHeight, 200) + "px";
  };

  const handleSend = () => {
    const text = inputText.trim();
    if (!text || isLoading) return;
    setInputText("");
    // Reset textarea height
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
    sendMessage(text);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="flex flex-col h-full bg-zinc-950">
      {/* Book picker — top bar */}
      <BookPicker />

      {/* Message list — scrollable */}
      <div className="flex-1 overflow-y-auto">
        {/* Empty state — no book selected */}
        {cwd === null && (
          <div className="flex items-center justify-center h-full">
            <p className="text-zinc-500 text-sm">
              Select a book above to start a session with Claude.
            </p>
          </div>
        )}

        {/* Committed messages */}
        {messages.map((msg) => (
          <MessageRow key={msg.id} msg={msg} />
        ))}

        {/* Cold start indicator — before first token */}
        {isColdStart && isLoading && (
          <div className="px-4 py-3 flex items-center gap-3">
            <div className="animate-spin w-4 h-4 rounded-full border-2 border-violet-500 border-t-transparent" />
            <span className="text-zinc-500 text-sm">Starting Claude...</span>
          </div>
        )}

        {/* Streaming message — token by token */}
        {isLoading && streamingText !== "" && (
          <div className="px-4 py-3">
            <div className="flex items-center gap-2 mb-2">
              <span className="text-violet-400 text-sm font-medium">Claude</span>
            </div>
            <div className="text-zinc-200 text-sm prose prose-invert prose-sm max-w-none">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{streamingText}</ReactMarkdown>
              <span
                className="inline-block w-0.5 h-4 bg-violet-400 animate-pulse align-middle ml-0.5"
                aria-hidden="true"
              />
            </div>
          </div>
        )}

        {/* Scroll anchor */}
        <div ref={messagesEndRef} />
      </div>

      {/* Input area */}
      <div className="border-t border-zinc-800 p-4 space-y-2">
        <textarea
          ref={textareaRef}
          className="bg-zinc-800 border border-zinc-700 text-zinc-100 rounded-lg px-3 py-2 w-full resize-none focus:outline-none focus:ring-1 focus:ring-violet-500 text-sm overflow-y-auto"
          style={{ minHeight: "2.5rem", maxHeight: "200px" }}
          placeholder={cwd ? "Message Claude..." : "Select a book first..."}
          value={inputText}
          disabled={isLoading}
          onInput={handleInput}
          onChange={(e) => setInputText(e.target.value)}
          onKeyDown={handleKeyDown}
          rows={1}
        />
        <div className="flex gap-2 justify-end">
          {/* Abort button — only when loading */}
          {isLoading && (
            <button
              type="button"
              onClick={abort}
              className="px-3 py-1.5 text-sm rounded-md bg-zinc-700 hover:bg-zinc-600 text-zinc-200 transition-colors"
            >
              Stop
            </button>
          )}
          {/* Send button */}
          <button
            type="button"
            onClick={handleSend}
            disabled={isLoading || !inputText.trim()}
            className="px-4 py-1.5 text-sm rounded-md bg-violet-600 hover:bg-violet-500 text-white font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Send
          </button>
        </div>
      </div>
    </div>
  );
}
