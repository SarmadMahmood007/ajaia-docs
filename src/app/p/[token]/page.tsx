import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { ReadOnlyContent } from "@/components/read-only-content";
import { getDb } from "@/lib/db";
import { getPublicDocument } from "@/lib/documents";

type Props = { params: Promise<{ token: string }> };

const load = cache(async (token: string) => (await getPublicDocument(await getDb(), token)) ?? notFound());

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { title } = await load((await params).token);
  return { title, robots: { index: false, follow: false }, referrer: "no-referrer" };
}

export default async function PublicDocumentPage({ params }: Props) {
  const { title, content, ownerName } = await load((await params).token);
  return (
    <main className="px-4 py-8">
      <header className="mx-auto max-w-3xl pb-4">
        <h1 className="text-lg font-semibold">{title}</h1>
        <p className="text-sm text-muted">Shared by {ownerName} · View only</p>
      </header>
      <article className="paper mx-auto max-w-3xl rounded-lg border border-line bg-white px-6 py-10 shadow-sm sm:px-14">
        <ReadOnlyContent content={content} />
      </article>
    </main>
  );
}
