import { userRoute } from "@/lib/api";
import { EMPTY_CONTENT } from "@/lib/content";
import { getDb } from "@/lib/db";
import { createDocument, listDocuments } from "@/lib/documents";

export const GET = userRoute(async ({ user }) => ({ documents: await listDocuments(await getDb(), user.id) }));

export const POST = userRoute(async ({ user }) => ({
  id: await createDocument(await getDb(), user.id, { title: "Untitled document", content: EMPTY_CONTENT }),
}));
