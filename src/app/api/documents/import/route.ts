import { userRoute } from "@/lib/api";
import { getDb } from "@/lib/db";
import { createDocument } from "@/lib/documents";
import { AppError } from "@/lib/errors";
import { importFile } from "@/lib/import";

export const POST = userRoute(async ({ request, user }) => {
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) throw new AppError(400, "Choose a file to upload.");
  return { id: await createDocument(await getDb(), user.id, await importFile(file)) };
});
