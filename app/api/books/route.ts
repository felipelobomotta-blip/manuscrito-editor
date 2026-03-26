import { NextResponse } from "next/server";
import { getBookTree } from "@/lib/books";

export async function GET() {
  const tree = getBookTree();
  return NextResponse.json(tree);
}
