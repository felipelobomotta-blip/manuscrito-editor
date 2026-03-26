export interface BookTree {
  books: Book[];
}

export interface Book {
  slug: string;
  title: string;
  path: string;
  chapters: Chapter[];
}

export interface Chapter {
  slug: string;
  title: string;
  filename: string;
  path: string;
  suggestionCount: number;
  status: "unreviewed" | "in-review" | "reviewed";
}

export interface Suggestion {
  id: string;
  chapter: string;
  original: string;
  issue: string;
  suggestion: string;
  skill: string;
  severity: "low" | "medium" | "high";
  status: "pending" | "accepted" | "rejected";
}

export interface RewriteRequest {
  selectedText: string;
  comment: string;
  chapterContext: string;
  bookTitle: string;
}

export interface RewriteOption {
  id: string;
  text: string;
  approach: string;
}

export interface RewriteResponse {
  options: RewriteOption[];
}
