"use client";

import { useState, useRef, useEffect } from "react";
import { useEditor } from "./EditorProvider";
import { DiffView } from "./DiffView";
import type { RewriteOption } from "@/lib/types";

export function RewritePanel() {
  const { panel, closePanel, triggerRefresh } = useEditor();
  const [comment, setComment] = useState("");
  const [options, setOptions] = useState<RewriteOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [showDiff, setShowDiff] = useState<Record<string, boolean>>({});
  const [saved, setSaved] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Cleanup polling on unmount
  useEffect(() => {
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, []);

  if (panel.type !== "rewrite") return null;

  const handleGenerate = async () => {
    if (!comment.trim()) return;
    setLoading(true);
    setOptions([]);
    setSaved(false);
    setStatusMsg("Enviando pro Claude Code...");

    const context = panel.chapterContent.slice(0, 4000);

    // Send request — this creates a file for Claude Code to process
    const res = await fetch("/api/rewrite", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        selectedText: panel.selectedText,
        comment,
        chapterContext: context,
        bookTitle: panel.bookTitle,
        bookSlug: panel.bookSlug,
        chapterSlug: panel.chapterSlug,
      }),
    });

    const { id } = await res.json();
    setStatusMsg("Aguardando Claude Code processar...");

    // Poll for response
    pollRef.current = setInterval(async () => {
      try {
        const pollRes = await fetch(`/api/rewrite?id=${id}`);
        const data = await pollRes.json();

        if (data.status === "done" && data.options) {
          if (pollRef.current) clearInterval(pollRef.current);
          pollRef.current = null;
          setOptions(data.options);
          setLoading(false);
          setStatusMsg("");
        }
      } catch {
        // Ignore poll errors
      }
    }, 2000);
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
          {panel.selectedText.length > 200
            ? `"${panel.selectedText.slice(0, 200)}..."`
            : `"${panel.selectedText}"`}
        </p>
      </div>

      <div>
        <label className="text-xs font-medium text-zinc-500 uppercase tracking-wider">
          O que quer mudar?
        </label>
        <textarea
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Ex: mais tensao, dialogo mais natural, cortar repeticao..."
          className="mt-1 w-full h-24 bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-200 placeholder-zinc-600 focus:outline-none focus:border-amber-500 resize-none"
        />
      </div>

      <button
        onClick={handleGenerate}
        disabled={loading || !comment.trim()}
        className="w-full py-2 bg-amber-600 hover:bg-amber-500 disabled:bg-zinc-700 disabled:text-zinc-500 text-white text-sm font-medium rounded-lg transition-colors"
      >
        {loading ? "Aguardando Claude Code..." : "Gerar opcoes"}
      </button>

      {statusMsg && loading && (
        <div className="flex items-center gap-2 text-sm text-zinc-500">
          <div className="w-3 h-3 border-2 border-amber-500 border-t-transparent rounded-full animate-spin" />
          {statusMsg}
        </div>
      )}

      {options.length > 0 && (
        <div className="space-y-3 pt-2">
          {options.map((opt, i) => (
            <div
              key={opt.id}
              className="bg-zinc-800/50 border border-zinc-700 rounded-lg p-3"
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium text-amber-400">
                  Opcao {i + 1}: {opt.approach}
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
