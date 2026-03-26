import Anthropic from "@anthropic-ai/sdk";
import type { RewriteRequest, RewriteResponse } from "./types";

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! });

export async function generateRewrites(
  request: RewriteRequest
): Promise<RewriteResponse> {
  const response = await client.messages.create({
    model: "claude-sonnet-4-6",
    max_tokens: 4096,
    system: `You are an expert literary editor. The user selected a passage from their manuscript and wants it rewritten. They provided feedback on what to change.

Book: ${request.bookTitle}
Context (surrounding text):
${request.chapterContext}

Provide exactly 3 rewrite options. Each should take a different approach to addressing the feedback. Keep the author's voice and style consistent with the surrounding context.

IMPORTANT: Return ONLY valid JSON, no markdown fences, no explanation. Format:
{"options":[{"id":"1","text":"rewritten text","approach":"brief label"},{"id":"2","text":"...","approach":"..."},{"id":"3","text":"...","approach":"..."}]}`,
    messages: [
      {
        role: "user",
        content: `Selected passage:\n"${request.selectedText}"\n\nFeedback: ${request.comment}`,
      },
    ],
  });

  const text =
    response.content[0].type === "text" ? response.content[0].text : "";
  try {
    const parsed = JSON.parse(text) as RewriteResponse;
    return parsed;
  } catch {
    return {
      options: [
        { id: "1", text: text, approach: "Raw response (parse failed)" },
      ],
    };
  }
}
