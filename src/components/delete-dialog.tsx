"use client";

import { useState } from "react";
import { Dialog } from "./dialog";
import { api, messageOf } from "@/lib/client";
import type { DocumentSummary } from "@/lib/types";

export function DeleteDialog({
  document,
  onDeleted,
  onClose,
}: {
  document: DocumentSummary;
  onDeleted: () => void;
  onClose: () => void;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function remove() {
    setBusy(true);
    setError("");
    try {
      await api(`/documents/${document.id}`, "DELETE");
      onDeleted();
    } catch (failure) {
      setError(messageOf(failure));
      setBusy(false);
    }
  }

  return (
    <Dialog title="Delete document?" onClose={onClose}>
      <p className="text-sm text-muted [overflow-wrap:anywhere]">
        <strong className="text-ink">{document.title}</strong> will be deleted for everyone, including its history.
        This cannot be undone.
      </p>
      {error && <p role="alert" className="alert mt-3">{error}</p>}
      <div className="mt-5 flex justify-end gap-2">
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-danger" disabled={busy} onClick={() => void remove()}>
          {busy ? "Deleting…" : "Delete"}
        </button>
      </div>
    </Dialog>
  );
}
