"use client";

import { useState } from "react";
import { useEditor } from "./EditorProvider";
import { DiffView } from "./DiffView";
import type { RewriteOption, RewriteResponse } from "@/lib/types";

export function RewritePanel() {
  const { panel, closePanel, triggerRefresh } = useEditor();
  const [comment, setComment] = useState("");
  const [options, setOptions] = useState<RewriteOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [showDiff, setShowDiff] = useState<Record<string, boolean>>({});
  const [saved, setSaved] = useState(false);

  if (panel.type !== "rewrite") return null;

  const handleGenerate = async () => {
    if (!comment.trim()) return;
    setLoading(true);
    setOptions([]);
    setSaved(false);

    const context = panel.chapterContent.slice(0, 4000);

    const res = await fetch("/api/rewrite", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        selectedText: panel.selectedText,
        comment,
        chapterContext: context,
        bookTitle: panel.bookTitle,
      }),
    });

    const data: RewriteResponse = await res.json();
    setOptions(data.options);
    setLoading(false);
  };

  const handleUse = async (option: RewriteOption) => {
    const res = await fetch("/api/save", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        bookSlug: panel.bookSlug,
        chapterSlug: panel.chapterSlug,
        originalText: panel.selectedText,
        newText: option.text,
      }),
    });

    if (res.ok) {
      setSaved(true);
      triggerRefresh();
      setTimeout(() => closePanel(), 1500);
    }
  };

  const toggleDiff = (id: string) => {
    setShowDiff((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="space-y-4">
      <div>
        <label className="text-xs font-medium text-zinc-500 uppercase tracking-wider">
          Trecho selecionado
        </label>
        <p className="mt-1 text-sm text-zinc-400 font-serif italic border-l-2 border-zinc-700 pl-3">
          &ldquo;{panel.selectedText.length > 200
            ? panel.selectedText.slice(0, 200) + "..."
            : panel.selectedText}&rdquo;
        </p>
      </div>

      <div>
        <label className="text-xs font-medium text-zinc-500 uppercase tracking-wider">
          O que quer mudar?
        </label>
        <textarea
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Ex: mais tens&#227;o, di&#225;logo mais natural, cortar repeti&#231;&#227;o..."
          className="mt-1 w-full h-24 bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-200 placeholder-zinc-600 focus:outline-none focus:border-amber-500 resize-none"
        />
      </div>

      <button
        onClick={handleGenerate}
        disabled={loading || !comment.trim()}
        className="w-full py-2 bg-amber-600 hover:bg-amber-500 disabled:bg-zinc-700 disabled:text-zinc-500 text-white text-sm font-medium rounded-lg transition-colors"
      >
        {loading ? "Gerando op&#231;&#245;es..." : "Gerar op&#231;&#245;es"}
      </button>

      {options.length > 0 && (
        <div className="space-y-3 pt-2">
          {options.map((opt, i) => (
            <div
              key={opt.id}
              className="bg-zinc-800/50 border border-zinc-700 rounded-lg p-3"
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium text-amber-400">
                  Op&#231;&#227;o {i + 1}: {opt.approach}
                </span>
                <button
                  onClick={() => toggleDiff(opt.id)}
                  className="text-xs text-zinc-500 hover:text-zinc-300"
                >
                  {showDiff[opt.id] ? "Texto" : "Diff"}
                </button>
              </div>

              {showDiff[opt.id] ? (
                <DiffView original={panel.selectedText} modified={opt.text} />
              ) : (
                <p className="text-sm text-zinc-300 font-serif leading-relaxed">
                  {opt.text}
                </p>
              )}

              <button
                onClick={() => handleUse(opt)}
                className="mt-2 px-3 py-1 text-xs font-medium text-emerald-400 hover:text-emerald-300 border border-emerald-500/30 hover:border-emerald-500/50 rounded-md transition-colors"
              >
                Usar esta
              </button>
            </div>
          ))}
        </div>
      )}

      {saved && (
        <div className="text-center text-emerald-400 text-sm font-medium py-2">
          Salvo com sucesso
        </div>
      )}
    </div>
  );
}
