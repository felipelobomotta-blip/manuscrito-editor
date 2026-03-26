import fs from "fs";
import path from "path";
import type { BookTree, Book, Chapter, Suggestion } from "./types";

const BOOKS_DIR = process.env.BOOKS_DIR || path.join(process.cwd(), "livros");

// Temporary stub until Task 3 creates the real module
function getSuggestionsStub(
  _bookSlug: string,
  _chapterSlug: string
): Suggestion[] {
  return [];
}

/**
 * Derive a human-readable title from a folder name.
 * e.g. "livro-geracao-fodida" → "Livro Geracao Fodida"
 */
function titleFromSlug(slug: string): string {
  return slug
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

/**
 * Natural sort comparator — sorts "chapter-02" before "chapter-10".
 */
function naturalSort(a: string, b: string): number {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}

/**
 * Derive chapter title from filename.
 * "chapter-03.md" → "Chapter 03"
 * "cap-01.md" → "Cap 01"
 */
function chapterTitleFromFilename(filename: string): string {
  const name = filename.replace(/\.md$/, "");
  return name
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

/**
 * Find the chapter directory for a given book path.
 * Looks in order: manuscript/chapters/, manuscript/, manuscrito/, root.
 * Special case: if manuscrito/ contains a backup-pt-br/ with chapter files, use that.
 */
function findChapterDir(bookPath: string): string | null {
  const candidates = [
    path.join(bookPath, "manuscript", "chapters"),
    path.join(bookPath, "manuscript"),
    path.join(bookPath, "manuscrito"),
    bookPath,
  ];

  for (const dir of candidates) {
    if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) continue;

    const files = fs.readdirSync(dir);
    const chapterFiles = files.filter(
      (f) =>
        (f.match(/^chapter-.*\.md$/) || f.match(/^cap-.*\.md$/)) &&
        !f.includes("report")
    );

    if (chapterFiles.length > 0) return dir;

    // Check for backup-pt-br subdirectory (era-de-aquario pattern)
    if (dir.endsWith("manuscrito")) {
      const backupDir = path.join(dir, "backup-pt-br");
      if (fs.existsSync(backupDir) && fs.statSync(backupDir).isDirectory()) {
        const backupFiles = fs.readdirSync(backupDir);
        const backupChapters = backupFiles.filter(
          (f) =>
            (f.match(/^chapter-.*\.md$/) || f.match(/^cap-.*\.md$/)) &&
            !f.includes("report")
        );
        if (backupChapters.length > 0) return backupDir;
      }
    }
  }

  return null;
}

/**
 * Scan a single book directory and return a Book object.
 */
function scanBook(bookSlug: string): Book | null {
  const bookPath = path.join(BOOKS_DIR, bookSlug);
  if (!fs.existsSync(bookPath) || !fs.statSync(bookPath).isDirectory()) {
    return null;
  }

  const chapterDir = findChapterDir(bookPath);
  if (!chapterDir) {
    return {
      slug: bookSlug,
      title: titleFromSlug(bookSlug),
      path: bookPath,
      chapters: [],
    };
  }

  const files = fs.readdirSync(chapterDir);
  const chapterFiles = files
    .filter(
      (f) =>
        (f.match(/^chapter-.*\.md$/) || f.match(/^cap-.*\.md$/)) &&
        !f.includes("report") &&
        !f.includes("backup")
    )
    .sort(naturalSort);

  const chapters: Chapter[] = chapterFiles.map((filename) => {
    const slug = filename.replace(/\.md$/, "");
    const filePath = path.join(chapterDir, filename);
    const suggestions = getSuggestionsStub(bookSlug, slug);
    const pendingCount = suggestions.filter(
      (s) => s.status === "pending"
    ).length;

    let status: Chapter["status"] = "unreviewed";
    if (suggestions.length > 0 && pendingCount === 0) {
      status = "reviewed";
    } else if (suggestions.length > 0) {
      status = "in-review";
    }

    return {
      slug,
      title: chapterTitleFromFilename(filename),
      filename,
      path: filePath,
      suggestionCount: suggestions.length,
      status,
    };
  });

  return {
    slug: bookSlug,
    title: titleFromSlug(bookSlug),
    path: bookPath,
    chapters,
  };
}

/**
 * Returns the full book tree — all books discovered under BOOKS_DIR.
 */
export function getBookTree(): BookTree {
  if (!fs.existsSync(BOOKS_DIR)) {
    return { books: [] };
  }

  const entries = fs.readdirSync(BOOKS_DIR);
  const books: Book[] = entries
    .filter((e) => {
      const full = path.join(BOOKS_DIR, e);
      return fs.statSync(full).isDirectory();
    })
    .map((slug) => scanBook(slug))
    .filter((b): b is Book => b !== null)
    .sort((a, b) => naturalSort(a.slug, b.slug));

  return { books };
}

/**
 * Read the markdown content of a specific chapter.
 */
export function getChapterContent(
  bookSlug: string,
  chapterSlug: string
): string | null {
  const filePath = getChapterPath(bookSlug, chapterSlug);
  if (!filePath) return null;

  try {
    return fs.readFileSync(filePath, "utf-8");
  } catch {
    return null;
  }
}

/**
 * Get the filesystem path of a specific chapter.
 */
export function getChapterPath(
  bookSlug: string,
  chapterSlug: string
): string | null {
  const bookPath = path.join(BOOKS_DIR, bookSlug);
  if (!fs.existsSync(bookPath)) return null;

  const chapterDir = findChapterDir(bookPath);
  if (!chapterDir) return null;

  const filename = `${chapterSlug}.md`;
  const filePath = path.join(chapterDir, filename);

  if (fs.existsSync(filePath)) return filePath;
  return null;
}
