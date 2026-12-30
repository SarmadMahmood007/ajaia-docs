import { documentId, readJson, userRoute } from "@/lib/api";
import { getDb } from "@/lib/db";
import { getSharing, shareDocument } from "@/lib/documents";
import { shareInput } from "@/lib/validation";

export const GET = userRoute(async ({ params, user }) => getSharing(await getDb(), documentId(params), user.id));

/** Adds a person, or updates their role if they already have access. */
export const PUT = userRoute(async ({ request, params, user }) => {
  const db = await getDb();
  const id = documentId(params);
  await shareDocument(db, id, user.id, await readJson(request, shareInput));
  return getSharing(db, id, user.id);
});
