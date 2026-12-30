import { getSchema, type JSONContent } from "@tiptap/core";
import { Node } from "@tiptap/pm/model";
import { extensions, isSafeLink } from "./editor-extensions";
import { AppError } from "./errors";
import { storableText } from "./text";

export const MAX_CONTENT_BYTES = 1_000_000;
export const EMPTY_CONTENT: JSONContent = { type: "doc", content: [{ type: "paragraph" }] };

export const schema = getSchema(extensions);

/** Rejects anything the editor could not have produced, so stored content is always safe to render. */
export function parseContent(input: unknown): JSONContent {
  const json = JSON.stringify(input) ?? "null";
  if (Buffer.byteLength(json) > MAX_CONTENT_BYTES) {
    throw new AppError(413, "This document is too large to save (1 MB limit).");
  }
  let node: Node;
  try {
    node = Node.fromJSON(
      schema,
      JSON.parse(json, (_key, value) => (typeof value === "string" ? storableText(value) : value)),
    );
    node.check();
  } catch {
    throw new AppError(400, "The document content is not valid.");
  }
  if (node.type.name !== "doc") throw new AppError(400, "The document content is not valid.");
  node.descendants((child) => {
    for (const mark of child.marks) {
      if (mark.type.name === "link" && !isSafeLink(String(mark.attrs.href))) {
        throw new AppError(400, "Links must start with http, https, mailto or tel.");
      }
    }
  });
  return node.toJSON() as JSONContent;
}
