import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import crypto from "crypto";

const REQUESTS_DIR = path.resolve("./requests");
const RESPONSES_DIR = path.resolve("./responses");

// POST: Frontend envia request de rewrite → salva como arquivo pra Claude Code processar
export async function POST(request: NextRequest) {
  const body = await request.json();

  if (!body.selectedText || !body.comment) {
    return NextResponse.json(
      { error: "Missing selectedText or comment" },
      { status: 400 }
    );
  }

  const id = crypto.randomUUID().slice(0, 8);

  const req = {
    id,
    timestamp: new Date().toISOString(),
    selectedText: body.selectedText,
    comment: body.comment,
    chapterContext: body.chapterContext || "",
    bookTitle: body.bookTitle || "",
    bookSlug: body.bookSlug || "",
    chapterSlug: body.chapterSlug || "",
    status: "pending",
  };

  if (!fs.existsSync(REQUESTS_DIR)) fs.mkdirSync(REQUESTS_DIR, { recursive: true });
  fs.writeFileSync(
    path.join(REQUESTS_DIR, `${id}.json`),
    JSON.stringify(req, null, 2),
    "utf-8"
  );

  return NextResponse.json({ id, status: "pending" });
}

// GET: Frontend faz poll pra ver se Claude Code já respondeu
export async function GET(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("id");

  if (!id) {
    // List all pending requests (pra Claude Code ver o que tem pra processar)
    if (!fs.existsSync(REQUESTS_DIR)) return NextResponse.json({ pending: [] });
    const files = fs.readdirSync(REQUESTS_DIR).filter((f) => f.endsWith(".json"));
    const pending = files.map((f) => {
      const content = JSON.parse(fs.readFileSync(path.join(REQUESTS_DIR, f), "utf-8"));
      return content;
    });
    return NextResponse.json({ pending });
  }

  // Check if response exists
  const responsePath = path.join(RESPONSES_DIR, `${id}.json`);
  if (fs.existsSync(responsePath)) {
    const response = JSON.parse(fs.readFileSync(responsePath, "utf-8"));
    // Cleanup
    const requestPath = path.join(REQUESTS_DIR, `${id}.json`);
    if (fs.existsSync(requestPath)) fs.unlinkSync(requestPath);
    fs.unlinkSync(responsePath);
    return NextResponse.json({ status: "done", ...response });
  }

  return NextResponse.json({ status: "pending" });
}
