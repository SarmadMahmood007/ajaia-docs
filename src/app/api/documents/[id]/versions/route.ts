import { documentId, userRoute } from "@/lib/api";
import { getDb } from "@/lib/db";
import { listVersions } from "@/lib/documents";

export const GET = userRoute(async ({ params, user }) => ({
  versions: await listVersions(await getDb(), documentId(params), user.id),
}));
