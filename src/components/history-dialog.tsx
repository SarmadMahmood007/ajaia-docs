"use client";

import { useEffect, useState } from "react";
import { Dialog } from "./dialog";
import { LocalTime } from "./local-time";
import { ReadOnlyContent } from "./read-only-content";
import { api, messageOf } from "@/lib/client";
import type { VersionDetail, VersionSummary } from "@/lib/types";

export function HistoryDialog({
  documentId,
  onRestore,
  onClose,
}: {
  documentId: string;
  onRestore: (versionId: string) => Promise<void>;
  onClose: () => void;
}) {
  const [versions, setVersions] = useState<VersionSummary[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [preview, setPreview] = useState<VersionDetail | null>(null);
  const [error, setError] = useState("");
  const [restoring, setRestoring] = useState(false);

  useEffect(() => {
    api<{ versions: VersionSummary[] }>(`/documents/${documentId}/versions`).then(
      ({ versions }) => {
        setVersions(versions);
        setSelectedId(versions[0]?.id ?? null);
      },
      (failure) => setError(messageOf(failure)),
    );
  }, [documentId]);

  useEffect(() => {
    if (!selectedId) return;
    let current = true; // Ignore a slow response for a version that is no longer selected.
    api<VersionDetail>(`/documents/${documentId}/versions/${selectedId}`).then(
      (version) => current && setPreview(version),
      (failure) => current && setError(messageOf(failure)),
    );
    return () => {
      current = false;
    };
  }, [documentId, selectedId]);

  const shown = preview?.id === selectedId ? preview : null;
  const isCurrent = selectedId === versions?.[0]?.id;

  return (
    <Dialog title="Version history" wide onClose={onClose}>
      {error && <p role="alert" className="alert mb-3">{error}</p>}
      {!versions ? (
        !error && <p className="text-sm text-muted">Loading…</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-[14rem_1fr]">
          <ul className="max-h-36 space-y-1 overflow-y-auto md:max-h-[60vh]">
            {versions.map((version, index) => (
              <li key={version.id}>
                <button
                  aria-pressed={version.id === selectedId}
                  onClick={() => setSelectedId(version.id)}
                  className={`w-full rounded-lg px-3 py-2 text-left text-sm -outline-offset-2 ${version.id === selectedId ? "bg-brand-soft" : "hover:bg-canvas"}`}
                >
                  <span className="block font-medium"><LocalTime value={version.updatedAt} /></span>
                  <span className="block text-xs text-muted">
                    {version.authorName ?? "Deleted user"}{index === 0 && " · Current version"}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <div className="min-w-0">
            <div className="max-h-[45vh] overflow-y-auto rounded-lg border border-line p-4 sm:p-6 md:max-h-[55vh]">
              {shown ? (
                <>
                  <p className="mb-4 border-b border-line pb-2 text-sm font-semibold [overflow-wrap:anywhere]">{shown.title}</p>
                  <ReadOnlyContent content={shown.content} />
                </>
              ) : (
                <p className="text-sm text-muted">Loading…</p>
              )}
            </div>
            {!isCurrent && (
              <button
                className="btn btn-primary mt-3 w-full sm:w-auto"
                disabled={!shown || restoring}
                onClick={async () => {
                  setRestoring(true);
                  setError("");
                  try {
                    await onRestore(selectedId!);
                  } catch (failure) {
                    setError(messageOf(failure));
                    setRestoring(false);
                  }
                }}
              >
                {restoring ? "Restoring…" : "Restore this version"}
              </button>
            )}
          </div>
        </div>
      )}
    </Dialog>
  );
}
