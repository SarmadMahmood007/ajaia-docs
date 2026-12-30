import { z } from "zod";
import { documentId, userRoute } from "@/lib/api";
import { getDb } from "@/lib/db";
import { getSharing, removeShare } from "@/lib/documents";
import { AppError } from "@/lib/errors";

export const DELETE = userRoute(async ({ params, user }) => {
  if (!z.guid().safeParse(params.userId).success) throw new AppError(404, "That person does not have access.");
  const db = await getDb();
  const id = documentId(params);
  await removeShare(db, id, user.id, params.userId);
  return getSharing(db, id, user.id);
});
