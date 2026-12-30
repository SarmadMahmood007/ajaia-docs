"use client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto max-w-md px-6 py-24 text-center">
      <h1 className="text-xl font-semibold">Something went wrong</h1>
      <p className="mt-2 text-sm text-muted">The page could not be loaded. Your saved documents are not affected.</p>
      <button className="btn mt-6" onClick={reset}>Try again</button>
    </main>
  );
}
