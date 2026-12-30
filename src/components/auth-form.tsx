"use client";

import { FileText } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, messageOf } from "@/lib/client";
import { DEMO_PASSWORD, DEMO_USERS } from "@/lib/demo-users";

export function AuthForm() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const signingUp = mode === "signup";

  async function submit(path: string, body: unknown) {
    setBusy(true);
    setError("");
    try {
      await api(path, "POST", body);
      router.replace("/");
      router.refresh();
    } catch (failure) {
      setError(messageOf(failure));
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-sm px-6 py-16">
      <div className="mb-8 flex items-center gap-2 text-xl font-semibold">
        <FileText className="text-brand" /> Ajaia Docs
      </div>

      <h1 className="text-lg font-semibold">{signingUp ? "Create an account" : "Sign in"}</h1>
      <form
        className="mt-4 space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          void submit(`/auth/${mode}`, Object.fromEntries(new FormData(event.currentTarget)));
        }}
      >
        {signingUp && (
          <label className="block text-sm font-medium">
            Name
            <input name="name" required maxLength={100} autoComplete="name" className="field mt-1" />
          </label>
        )}
        <label className="block text-sm font-medium">
          Email
          <input name="email" type="email" required autoComplete="email" className="field mt-1" />
        </label>
        <label className="block text-sm font-medium">
          Password
          <input
            name="password"
            type="password"
            required
            minLength={signingUp ? 8 : undefined}
            autoComplete={signingUp ? "new-password" : "current-password"}
            className="field mt-1"
          />
          {signingUp && <span className="mt-1 block text-xs font-normal text-muted">At least 8 characters</span>}
        </label>
        {error && <p role="alert" className="alert">{error}</p>}
        <button className="btn btn-primary w-full" disabled={busy}>
          {signingUp ? "Create account" : "Sign in"}
        </button>
      </form>
      <button
        className="mt-3 text-sm text-brand underline"
        onClick={() => {
          setMode(signingUp ? "login" : "signup");
          setError("");
        }}
      >
        {signingUp ? "I already have an account" : "Create a new account"}
      </button>

      <section className="mt-8 border-t border-line pt-6">
        <h2 className="text-sm font-semibold">Try a demo account</h2>
        <p className="mt-1 text-xs text-muted">Sign in as different people to see how sharing works.</p>
        <div className="mt-3 space-y-2">
          {DEMO_USERS.map((user) => (
            <button
              key={user.email}
              className="btn w-full !justify-between"
              disabled={busy}
              onClick={() => void submit("/auth/login", { email: user.email, password: DEMO_PASSWORD })}
            >
              {user.name} <span className="text-xs font-normal text-muted">{user.email}</span>
            </button>
          ))}
        </div>
      </section>
    </main>
  );
}
