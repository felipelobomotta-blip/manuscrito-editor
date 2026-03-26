"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import type { BookTree } from "@/lib/types";

export function Sidebar() {
  const [tree, setTree] = useState<BookTree | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const params = useParams();
  const activeBook = params?.book as string | undefined;
  const activeChapter = params?.chapter as string | undefined;

  useEffect(() => {
    fetch("/api/books")
      .then((r) => r.json())
      .then((data: BookTree) => {
        setTree(data);
        if (activeBook) {
          setExpanded(new Set([activeBook]));
        } else if (data.books.length > 0) {
          setExpanded(new Set([data.books[0].slug]));
        }
      });
  }, [activeBook]);

  const toggle = (slug: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(slug)) next.delete(slug);
      else next.add(slug);
      return next;
    });
  };

  if (!tree) {
    return (
      <aside className="w-64 min-h-screen bg-zinc-900 border-r border-zinc-800 p-4">
        <p className="text-zinc-500 text-sm">Loading...</p>
      </aside>
    );
  }

  const statusDot = (status: string) => {
    if (status === "reviewed") return "bg-emerald-500";
    if (status === "in-review") return "bg-amber-500";
    return "bg-zinc-600";
  };

  return (
    <aside className="w-64 min-h-screen bg-zinc-900 border-r border-zinc-800 flex flex-col">
      <div className="p-4 border-b border-zinc-800">
        <h1 className="text-sm font-semibold text-zinc-400 uppercase tracking-wider">
          Manuscrito Editor
        </h1>
      </div>
      <nav className="flex-1 overflow-y-auto p-2">
        {tree.books.map((book) => (
          <div key={book.slug} className="mb-1">
            <button
              onClick={() => toggle(book.slug)}
              className="w-full flex items-center gap-2 px-3 py-2 text-sm font-medium text-zinc-300 hover:bg-zinc-800 rounded-md transition-colors"
            >
              <span className="text-xs text-zinc-500">
                {expanded.has(book.slug) ? "\u25BC" : "\u25B6"}
              </span>
              <span className="truncate">{book.title}</span>
            </button>
            {expanded.has(book.slug) && (
              <div className="ml-4 mt-1 space-y-0.5">
                {book.chapters.map((ch) => {
                  const isActive =
                    activeBook === book.slug && activeChapter === ch.slug;
                  return (
                    <Link
                      key={ch.slug}
                      href={`/${book.slug}/${ch.slug}`}
                      className={`flex items-center gap-2 px-3 py-1.5 text-sm rounded-md transition-colors ${
                        isActive
                          ? "bg-zinc-800 text-white"
                          : "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/50"
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${statusDot(ch.status)}`}
                      />
                      <span className="truncate">{ch.title}</span>
                      {ch.suggestionCount > 0 && (
                        <span className="ml-auto bg-amber-500/20 text-amber-400 text-xs font-medium px-1.5 py-0.5 rounded-full">
                          {ch.suggestionCount}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        ))}
      </nav>
    </aside>
  );
}
