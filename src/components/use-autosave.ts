"use client";

import type { JSONContent } from "@tiptap/core";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError, messageOf } from "@/lib/client";

const SAVE_DELAY_MS = 800;

export type SaveState =
  | { status: "saved" | "unsaved" | "saving" }
  | { status: "error" | "blocked"; message: string };

interface Changes {
  title?: string;
  content?: JSONContent;
}

/**
 * Saves edits shortly after typing stops, one request at a time so revisions stay in order.
 * A failed save keeps the edits and can be retried. "blocked" means retrying cannot help
 * (someone else saved first, or access was lost), so saving stops.
 */
export function useAutosave(documentId: string, initialRevision: number) {
  const [state, setState] = useState<SaveState>({ status: "saved" });
  const revision = useRef(initialRevision);
  const pending = useRef<Changes | null>(null);
  const running = useRef<Promise<boolean> | null>(null);
  const blocked = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const drain = useCallback(async (): Promise<boolean> => {
    while (pending.current) {
      const changes = pending.current;
      pending.current = null;
      setState({ status: "saving" });
      try {
        const saved = await api<{ revision: number }>(`/documents/${documentId}`, "PATCH", {
          baseRevision: revision.current,
          ...changes,
        });
        revision.current = saved.revision;
      } catch (failure) {
        pending.current = { ...changes, ...(pending.current ?? {}) };
        blocked.current = failure instanceof ApiError && [401, 403, 404, 409].includes(failure.status);
        setState({ status: blocked.current ? "blocked" : "error", message: messageOf(failure) });
        return false;
      }
    }
    setState({ status: "saved" });
    return true;
  }, [documentId]);

  /** Saves now. Resolves to true once everything is stored. */
  const flush = useCallback((): Promise<boolean> => {
    clearTimeout(timer.current);
    if (blocked.current) return Promise.resolve(false);
    running.current ??= drain().finally(() => {
      running.current = null;
    });
    return running.current;
  }, [drain]);

  const queue = useCallback(
    (changes: Changes) => {
      pending.current = { ...pending.current, ...changes };
      if (blocked.current) return;
      setState({ status: "unsaved" });
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), SAVE_DELAY_MS);
    },
    [flush],
  );

  const isIdle = useCallback(() => !pending.current && !running.current, []);

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (!isIdle()) event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
      // Leaving through an in-app link does not trigger beforeunload, so save here.
      if (pending.current) void flush();
    };
  }, [flush, isIdle]);

  return { state, revision, queue, flush, isIdle };
}
