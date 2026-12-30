import type { JSONContent } from "@tiptap/core";
import { Node } from "@tiptap/pm/model";
import { defaultMarkdownSerializer as base, MarkdownSerializer } from "prosemirror-markdown";
import { schema } from "./content";

const { nodes, marks } = base;

const serializer = new MarkdownSerializer(
  {
    paragraph: nodes.paragraph,
    text: nodes.text,
    heading: nodes.heading,
    blockquote: nodes.blockquote,
    listItem: nodes.list_item,
    hardBreak: nodes.hard_break,
    horizontalRule: nodes.horizontal_rule,
    bulletList: (state, node) => state.renderList(node, "  ", () => "- "),
    orderedList: (state, node) => {
      const start = Number(node.attrs.start ?? 1);
      const width = String(start + node.childCount - 1).length + 2;
      state.renderList(node, " ".repeat(width), (index) => `${start + index}. `.padEnd(width));
    },
    codeBlock: (state, node) => {
      const longest = Math.max(2, ...(node.textContent.match(/`+/g) ?? []).map((run) => run.length));
      const fence = "`".repeat(longest + 1);
      state.write(`${fence}${node.attrs.language ?? ""}\n`);
      state.text(node.textContent, false);
      state.write(`\n${fence}`);
      state.closeBlock(node);
    },
  },
  {
    bold: marks.strong,
    italic: marks.em,
    link: marks.link,
    code: marks.code,
    strike: { open: "~~", close: "~~", mixable: true, expelEnclosingWhitespace: true },
    underline: { open: "<u>", close: "</u>", mixable: true },
  },
);

export function toMarkdown(content: JSONContent): string {
  return `${serializer.serialize(Node.fromJSON(schema, content), { tightLists: true })}\n`;
}
