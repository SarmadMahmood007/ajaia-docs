import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-md px-6 py-24 text-center">
      <h1 className="text-xl font-semibold">Document not found</h1>
      <p className="mt-2 text-sm text-muted">
        It may have been deleted, or it may not be shared with this account.
      </p>
      <Link href="/" className="btn mt-6">Go to your documents</Link>
    </main>
  );
}
