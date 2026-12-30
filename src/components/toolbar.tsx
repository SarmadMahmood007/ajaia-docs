"use client";

import { useEditorState, type Editor } from "@tiptap/react";
import {
  Bold, Code, Italic, Link as LinkIcon, List, ListOrdered, Quote, Redo2, Strikethrough, Underline, Undo2,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";

export function Toolbar({ editor }: { editor: Editor }) {
  const [linkUrl, setLinkUrl] = useState<string | null>(null);
  const [linkError, setLinkError] = useState(false);
  const state = useEditorState({
    editor,
    selector: ({ editor }) => ({
      block: ([1, 2, 3].find((level) => editor.isActive("heading", { level })) ?? 0).toString(),
      bold: editor.isActive("bold"),
      italic: editor.isActive("italic"),
      underline: editor.isActive("underline"),
      strike: editor.isActive("strike"),
      code: editor.isActive("code"),
      link: editor.isActive("link"),
      bulletList: editor.isActive("bulletList"),
      orderedList: editor.isActive("orderedList"),
      blockquote: editor.isActive("blockquote"),
      canUndo: editor.can().undo(),
      canRedo: editor.can().redo(),
    }),
  });

  const run = () => editor.chain().focus();
  const button = (label: string, Icon: LucideIcon, onClick: () => void, active?: boolean, disabled = false) => (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={(event) => event.preventDefault()} // Keep the text selection.
      onClick={onClick}
      className={`icon-btn sm:!size-9 ${active ? "!bg-brand-soft !text-brand-dark" : ""}`}
    >
      <Icon size={17} />
    </button>
  );
  const divider = <span className="mx-1 h-5 w-px shrink-0 bg-line" aria-hidden />;

  function applyLink() {
    const value = linkUrl?.trim();
    if (!value) {
      run().extendMarkRange("link").unsetLink().run();
      return setLinkUrl(null);
    }
    const href = /^[a-z][a-z\d+.-]*:/i.test(value) ? value : `https://${value}`;
    if (!/^(https?:|mailto:|tel:)/i.test(href)) return setLinkError(true);
    if (editor.state.selection.empty && !state.link) {
      run().insertContent({ type: "text", text: value, marks: [{ type: "link", attrs: { href } }] }).run();
    } else {
      run().extendMarkRange("link").setLink({ href }).run();
    }
    setLinkUrl(null);
  }

  return (
    <>
      {/* One row that scrolls sideways on narrow screens, so the page keeps its space. */}
      <div role="toolbar" aria-label="Formatting" className="flex items-center gap-0.5 overflow-x-auto p-1 [scrollbar-width:none]">
      {button("Undo", Undo2, () => run().undo().run(), undefined, !state.canUndo)}
      {button("Redo", Redo2, () => run().redo().run(), undefined, !state.canRedo)}
      {divider}
      <select
        aria-label="Text style"
        value={state.block}
        onChange={(event) => {
          const level = Number(event.target.value);
          if (level === 0) run().setParagraph().run();
          else run().setHeading({ level: level as 1 | 2 | 3 }).run();
        }}
        className="field !w-auto shrink-0 sm:!min-h-9"
      >
        <option value="0">Normal text</option>
        <option value="1">Heading 1</option>
        <option value="2">Heading 2</option>
        <option value="3">Heading 3</option>
      </select>
      {divider}
      {button("Bold", Bold, () => run().toggleBold().run(), state.bold)}
      {button("Italic", Italic, () => run().toggleItalic().run(), state.italic)}
      {button("Underline", Underline, () => run().toggleUnderline().run(), state.underline)}
      {button("Strikethrough", Strikethrough, () => run().toggleStrike().run(), state.strike)}
      {button("Code", Code, () => run().toggleCode().run(), state.code)}
      {button("Link", LinkIcon, () => {
        setLinkError(false);
        setLinkUrl(linkUrl === null ? (editor.getAttributes("link").href ?? "") : null);
      }, state.link)}
      {divider}
      {button("Bulleted list", List, () => run().toggleBulletList().run(), state.bulletList)}
      {button("Numbered list", ListOrdered, () => run().toggleOrderedList().run(), state.orderedList)}
      {button("Quote", Quote, () => run().toggleBlockquote().run(), state.blockquote)}
      </div>
      {linkUrl !== null && (
        <form
          className="flex flex-wrap items-center gap-2 p-1"
          onSubmit={(event) => {
            event.preventDefault();
            applyLink();
          }}
        >
          <input
            autoFocus
            aria-label="Link address"
            placeholder="https://example.com"
            value={linkUrl}
            onChange={(event) => setLinkUrl(event.target.value)}
            onKeyDown={(event) => event.key === "Escape" && setLinkUrl(null)}
            className="field min-w-0 flex-1 sm:max-w-md"
          />
          <button className="btn">{linkUrl.trim() || !state.link ? "Apply" : "Remove link"}</button>
          {linkError && <span role="alert" className="text-sm text-red-700">Enter a web, email or phone link.</span>}
        </form>
      )}
    </>
  );
}
