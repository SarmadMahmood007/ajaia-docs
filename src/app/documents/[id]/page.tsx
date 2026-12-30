import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { z } from "zod";
import { DocumentEditor } from "@/components/document-editor";
import { getDb } from "@/lib/db";
import { getDocument } from "@/lib/documents";
import { AppError } from "@/lib/errors";
import { requirePageUser } from "@/lib/session";

type Props = { params: Promise<{ id: string }> };

const load = cache(async (id: string) => {
  const user = await requirePageUser();
  if (!z.guid().safeParse(id).success) notFound();
  try {
    return await getDocument(await getDb(), id, user.id);
  } catch (error) {
    if (error instanceof AppError && error.status === 404) notFound();
    throw error;
  }
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await load((await params).id)).title };
}

export default async function DocumentPage({ params }: Props) {
  const document = await load((await params).id);
  return <DocumentEditor key={document.id} initial={document} />;
}
