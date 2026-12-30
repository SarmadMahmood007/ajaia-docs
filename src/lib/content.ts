import { getSchema, type JSONContent } from "@tiptap/core";
import { Node } from "@tiptap/pm/model";
import { extensions } from "./editor-extensions";
import { AppError } from "./errors";

export const MAX_CONTENT_BYTES = 1_000_000;
export const EMPTY_CONTENT: JSONContent = { type: "doc", content: [{ type: "paragraph" }] };

export const schema = getSchema(extensions);

const SAFE_LINK = /^(https?:|mailto:|tel:)/i;

/** Rejects anything the editor could not have produced, so stored content is always safe to render. */
export function parseContent(input: unknown): JSONContent {
  if (Buffer.byteLength(JSON.stringify(input) ?? "") > MAX_CONTENT_BYTES) {
    throw new AppError(413, "This document is too large to save (1 MB limit).");
  }
  let node: Node;
  try {
    node = Node.fromJSON(schema, input);
    node.check();
  } catch {
    throw new AppError(400, "The document content is not valid.");
  }
  if (node.type.name !== "doc") throw new AppError(400, "The document content is not valid.");
  node.descendants((child) => {
    for (const mark of child.marks) {
      if (mark.type.name === "link" && !SAFE_LINK.test(String(mark.attrs.href))) {
        throw new AppError(400, "Links must start with http, https, mailto or tel.");
      }
    }
  });
  return node.toJSON() as JSONContent;
}
