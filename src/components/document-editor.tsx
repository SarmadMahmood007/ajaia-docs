"use client";

import { EditorContent, useEditor } from "@tiptap/react";
import { ArrowLeft, Download, History, Printer, Share2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { HistoryDialog } from "./history-dialog";
import { ShareDialog } from "./share-dialog";
import { Toolbar } from "./toolbar";
import { useAutosave, type SaveState } from "./use-autosave";
import { api, ApiError } from "@/lib/client";
import { extensions } from "@/lib/editor-extensions";
import type { DocumentDetail } from "@/lib/types";

const ROLE_LABEL = { editor: "Can edit", viewer: "View only" } as const;

export function DocumentEditor({ initial }: { initial: DocumentDetail }) {
  const router = useRouter();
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
      // Kept out of the undo history, so Undo cannot remove a collaborator's work.
      const { from, to } = editor.state.selection;
      editor
        .chain()
        .setMeta("addToHistory", false)
        .setContent(latest.content, { emitUpdate: false })
        .setTextSelection({ from, to })
        .run();
    };
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [editor, initial.id, isIdle, revision]);

  // The dashboard may have been rendered before the last save, so reload its data on leaving.
  useEffect(
    () => () => {
      if (canEdit) void flush().then(() => router.refresh());
    },
    [canEdit, flush, router],
  );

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
        <div className="mx-auto max-w-5xl px-2 py-1.5 sm:px-4">
          <div className="flex items-center gap-1 sm:gap-2">
            <Link
              href="/"
              aria-label="Back to documents"
              className="icon-btn"
              onClick={async (event) => {
                if (isIdle() || state.status === "blocked") return;
                event.preventDefault();
                if (await flush()) router.push("/"); // If saving fails, stay here and show why.
              }}
            >
              <ArrowLeft size={18} />
            </Link>
            <div className="min-w-0 flex-1">
              {canEdit ? (
                <input
                  aria-label="Document title"
                  value={title}
                  maxLength={200}
                  onChange={(event) => rename(event.target.value)}
                  onBlur={() => setTitle(savedTitle)}
                  onKeyDown={(event) => event.key === "Enter" && editor?.commands.focus()}
                  className="w-full truncate rounded-md px-1.5 py-0.5 text-base font-semibold hover:bg-canvas"
                />
              ) : (
                <h1 className="truncate px-1.5 py-0.5 font-semibold">{title}</h1>
              )}
              <p className="flex items-center gap-2 px-1.5 text-xs text-muted">
                {initial.role !== "owner" && <span className="badge">{ROLE_LABEL[initial.role]}</span>}
                {initial.role !== "owner" && (
                  <span className={`truncate ${canEdit ? "hidden sm:inline" : ""}`}>Owned by {initial.ownerName}</span>
                )}
                {canEdit && <SaveStatus state={state} />}
              </p>
            </div>
            {canEdit && (
              <button
                className="icon-btn"
                aria-label="Version history"
                title="Version history"
                onClick={() => void flush().then(() => setDialog("history"))}
              >
                <History size={18} />
              </button>
            )}
            <button className="icon-btn" aria-label="Print or save as PDF" title="Print or save as PDF" onClick={() => window.print()}>
              <Printer size={18} />
            </button>
            <button
              className="icon-btn"
              aria-label="Download as Markdown"
              title="Download as Markdown"
              onClick={async () => {
                if (await flush()) window.location.assign(`/api/documents/${initial.id}/export`);
              }}
            >
              <Download size={18} />
            </button>
            {initial.role === "owner" && (
              <button className="btn btn-primary max-sm:!size-10 max-sm:!px-0" aria-label="Share" onClick={() => setDialog("share")}>
                <Share2 size={16} /> <span className="max-sm:hidden">Share</span>
              </button>
            )}
          </div>
          {canEdit && editor && <Toolbar editor={editor} />}
        </div>
      </header>

      {(state.status === "error" || state.status === "blocked") && (
        <div role="alert" className="no-print alert mx-4 mt-4 flex max-w-3xl flex-wrap items-center gap-3 md:mx-auto">
          <span className="min-w-52 flex-1">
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

      <main className="min-h-screen bg-white sm:bg-canvas sm:px-4 sm:py-8">
        <article className="paper">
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
  const text = { saved: "Saved", unsaved: "Unsaved", saving: "Saving…", error: "Not saved", blocked: "Not saved" };
  return <span role="status" className="whitespace-nowrap">{text[state.status]}</span>;
}
