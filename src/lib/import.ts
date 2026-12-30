import type { JSONContent } from "@tiptap/core";
import { generateJSON } from "@tiptap/html";
import mammoth from "mammoth";
import { Marked } from "marked";
import { parseContent } from "./content";
import { extensions } from "./editor-extensions";
import { AppError } from "./errors";
import { MAX_IMPORT_BYTES } from "./import-limits";
import { storableText } from "./text";

const escapeHtml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// Raw HTML in Markdown is shown as text, except <u>, which our own export writes for underline.
const markdown = new Marked({
  renderer: {
    html: ({ text }) => (/^<\/?u>$/i.test(text.trim()) ? text : escapeHtml(text)),
    // The default output adds a newline inside the block, which would grow on every round trip.
    code: ({ text, lang }) =>
      `<pre><code${lang ? ` class="language-${escapeHtml(lang.split(/\s/)[0])}"` : ""}>${escapeHtml(text)}</code></pre>`,
    image: ({ text, href }) => escapeHtml(text || href),
  },
});

export async function importFile(file: File): Promise<{ title: string; content: JSONContent }> {
  const extension = file.name.toLowerCase().match(/\.(txt|md|docx)$/)?.[1];
  if (!extension) throw new AppError(415, "Unsupported file type. Upload a .txt, .md or .docx file.");
  if (file.size === 0) throw new AppError(400, "This file is empty.");
  if (file.size > MAX_IMPORT_BYTES) throw new AppError(413, "This file is too large. The limit is 4 MB.");

  const bytes = Buffer.from(await file.arrayBuffer());
  const name = file.name.replace(/\.[^.]+$/, "").trim();
  const title = storableText(name.slice(0, 200)) || "Imported document";

  if (extension === "txt") return { title, content: parseContent(textToContent(decodeText(bytes))) };
  const html = extension === "md" ? await markdown.parse(decodeText(bytes)) : await docxToHtml(bytes);
  return { title, content: parseContent(generateJSON(html, extensions)) };
}

function decodeText(bytes: Buffer): string {
  // Windows Notepad's "Unicode" option writes UTF-16 with this marker.
  const encoding = bytes[0] === 0xff && bytes[1] === 0xfe ? "utf-16le" : "utf-8";
  try {
    const text = new TextDecoder(encoding, { fatal: true }).decode(bytes);
    if (!text.includes("\0")) return text;
  } catch {
    // Reported below.
  }
  throw new AppError(400, "This file is not readable as text. Save it as UTF-8 and try again.");
}

function textToContent(text: string): JSONContent {
  return {
    type: "doc",
    content: text
      .replace(/\r\n?/g, "\n")
      .replace(/\n$/, "")
      .split("\n")
      .map((line) => ({ type: "paragraph", ...(line ? { content: [{ type: "text", text: line }] } : {}) })),
  };
}

async function docxToHtml(buffer: Buffer): Promise<string> {
  try {
    const { value } = await mammoth.convertToHtml(
      { buffer },
      {
        styleMap: ["u => u"], // Mammoth drops underline unless it is mapped.
        convertImage: mammoth.images.imgElement(async () => ({ src: "" })),
      },
    );
    return value || "<p></p>";
  } catch {
    throw new AppError(400, "This .docx file could not be read. It may be damaged or password protected.");
  }
}
