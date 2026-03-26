import { redirect } from "next/navigation";
import { getBookTree } from "@/lib/books";

export default function Home() {
  const tree = getBookTree();
  if (tree.books.length > 0 && tree.books[0].chapters.length > 0) {
    redirect(`/${tree.books[0].slug}/${tree.books[0].chapters[0].slug}`);
  }
  return (
    <div className="flex items-center justify-center min-h-screen">
      <p className="text-zinc-500">
        No books found. Set BOOKS_DIR in .env.local
      </p>
    </div>
  );
}
