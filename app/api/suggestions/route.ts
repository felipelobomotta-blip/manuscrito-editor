import { NextRequest, NextResponse } from "next/server";
import { getSuggestionsForChapter, updateSuggestion } from "@/lib/suggestions";
import { getChapterPath } from "@/lib/books";
import { replaceTextInFile } from "@/lib/markdown";

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const book = searchParams.get("book");
  const chapter = searchParams.get("chapter");

  if (!book || !chapter) {
    return NextResponse.json({ error: "Missing params" }, { status: 400 });
  }

  const suggestions = getSuggestionsForChapter(book, chapter);
  return NextResponse.json(suggestions);
}

export async function POST(request: NextRequest) {
  const { book, chapter, suggestionId, action } = await request.json();

  if (!book || !chapter || !suggestionId || !action) {
    return NextResponse.json({ error: "Missing fields" }, { status: 400 });
  }

  if (action === "accepted") {
    const suggestions = getSuggestionsForChapter(book, chapter);
    const suggestion = suggestions.find((s) => s.id === suggestionId);
    if (suggestion) {
      const chapterPath = getChapterPath(book, chapter);
      if (chapterPath) {
        replaceTextInFile(chapterPath, suggestion.original, suggestion.suggestion);
      }
    }
  }

  const updated = updateSuggestion(
    book,
    chapter,
    suggestionId,
    action as "accepted" | "rejected"
  );

  if (!updated) {
    return NextResponse.json({ error: "Suggestion not found" }, { status: 404 });
  }

  return NextResponse.json(updated);
}
