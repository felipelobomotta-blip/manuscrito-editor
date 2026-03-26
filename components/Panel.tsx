"use client";

import { useEditor } from "./EditorProvider";
import { RewritePanel } from "./RewritePanel";
import { SuggestionPanel } from "./SuggestionPanel";

export function Panel() {
  const { panel, closePanel } = useEditor();

  if (panel.type === "closed") return null;

  return (
    <div className="w-[400px] min-h-screen bg-zinc-900 border-l border-zinc-800 flex flex-col animate-slide-in">
      <div className="flex items-center justify-between p-4 border-b border-zinc-800">
        <h2 className="text-sm font-semibold text-zinc-400 uppercase tracking-wider">
          {panel.type === "rewrite" ? "Reescrita" : "Sugest&#227;o"}
        </h2>
        <button
          onClick={closePanel}
          className="text-zinc-500 hover:text-zinc-300 text-lg leading-none"
        >
          &#215;
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-4">
        {panel.type === "rewrite" && <RewritePanel />}
        {panel.type === "suggestion" && <SuggestionPanel />}
      </div>
    </div>
  );
}
