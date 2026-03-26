import { NextRequest, NextResponse } from "next/server";
import { getChapterPath } from "@/lib/books";
import { replaceTextInFile } from "@/lib/markdown";

export async function POST(request: NextRequest) {
  const { bookSlug, chapterSlug, originalText, newText } = await request.json();

  if (!bookSlug || !chapterSlug || !originalText || !newText) {
    return NextResponse.json({ error: "Missing fields" }, { status: 400 });
  }

  const chapterPath = getChapterPath(bookSlug, chapterSlug);
  if (!chapterPath) {
    return NextResponse.json({ error: "Chapter not found" }, { status: 404 });
  }

  const success = replaceTextInFile(chapterPath, originalText, newText);
  if (!success) {
    return NextResponse.json(
      { error: "Original text not found in file" },
      { status: 400 }
    );
  }

  return NextResponse.json({ success: true });
}
