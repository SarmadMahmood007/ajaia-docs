import type { JSONContent } from "@tiptap/core";
import { Document, HeadingLevel, Packer, Paragraph, TextRun } from "docx";
import { describe, expect, it } from "vitest";
import { parseContent } from "@/lib/content";
import { toMarkdown } from "@/lib/export";
import { importFile } from "@/lib/import";

const file = (name: string, data: BlobPart) => new File([data], name);

/** Flattens to "type:text[marks]" lines so assertions show structure without attribute noise. */
function outline(node: JSONContent, path = ""): string[] {
  if (node.type === "text") {
    const marks = (node.marks ?? []).map((mark) => mark.type).sort().join(",");
    return [`${path}:${node.text}${marks ? `[${marks}]` : ""}`];
  }
  const here = node.type === "doc" ? "" : `${path}${path ? ">" : ""}${node.type}${node.attrs?.level ?? ""}`;
  return node.content ? node.content.flatMap((child) => outline(child, here)) : [here];
}

describe("import", () => {
  it("keeps line breaks and blank lines from .txt", async () => {
    const result = await importFile(file("notes.txt", "one\r\n\r\ntwo <b>\n"));
    expect(result.title).toBe("notes");
    expect(outline(result.content)).toEqual(["paragraph:one", "paragraph", "paragraph:two <b>"]);
  });

  it("keeps headings, marks and lists from .md", async () => {
    const { content } = await importFile(
      file("a.md", "# Title\n\n**bold** *italic* <u>under</u>\n\n- one\n- two\n\n1. first\n"),
    );
    const lines = outline(content);
    expect(lines).toEqual(
      expect.arrayContaining([
        "heading1:Title",
        "paragraph:bold[bold]",
        "paragraph:italic[italic]",
        "paragraph:under[underline]",
        "bulletList>listItem>paragraph:two",
        "orderedList>listItem>paragraph:first",
      ]),
    );
  });

  it("does not turn HTML in .md into markup", async () => {
    const { content } = await importFile(file("x.md", "<script>alert(1)</script>\n\n[x](javascript:alert(1))\n"));
    expect(JSON.stringify(content)).not.toContain('"href"');
    expect(outline(content).join()).toContain("<script>alert(1)</script>");
  });

  it("keeps headings and marks from .docx", async () => {
    const doc = new Document({
      sections: [
        {
          children: [
            new Paragraph({ text: "Report", heading: HeadingLevel.HEADING_1 }),
            new Paragraph({
              children: [
                new TextRun({ text: "bold", bold: true }),
                new TextRun({ text: "italic", italics: true }),
                new TextRun({ text: "under", underline: {} }),
              ],
            }),
            new Paragraph({ text: "point", bullet: { level: 0 } }),
          ],
        },
      ],
    });
    const { content } = await importFile(file("r.docx", new Uint8Array(await Packer.toBuffer(doc))));
    expect(outline(content)).toEqual([
      "heading1:Report",
      "paragraph:bold[bold]",
      "paragraph:italic[italic]",
      "paragraph:under[underline]",
      "bulletList>listItem>paragraph:point",
    ]);
  });

  it("keeps the text of relative and in-page links, without the link", async () => {
    const { content } = await importFile(file("a.md", "[contents](#top) [other](./b.md) [site](https://example.com)"));
    const links = JSON.stringify(content).match(/"href":"[^"]*"/g);
    expect(links).toEqual(['"href":"https://example.com"']);
    expect(outline(content).join()).toContain("contents");
  });

  it("keeps the text of tables, task lists, images and deep headings", async () => {
    const source = "#### Deep\n\n| a | b |\n|---|---|\n| c1 | d1 |\n\n- [x] done\n\n![logo](x.png)\n";
    const result = JSON.stringify((await importFile(file("a.md", source))).content);
    for (const word of ["Deep", "c1", "d1", "done", "logo"]) expect(result).toContain(word);
  });

  it.each(["\n \n", "---", "<!-- note -->", "[a]: https://example.com"])("accepts .md with little content %#", async (source) => {
    expect((await importFile(file("a.md", source))).content.type).toBe("doc");
  });

  it("reads Windows UTF-16 text and removes a byte order mark", async () => {
    const utf16 = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from("héllo", "utf16le")]);
    expect(outline((await importFile(file("a.txt", new Uint8Array(utf16)))).content)).toEqual(["paragraph:héllo"]);
    expect(outline((await importFile(file("a.txt", "\ufeffhi"))).content)).toEqual(["paragraph:hi"]);
  });

  it("does not cut an emoji in half when shortening a long file name", async () => {
    const { title } = await importFile(file(`${"a".repeat(199)}😀.txt`, "x"));
    expect(title.isWellFormed()).toBe(true);
  });

  it.each([
    ["photo.png", "x", 415],
    ["empty.txt", "", 400],
    ["broken.docx", "not a zip", 400],
    ["binary.txt", new Uint8Array([0x89, 0x50, 0x00, 0xff]), 400],
    ["big.txt", new Uint8Array(4 * 1024 * 1024 + 1), 413],
  ])("rejects %s with a clear error", async (name, data, status) => {
    await expect(importFile(file(name, data))).rejects.toMatchObject({ status });
  });
});

describe("export", () => {
  it("survives a round trip through Markdown", async () => {
    const source =
      "# Title\n\n**bold** *italic* ~~gone~~ <u>under</u> `code` [site](https://example.com)\n\n- one\n  - nested\n- two\n\n1. first\n2. second\n\n> quote\n\n```js\nconst a = 1;\n```\n";
    const first = await importFile(file("a.md", source));
    const second = await importFile(file("b.md", toMarkdown(first.content)));
    expect(second.content).toEqual(first.content);
  });

  it("escapes text that looks like Markdown", () => {
    const content = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "# not *a* heading" }] }] };
    expect(toMarkdown(content)).toBe("\\# not \\*a\\* heading\n");
  });
});

describe("content validation", () => {
  const link = (href: string) => ({
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text: "x", marks: [{ type: "link", attrs: { href } }] }] }],
  });

  it.each([null, "text", { type: "paragraph" }, { type: "doc", content: [{ type: "script" }] }, { type: "doc", content: [] }])(
    "rejects invalid content %#",
    (input) => expect(() => parseContent(input)).toThrow("not valid"),
  );

  it("rejects unsafe links and accepts normal ones", () => {
    expect(() => parseContent(link("javascript:alert(1)"))).toThrow("Links must start");
    expect(() => parseContent(link("https://example.com"))).not.toThrow();
  });
});
