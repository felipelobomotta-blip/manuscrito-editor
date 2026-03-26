"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { useEditor } from "./EditorProvider";
import { FloatingToolbar } from "./FloatingToolbar";
import type { Suggestion } from "@/lib/types";

interface ReaderProps {
  bookSlug: string;
  bookTitle: string;
  chapterSlug: string;
}

export function Reader({ bookSlug, bookTitle, chapterSlug }: ReaderProps) {
  const [content, setContent] = useState<string>("");
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [selection, setSelection] = useState<{
    text: string;
    rect: DOMRect;
  } | null>(null);
  const readerRef = useRef<HTMLDivElement>(null);
  const { openRewritePanel, openSuggestionPanel, refreshKey } = useEditor();

  const loadData = useCallback(() => {
    fetch(`/api/chapter?book=${bookSlug}&chapter=${chapterSlug}`)
      .then((r) => r.json())
      .then((data) => setContent(data.content || ""));
    fetch(`/api/suggestions?book=${bookSlug}&chapter=${chapterSlug}`)
      .then((r) => r.json())
      .then((data) => setSuggestions(Array.isArray(data) ? data : []));
  }, [bookSlug, chapterSlug]);

  useEffect(() => {
    loadData();
  }, [loadData, refreshKey]);

  useEffect(() => {
    const handleMouseUp = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || !readerRef.current) {
        setSelection(null);
        return;
      }
      const text = sel.toString().trim();
      if (text.length < 5) {
        setSelection(null);
        return;
      }
      const range = sel.getRangeAt(0);
      if (!readerRef.current.contains(range.commonAncestorContainer)) {
        setSelection(null);
        return;
      }
      const rect = range.getBoundingClientRect();
      setSelection({ text, rect });
    };

    document.addEventListener("mouseup", handleMouseUp);
    return () => document.removeEventListener("mouseup", handleMouseUp);
  }, []);

  const handleEdit = () => {
    if (!selection) return;
    openRewritePanel({
      type: "rewrite",
      selectedText: selection.text,
      bookSlug,
      chapterSlug,
      bookTitle,
      chapterContent: content,
    });
    setSelection(null);
    window.getSelection()?.removeAllRanges();
  };

  const handleSuggestionClick = (suggestion: Suggestion) => {
    openSuggestionPanel({
      type: "suggestion",
      suggestion,
      bookSlug,
      chapterSlug,
      bookTitle,
      chapterContent: content,
    });
  };

  const pendingSuggestions = suggestions.filter((s) => s.status === "pending");

  return (
    <div className="relative">
      <div
        ref={readerRef}
        className="prose-reader max-w-3xl mx-auto px-8 py-12"
      >
        {content ? (
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
        ) : (
          <p className="text-zinc-500">Loading chapter...</p>
        )}
      </div>
      {selection && (
        <FloatingToolbar rect={selection.rect} onEdit={handleEdit} />
      )}
    </div>
  );
}
