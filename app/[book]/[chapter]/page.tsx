import { Reader } from "@/components/Reader";
import { Panel } from "@/components/Panel";
import { getBookTree } from "@/lib/books";

interface PageProps {
  params: Promise<{ book: string; chapter: string }>;
}

export default async function ChapterPage({ params }: PageProps) {
  const { book, chapter } = await params;
  const tree = getBookTree();
  const bookData = tree.books.find((b) => b.slug === book);
  const bookTitle = bookData?.title || book;

  return (
    <div className="flex min-h-screen">
      <div className="flex-1 overflow-y-auto">
        <Reader
          bookSlug={book}
          bookTitle={bookTitle}
          chapterSlug={chapter}
        />
      </div>
      <Panel />
    </div>
  );
}
