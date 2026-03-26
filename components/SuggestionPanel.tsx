"use client";

import { useState } from "react";
import { useEditor } from "./EditorProvider";
import { DiffView } from "./DiffView";

export function SuggestionPanel() {
  const { panel, closePanel, openRewritePanel, triggerRefresh } = useEditor();
  const [loading, setLoading] = useState(false);
  const [showDiff, setShowDiff] = useState(false);
  const [done, setDone] = useState(false);

  if (panel.type !== "suggestion") return null;

  const { suggestion, bookSlug, chapterSlug, bookTitle, chapterContent } = panel;

  const handleAction = async (action: "accepted" | "rejected") => {
    setLoading(true);
    await fetch("/api/suggestions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        book: bookSlug,
        chapter: chapterSlug,
        suggestionId: suggestion.id,
        action,
      }),
    });
    setLoading(false);
    setDone(true);
    triggerRefresh();
    setTimeout(() => closePanel(), 1000);
  };

  const handleEditManually = () => {
    openRewritePanel({
      type: "rewrite",
      selectedText: suggestion.original,
      bookSlug,
      chapterSlug,
      bookTitle,
      chapterContent,
    });
  };

  const severityColor: Record<string, string> = {
    low: "text-blue-400 bg-blue-500/10",
    medium: "text-amber-400 bg-amber-500/10",
    high: "text-red-400 bg-red-500/10",
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 flex-wrap">
        <span
          className={`text-xs font-medium px-2 py-0.5 rounded-full ${severityColor[suggestion.severity] || ""}`}
        >
          {suggestion.severity}
        </span>
        <span className="text-xs font-medium text-zinc-500 bg-zinc-800 px-2 py-0.5 rounded-full">
          {suggestion.skill}
        </span>
      </div>

      <div>
        <label className="text-xs font-medium text-zinc-500 uppercase tracking-wider">
          Problema detectado
        </label>
        <p className="mt-1 text-sm text-zinc-300">{suggestion.issue}</p>
      </div>

      <div>
        <label className="text-xs font-medium text-zinc-500 uppercase tracking-wider">
          Trecho original
        </label>
        <p className="mt-1 text-sm text-zinc-400 font-serif italic border-l-2 border-zinc-700 pl-3">
          &ldquo;{suggestion.original}&rdquo;
        </p>
      </div>

      <div>
        <div className="flex items-center justify-between">
          <label className="text-xs font-medium text-zinc-500 uppercase tracking-wider">
            Sugest&#227;o de reescrita
          </label>
          <button
            onClick={() => setShowDiff(!showDiff)}
            className="text-xs text-zinc-500 hover:text-zinc-300"
          >
            {showDiff ? "Texto" : "Diff"}
          </button>
        </div>
        <div className="mt-1 bg-zinc-800/50 border border-zinc-700 rounded-lg p-3">
          {showDiff ? (
            <DiffView
              original={suggestion.original}
              modified={suggestion.suggestion}
            />
          ) : (
            <p className="text-sm text-zinc-300 font-serif leading-relaxed">
              {suggestion.suggestion}
            </p>
          )}
        </div>
      </div>

      {done ? (
        <div className="text-center text-emerald-400 text-sm font-medium py-2">
          Feito
        </div>
      ) : (
        <div className="flex gap-2">
          <button
            onClick={() => handleAction("accepted")}
            disabled={loading}
            className="flex-1 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:bg-zinc-700 text-white text-sm font-medium rounded-lg transition-colors"
          >
            Aceitar
          </button>
          <button
            onClick={() => handleAction("rejected")}
            disabled={loading}
            className="flex-1 py-2 bg-zinc-700 hover:bg-zinc-600 disabled:bg-zinc-800 text-zinc-300 text-sm font-medium rounded-lg transition-colors"
          >
            Rejeitar
          </button>
          <button
            onClick={handleEditManually}
            className="flex-1 py-2 border border-amber-500/30 hover:border-amber-500/50 text-amber-400 text-sm font-medium rounded-lg transition-colors"
          >
            Editar
          </button>
        </div>
      )}
    </div>
  );
}
