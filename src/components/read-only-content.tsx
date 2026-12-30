"use client";

import { EditorContent, useEditor, type JSONContent } from "@tiptap/react";
import { extensions } from "@/lib/editor-extensions";

export function ReadOnlyContent({ content }: { content: JSONContent }) {
  const editor = useEditor({ extensions, content, editable: false, immediatelyRender: false }, [content]);
  return <EditorContent editor={editor} />;
}
