"use client";

import { createContext, useContext, useState, useCallback } from "react";
import type { Suggestion } from "@/lib/types";

type PanelMode =
  | { type: "closed" }
  | { type: "rewrite"; selectedText: string; bookSlug: string; chapterSlug: string; bookTitle: string; chapterContent: string }
  | { type: "suggestion"; suggestion: Suggestion; bookSlug: string; chapterSlug: string; bookTitle: string; chapterContent: string };

interface EditorContextType {
  panel: PanelMode;
  openRewritePanel: (data: Extract<PanelMode, { type: "rewrite" }>) => void;
  openSuggestionPanel: (data: Extract<PanelMode, { type: "suggestion" }>) => void;
  closePanel: () => void;
  refreshKey: number;
  triggerRefresh: () => void;
}

const EditorContext = createContext<EditorContextType | null>(null);

export function EditorProvider({ children }: { children: React.ReactNode }) {
  const [panel, setPanel] = useState<PanelMode>({ type: "closed" });
  const [refreshKey, setRefreshKey] = useState(0);

  const openRewritePanel = useCallback(
    (data: Extract<PanelMode, { type: "rewrite" }>) => setPanel(data),
    []
  );
  const openSuggestionPanel = useCallback(
    (data: Extract<PanelMode, { type: "suggestion" }>) => setPanel(data),
    []
  );
  const closePanel = useCallback(() => setPanel({ type: "closed" }), []);
  const triggerRefresh = useCallback(() => setRefreshKey((k) => k + 1), []);

  return (
    <EditorContext.Provider
      value={{ panel, openRewritePanel, openSuggestionPanel, closePanel, refreshKey, triggerRefresh }}
    >
      {children}
    </EditorContext.Provider>
  );
}

export function useEditor() {
  const ctx = useContext(EditorContext);
  if (!ctx) throw new Error("useEditor must be used within EditorProvider");
  return ctx;
}
