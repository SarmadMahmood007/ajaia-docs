"use client";

import { useEffect, useState } from "react";
import { Dialog } from "./dialog";
import { api, messageOf } from "@/lib/client";
import type { Share } from "@/lib/types";

interface Sharing {
  shares: Share[];
  publicToken: string | null;
}

export function ShareDialog({ documentId, onClose }: { documentId: string; onClose: () => void }) {
  const [sharing, setSharing] = useState<Sharing | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const base = `/documents/${documentId}`;

  useEffect(() => {
    api<Sharing>(`/documents/${documentId}/shares`).then(setSharing, (failure) => setError(messageOf(failure)));
  }, [documentId]);

  async function change(request: () => Promise<Partial<Sharing>>): Promise<boolean> {
    setBusy(true);
    setError("");
    try {
      const update = await request();
      setSharing((current) => current && { ...current, ...update });
      return true;
    } catch (failure) {
      setError(messageOf(failure));
      return false;
    } finally {
      setBusy(false);
    }
  }

  const link = sharing?.publicToken ? `${window.location.origin}/p/${sharing.publicToken}` : "";

  return (
    <Dialog title="Share document" onClose={onClose}>
      <form
        className="flex flex-wrap gap-2 sm:flex-nowrap"
        onSubmit={async (event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const body = Object.fromEntries(new FormData(form));
          if (await change(() => api(`${base}/shares`, "PUT", body))) form.reset();
        }}
      >
        <input name="email" type="email" required placeholder="Email address" aria-label="Email address" className="field sm:flex-1" />
        <select name="role" aria-label="Access" className="field !w-auto flex-1 sm:flex-none">
          <option value="viewer">Can view</option>
          <option value="editor">Can edit</option>
        </select>
        <button className="btn btn-primary" disabled={busy}>Share</button>
      </form>
      <p className="mt-2 text-xs text-muted">
        They need an account. Demo users: alice@example.com, bob@example.com, carol@example.com.
      </p>
      {error && <p role="alert" className="alert mt-3">{error}</p>}

      <h3 className="mt-5 text-sm font-semibold">People with access</h3>
      {!sharing ? (
        <p className="mt-2 text-sm text-muted">{error ? "Could not load the list." : "Loading…"}</p>
      ) : sharing.shares.length === 0 ? (
        <p className="mt-2 text-sm text-muted">Only you can open this document.</p>
      ) : (
        <ul className="mt-2 divide-y divide-line">
          {sharing.shares.map((share) => (
            <li key={share.userId} className="flex flex-wrap items-center gap-2 py-3">
              <div className="w-full min-w-0 sm:w-auto sm:flex-1">
                <p className="truncate text-sm font-medium">{share.name}</p>
                <p className="truncate text-xs text-muted">{share.email}</p>
              </div>
              <select
                aria-label={`Access for ${share.name}`}
                value={share.role}
                disabled={busy}
                onChange={(event) =>
                  void change(() => api(`${base}/shares`, "PUT", { email: share.email, role: event.target.value }))
                }
                className="field !w-auto flex-1 sm:flex-none"
              >
                <option value="viewer">Can view</option>
                <option value="editor">Can edit</option>
              </select>
              <button
                className="btn"
                disabled={busy}
                aria-label={`Remove ${share.name}`}
                onClick={() => void change(() => api(`${base}/shares/${share.userId}`, "DELETE"))}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}

      {sharing && (
        <div className="mt-5 border-t border-line pt-4">
          <label className="flex items-start gap-3 text-sm">
            <input
              type="checkbox"
              className="mt-0.5 size-5 shrink-0 accent-brand"
              checked={Boolean(sharing.publicToken)}
              disabled={busy}
              onChange={(event) => {
                setCopied(false);
                void change(() => api(`${base}/public-link`, "PUT", { enabled: event.target.checked }));
              }}
            />
            <span>
              <span className="font-semibold">Public link</span>
              <span className="block text-xs text-muted">
                Anyone with the link can view, without an account. Turning it off permanently disables the current link.
              </span>
            </span>
          </label>
          {link && (
            <div className="mt-3 flex gap-2">
              <input readOnly value={link} aria-label="Public link" className="field" onFocus={(event) => event.target.select()} />
              <button
                className="btn"
                onClick={() =>
                  navigator.clipboard.writeText(link).then(
                    () => setCopied(true),
                    () => setError("Could not copy. Select the link and copy it yourself."),
                  )
                }
              >
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
          )}
        </div>
      )}
    </Dialog>
  );
}
