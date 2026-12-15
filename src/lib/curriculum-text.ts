import { curriculumLimits } from "./curriculum-contracts";

export function hasInvalidCurriculumText(text: string) {
  // Preserve tabs and line endings for evidence matching. Reject binary control characters and lone Unicode surrogates.
  return /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\uD800-\uDFFF]/u.test(text);
}

export async function readCurriculumFile(file: Pick<File, "name" | "size" | "arrayBuffer">) {
  if (!/\.(txt|csv|md|markdown)$/i.test(file.name)) {
    throw new Error("Choose a UTF-8 TXT, CSV, or Markdown file.");
  }
  if (file.size > curriculumLimits.text * 4) {
    throw new Error("The file exceeds the 60,000-character source limit.");
  }

  const bytes = await file.arrayBuffer();
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new Error("This file is not valid UTF-8 text.");
  }
  if (hasInvalidCurriculumText(text)) {
    throw new Error("This file contains binary control characters. Save it as plain UTF-8 text.");
  }
  if (!text.trim() || text.length > curriculumLimits.text) {
    throw new Error("The file must contain 1 to 60,000 characters of source text.");
  }
  return text;
}
