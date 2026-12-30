"use client";

import { FileText, Globe, LogOut, Plus, Trash2, Upload, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { DeleteDialog } from "./delete-dialog";
import { LocalTime } from "./local-time";
import { api, messageOf } from "@/lib/client";
import { IMPORT_ACCEPT, MAX_IMPORT_BYTES } from "@/lib/import-limits";
import type { DocumentSummary, User } from "@/lib/types";

export function Dashboard({ user, documents }: { user: User; documents: DocumentSummary[] }) {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<"create" | "import" | null>(null);
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState<DocumentSummary | null>(null);

  async function openNew(kind: "create" | "import", request: () => Promise<{ id: string }>) {
    setBusy(kind);
    setError("");
    try {
      router.push(`/documents/${(await request()).id}`);
    } catch (failure) {
      setError(messageOf(failure));
      setBusy(null);
    }
  }

  function upload(file: File) {
    if (file.size > MAX_IMPORT_BYTES) return setError("This file is too large. The limit is 4 MB.");
    const form = new FormData();
    form.set("file", file);
    void openNew("import", () => api("/documents/import", "POST", form));
  }

  async function signOut() {
    try {
      await api("/auth/logout", "POST");
      router.replace("/login");
      router.refresh();
    } catch (failure) {
      setError(messageOf(failure));
    }
  }

  return (
    <>
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-4 py-2 sm:px-6">
          <span className="flex shrink-0 items-center gap-2 font-semibold">
            <FileText size={20} className="text-brand" /> Ajaia Docs
          </span>
          <div className="flex min-w-0 items-center gap-1 text-sm">
            <span title={user.email} className="truncate text-muted">{user.name}</span>
            <button className="icon-btn" onClick={() => void signOut()} aria-label="Sign out" title="Sign out">
              <LogOut size={17} />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-2xl font-semibold tracking-tight">Documents</h1>
          <div className="flex w-full gap-2 sm:w-auto">
            <button className="btn flex-1" disabled={busy !== null} onClick={() => fileInput.current?.click()}>
              <Upload size={16} /> {busy === "import" ? "Importing…" : "Import file"}
            </button>
            <button
              className="btn btn-primary flex-1"
              disabled={busy !== null}
              onClick={() => void openNew("create", () => api("/documents", "POST"))}
            >
              <Plus size={16} /> {busy === "create" ? "Creating…" : "New document"}
            </button>
          </div>
        </div>
        <p className="mt-2 text-xs text-muted sm:text-right">
          Import .txt, .md or .docx, up to 4 MB. Images and table layout are not kept.
        </p>
        <input
          ref={fileInput}
          type="file"
          accept={IMPORT_ACCEPT}
          aria-label="File to import"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) upload(file);
          }}
        />
        {error && <p role="alert" className="alert mt-4">{error}</p>}

        <Section
          title="Owned by you"
          empty="You have no documents yet. Create one or import a file to start."
          documents={documents.filter((document) => document.role === "owner")}
          onDelete={setDeleting}
        />
        <Section
          title="Shared with you"
          empty="Nothing has been shared with you yet."
          documents={documents.filter((document) => document.role !== "owner")}
        />
      </main>

      {deleting && (
        <DeleteDialog
          document={deleting}
          onClose={() => setDeleting(null)}
          onDeleted={() => {
            setDeleting(null);
            router.refresh();
          }}
        />
      )}
    </>
  );
}

function Section({
  title,
  empty,
  documents,
  onDelete,
}: {
  title: string;
  empty: string;
  documents: DocumentSummary[];
  onDelete?: (document: DocumentSummary) => void;
}) {
  return (
    <section className="mt-8">
      <h2 className="mb-2 text-sm font-medium text-muted">
        {title} ({documents.length})
      </h2>
      {documents.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">{empty}</p>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-white">
          {documents.map((document) => (
            <li key={document.id} className="flex items-center gap-1 pr-2 transition-colors hover:bg-canvas">
              <Link href={`/documents/${document.id}`} className="min-w-0 flex-1 py-3 pl-4 -outline-offset-2">
                <span className="block truncate font-medium">{document.title}</span>
                <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                  {!onDelete && <span className="badge">{document.role === "editor" ? "Can edit" : "View only"}</span>}
                  {document.shareCount > 0 && onDelete && (
                    <span className="badge"><Users size={12} /> Shared with {document.shareCount}</span>
                  )}
                  {document.isPublic && onDelete && <span className="badge"><Globe size={12} /> Public link</span>}
                  {!onDelete && <span className="max-w-full truncate">Owned by {document.ownerName}</span>}
                  <span>Edited <LocalTime value={document.updatedAt} /></span>
                </span>
              </Link>
              {onDelete && (
                <button
                  className="icon-btn hover:!text-red-700"
                  aria-label={`Delete ${document.title}`}
                  title="Delete"
                  onClick={() => onDelete(document)}
                >
                  <Trash2 size={16} />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
