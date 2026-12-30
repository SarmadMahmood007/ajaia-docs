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
    <main className="min-h-screen bg-white pb-12 sm:bg-canvas">
      <header className="mx-auto max-w-3xl px-5 pt-6 pb-4 sm:px-0 sm:pt-10">
        <h1 className="text-lg font-semibold [overflow-wrap:anywhere]">{title}</h1>
        <p className="mt-0.5 text-sm text-muted">Shared by {ownerName} · View only</p>
      </header>
      <article className="paper">
        <ReadOnlyContent content={content} />
      </article>
    </main>
  );
}
