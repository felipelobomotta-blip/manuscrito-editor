import { NextRequest, NextResponse } from "next/server";
import { generateRewrites } from "@/lib/claude";
import type { RewriteRequest } from "@/lib/types";

export async function POST(request: NextRequest) {
  const body = (await request.json()) as RewriteRequest;

  if (!body.selectedText || !body.comment) {
    return NextResponse.json(
      { error: "Missing selectedText or comment" },
      { status: 400 }
    );
  }

  const result = await generateRewrites(body);
  return NextResponse.json(result);
}
