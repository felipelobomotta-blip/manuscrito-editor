"use client";

import { useState } from "react";
import { ToolCall, getToolIcon } from "@/lib/chat-types";

interface ToolCallCardProps {
  tool: ToolCall;
}

function truncateValue(value: unknown, key: string): string {
  if (typeof value !== "string") {
    return JSON.stringify(value) ?? "";
  }
  // For file content keys, limit to first 3 lines
  if (key === "content" || key === "new_string") {
    const lines = value.split("\n");
    if (lines.length > 3) {
      return lines.slice(0, 3).join("\n") + "\n...";
    }
    return value;
  }
  // For long strings, truncate at 100 chars
  if (value.length > 100) {
    return value.slice(0, 100) + "...";
  }
  return value;
}

export function ToolCallCard({ tool }: ToolCallCardProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const icon = getToolIcon(tool.name);

  return (
    <div className="rounded border border-zinc-700/50 text-sm">
      {/* Header row — always visible */}
      <div
        className="flex items-center gap-2 px-3 py-1.5 cursor-pointer bg-zinc-800/50 hover:bg-zinc-800 select-none rounded"
        onClick={() => setIsExpanded((prev) => !prev)}
      >
        <span>{icon}</span>
        <span className="text-zinc-300 flex-1">{tool.name}</span>
        <span className="text-zinc-500 text-xs">{isExpanded ? "\u25bc" : "\u25ba"}</span>
      </div>

      {/* Details panel — visible when expanded */}
      {isExpanded && (
        <div className="bg-zinc-900 rounded-b border-x border-b border-zinc-700/50 px-3 py-2 space-y-1">
          {Object.entries(tool.input).map(([key, value]) => {
            const display = truncateValue(value, key);
            const full = typeof value === "string" ? value : JSON.stringify(value);
            return (
              <div key={key} className="flex gap-2 text-xs">
                <span className="text-zinc-500 shrink-0">{key}:</span>
                <span
                  className="text-zinc-400 font-mono break-all whitespace-pre-wrap"
                  title={full.length > 100 ? full : undefined}
                >
                  {display}
                </span>
              </div>
            );
          })}
          {Object.keys(tool.input).length === 0 && (
            <span className="text-zinc-600 text-xs italic">no input</span>
          )}
        </div>
      )}
    </div>
  );
}
