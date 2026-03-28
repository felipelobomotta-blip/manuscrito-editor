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
    <>
      <Reader
        bookSlug={book}
        bookTitle={bookTitle}
        chapterSlug={chapter}
      />
      <Panel />
    </>
  );
}
