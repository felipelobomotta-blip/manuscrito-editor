import fs from "fs";
import path from "path";
import type { Suggestion } from "./types";

const SUGGESTIONS_DIR = path.resolve(
  process.env.SUGGESTIONS_DIR || "./suggestions"
);

function getSuggestionPath(bookSlug: string, chapterSlug: string): string {
  return path.join(SUGGESTIONS_DIR, bookSlug, `${chapterSlug}.json`);
}

export function getSuggestionsForChapter(
  bookSlug: string,
  chapterSlug: string
): Suggestion[] {
  const filePath = getSuggestionPath(bookSlug, chapterSlug);
  if (!fs.existsSync(filePath)) return [];
  try {
    const content = fs.readFileSync(filePath, "utf-8");
    return JSON.parse(content) as Suggestion[];
  } catch {
    return [];
  }
}

export function updateSuggestion(
  bookSlug: string,
  chapterSlug: string,
  suggestionId: string,
  action: "accepted" | "rejected"
): Suggestion | null {
  const filePath = getSuggestionPath(bookSlug, chapterSlug);
  if (!fs.existsSync(filePath)) return null;

  const suggestions: Suggestion[] = JSON.parse(
    fs.readFileSync(filePath, "utf-8")
  );
  const suggestion = suggestions.find((s) => s.id === suggestionId);
  if (!suggestion) return null;

  suggestion.status = action;
  fs.writeFileSync(filePath, JSON.stringify(suggestions, null, 2), "utf-8");
  return suggestion;
}
