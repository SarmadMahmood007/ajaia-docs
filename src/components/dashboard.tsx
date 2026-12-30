"use client";

import { FileText, Globe, LogOut, Plus, Trash2, Upload, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { LocalTime } from "./local-time";
import { api, messageOf } from "@/lib/client";
import { IMPORT_ACCEPT, MAX_IMPORT_BYTES } from "@/lib/import-limits";
import type { DocumentSummary, User } from "@/lib/types";

export function Dashboard({ user, documents }: { user: User; documents: DocumentSummary[] }) {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<"create" | "import" | null>(null);
  const [error, setError] = useState("");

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

  async function remove(document: DocumentSummary) {
    if (!window.confirm(`Delete "${document.title}" for everyone? This cannot be undone.`)) return;
    setError("");
    try {
      await api(`/documents/${document.id}`, "DELETE");
      router.refresh();
    } catch (failure) {
      setError(messageOf(failure));
    }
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
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3">
          <span className="flex items-center gap-2 font-semibold">
            <FileText size={20} className="text-brand" /> Ajaia Docs
          </span>
          <div className="flex items-center gap-3 text-sm">
            <span title={user.email}>{user.name}</span>
            <button className="btn" onClick={() => void signOut()}>
              <LogOut size={15} /> Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-8">
        <div className="flex flex-wrap items-center gap-2">
          <button
            className="btn btn-primary"
            disabled={busy !== null}
            onClick={() => void openNew("create", () => api("/documents", "POST"))}
          >
            <Plus size={16} /> {busy === "create" ? "Creating…" : "New document"}
          </button>
          <button className="btn" disabled={busy !== null} onClick={() => fileInput.current?.click()}>
            <Upload size={16} /> {busy === "import" ? "Importing…" : "Import file"}
          </button>
          <span className="text-xs text-muted">.txt, .md or .docx, up to 4 MB. Images and tables are not kept.</span>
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
        </div>
        {error && <p role="alert" className="alert mt-4">{error}</p>}

        <Section
          title="Owned by you"
          empty="You have no documents yet. Create one or import a file to start."
          documents={documents.filter((document) => document.role === "owner")}
          onDelete={remove}
        />
        <Section
          title="Shared with you"
          empty="Nothing has been shared with you yet."
          documents={documents.filter((document) => document.role !== "owner")}
        />
      </main>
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
  onDelete?: (document: DocumentSummary) => Promise<void>;
}) {
  return (
    <section className="mt-8">
      <h2 className="mb-2 text-sm font-semibold text-muted">
        {title} ({documents.length})
      </h2>
      {documents.length === 0 ? (
        <p className="rounded-lg border border-dashed border-line px-4 py-6 text-sm text-muted">{empty}</p>
      ) : (
        <ul className="divide-y divide-line rounded-lg border border-line bg-white">
          {documents.map((document) => (
            <li key={document.id} className="flex items-center gap-3 px-4 py-3">
              <Link href={`/documents/${document.id}`} className="min-w-0 flex-1 hover:underline">
                <span className="block truncate font-medium">{document.title}</span>
                <span className="block text-xs text-muted">
                  {!onDelete && `Owned by ${document.ownerName} · `}Edited <LocalTime value={document.updatedAt} />
                </span>
              </Link>
              {onDelete ? (
                <>
                  {document.shareCount > 0 && (
                    <span className="badge"><Users size={12} /> Shared with {document.shareCount}</span>
                  )}
                  {document.isPublic && <span className="badge"><Globe size={12} /> Public link</span>}
                  <button
                    className="rounded p-2 text-muted hover:bg-red-50 hover:text-red-700"
                    aria-label={`Delete ${document.title}`}
                    onClick={() => void onDelete(document)}
                  >
                    <Trash2 size={16} />
                  </button>
                </>
              ) : (
                <span className="badge">{document.role === "editor" ? "Can edit" : "View only"}</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
