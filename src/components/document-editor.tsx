"use client";

import { EditorContent, useEditor } from "@tiptap/react";
import { ArrowLeft, Download, History, Printer, Share2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { HistoryDialog } from "./history-dialog";
import { ShareDialog } from "./share-dialog";
import { Toolbar } from "./toolbar";
import { useAutosave, type SaveState } from "./use-autosave";
import { api, ApiError } from "@/lib/client";
import { extensions } from "@/lib/editor-extensions";
import type { DocumentDetail } from "@/lib/types";

const ROLE_LABEL = { owner: "Owner", editor: "Can edit", viewer: "View only" } as const;

export function DocumentEditor({ initial }: { initial: DocumentDetail }) {
  const canEdit = initial.role !== "viewer";
  const [title, setTitle] = useState(initial.title);
  const [savedTitle, setSavedTitle] = useState(initial.title);
  const [dialog, setDialog] = useState<"share" | "history" | null>(null);
  const { state, revision, queue, flush, isIdle } = useAutosave(initial.id, initial.revision);

  const editor = useEditor({
    extensions,
    content: initial.content,
    editable: canEdit,
    immediatelyRender: false,
    editorProps: { attributes: { "aria-label": "Document content", class: "min-h-[60vh]" } },
    onUpdate: ({ editor }) => queue({ content: editor.getJSON() }),
  });

  // Pick up a collaborator's changes on returning to the tab, unless there are local edits.
  useEffect(() => {
    if (!editor) return;
    const refresh = async () => {
      if (!isIdle()) return;
      const latest = await api<DocumentDetail>(`/documents/${initial.id}`).catch(() => null);
      if (!latest || latest.revision <= revision.current || !isIdle()) return;
      revision.current = latest.revision;
      setTitle(latest.title);
      setSavedTitle(latest.title);
      editor.commands.setContent(latest.content, { emitUpdate: false });
    };
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [editor, initial.id, isIdle, revision]);

  function rename(value: string) {
    setTitle(value);
    if (!value.trim()) return; // An empty title is reverted on blur.
    setSavedTitle(value.trim());
    queue({ title: value.trim() });
  }

  async function restore(versionId: string) {
    if (!(await flush())) throw new ApiError(409, "Your latest changes are not saved, so nothing was restored.");
    await api(`/documents/${initial.id}/versions/${versionId}`, "POST", { baseRevision: revision.current });
    window.location.reload();
  }

  return (
    <>
      <header className="no-print sticky top-0 z-10 border-b border-line bg-white">
        <div className="mx-auto max-w-5xl px-4 py-2">
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/" aria-label="Back to documents" className="rounded p-2 hover:bg-canvas">
              <ArrowLeft size={18} />
            </Link>
            <div className="min-w-48 flex-1">
              {canEdit ? (
                <input
                  aria-label="Document title"
                  value={title}
                  maxLength={200}
                  onChange={(event) => rename(event.target.value)}
                  onBlur={() => setTitle(savedTitle)}
                  onKeyDown={(event) => event.key === "Enter" && editor?.commands.focus()}
                  className="w-full truncate rounded border border-transparent px-2 py-1 font-semibold hover:border-line"
                />
              ) : (
                <h1 className="truncate px-2 py-1 font-semibold">{title}</h1>
              )}
              <p className="flex items-center gap-2 px-2 text-xs text-muted">
                <span className="badge">{ROLE_LABEL[initial.role]}</span>
                {initial.role !== "owner" && <span>Owned by {initial.ownerName}</span>}
                {canEdit && <SaveStatus state={state} />}
              </p>
            </div>
            {canEdit && (
              <button className="btn" onClick={() => void flush().then(() => setDialog("history"))}>
                <History size={15} /> History
              </button>
            )}
            <button className="btn" onClick={() => window.print()}>
              <Printer size={15} /> Print / PDF
            </button>
            <button
              className="btn"
              onClick={async () => {
                if (await flush()) window.location.assign(`/api/documents/${initial.id}/export`);
              }}
            >
              <Download size={15} /> Markdown
            </button>
            {initial.role === "owner" && (
              <button className="btn btn-primary" onClick={() => setDialog("share")}>
                <Share2 size={15} /> Share
              </button>
            )}
          </div>
          {canEdit && editor && <div className="mt-2"><Toolbar editor={editor} /></div>}
        </div>
      </header>

      {(state.status === "error" || state.status === "blocked") && (
        <div role="alert" className="no-print alert mx-auto mt-4 flex max-w-3xl flex-wrap items-center gap-3">
          <span className="flex-1">
            <strong>Not saved.</strong> {state.message}
            {state.status === "blocked" && " Copy any text you want to keep before reloading."}
          </span>
          {state.status === "error" ? (
            <button className="btn" onClick={() => void flush()}>Try again</button>
          ) : (
            <button className="btn" onClick={() => window.location.reload()}>Reload</button>
          )}
        </div>
      )}

      <main className="px-4 py-6">
        <article className="paper mx-auto max-w-3xl rounded-lg border border-line bg-white px-6 py-10 shadow-sm sm:px-14">
          <EditorContent editor={editor} />
        </article>
      </main>

      {dialog === "share" && <ShareDialog documentId={initial.id} onClose={() => setDialog(null)} />}
      {dialog === "history" && (
        <HistoryDialog documentId={initial.id} onRestore={restore} onClose={() => setDialog(null)} />
      )}
    </>
  );
}

function SaveStatus({ state }: { state: SaveState }) {
  const text = { saved: "All changes saved", unsaved: "Unsaved changes", saving: "Saving…", error: "Not saved", blocked: "Not saved" };
  return <span role="status">{text[state.status]}</span>;
}
