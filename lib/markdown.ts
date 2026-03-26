import fs from "fs";

export function replaceTextInFile(
  filePath: string,
  originalText: string,
  newText: string
): boolean {
  const content = fs.readFileSync(filePath, "utf-8");
  if (!content.includes(originalText)) return false;
  const updated = content.replace(originalText, newText);
  fs.writeFileSync(filePath, updated, "utf-8");
  return true;
}

export function getContext(
  content: string,
  selectedText: string,
  chars: number = 2000
): string {
  const idx = content.indexOf(selectedText);
  if (idx === -1) return content.slice(0, chars);
  const start = Math.max(0, idx - chars / 2);
  const end = Math.min(content.length, idx + selectedText.length + chars / 2);
  return content.slice(start, end);
}
