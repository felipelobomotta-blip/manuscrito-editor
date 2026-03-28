"use client";

import { useState, useEffect } from "react";
import type { BookTree, Book } from "@/lib/types";
import { useSession } from "@/components/SessionContext";

export function BookPicker() {
  const { cwd, isLoading, startSession } = useSession();
  const [books, setBooks] = useState<Book[]>([]);
  const [fetching, setFetching] = useState(true);

  useEffect(() => {
    fetch("/api/books")
      .then((res) => res.json())
      .then((data: BookTree) => {
        setBooks(data.books ?? []);
      })
      .catch((err) => {
        console.error("BookPicker: failed to fetch /api/books", err);
      })
      .finally(() => {
        setFetching(false);
      });
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const path = e.target.value;
    if (!path) return;
    const book = books.find((b) => b.path === path);
    if (book) {
      startSession(book.path);
    }
  };

  // Find the book whose path matches the current cwd (if any)
  const selectedPath = books.find((b) => b.path === cwd)?.path ?? "";

  return (
    <div className="px-4 py-3 border-b border-zinc-800">
      {!fetching && books.length === 0 ? (
        <p className="text-zinc-500 text-sm">
          No books found. Check BOOKS_DIR in .env.local
        </p>
      ) : (
        <select
          className="w-full bg-zinc-800 border border-zinc-700 text-zinc-200 text-sm rounded-md px-3 py-2 focus:outline-none focus:ring-1 focus:ring-violet-500 disabled:opacity-50"
          value={selectedPath}
          onChange={handleChange}
          disabled={isLoading}
        >
          <option value="" disabled>
            Select a book...
          </option>
          {books.map((book) => (
            <option key={book.path} value={book.path}>
              {book.title}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}
