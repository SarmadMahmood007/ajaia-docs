import { documentId, readJson, userRoute } from "@/lib/api";
import { parseContent } from "@/lib/content";
import { getDb } from "@/lib/db";
import { deleteDocument, getDocument, updateDocument } from "@/lib/documents";
import { updateInput } from "@/lib/validation";

export const GET = userRoute(async ({ params, user }) => getDocument(await getDb(), documentId(params), user.id));

export const PATCH = userRoute(async ({ request, params, user }) => {
  const { baseRevision, title, content } = await readJson(request, updateInput);
  return updateDocument(await getDb(), documentId(params), user.id, {
    baseRevision,
    title,
    content: content === undefined ? undefined : parseContent(content),
  });
});

export const DELETE = userRoute(async ({ params, user }) => {
  await deleteDocument(await getDb(), documentId(params), user.id);
});
