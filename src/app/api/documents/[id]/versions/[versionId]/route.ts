import { documentId, readJson, userRoute, versionId } from "@/lib/api";
import { getDb } from "@/lib/db";
import { getVersion, restoreVersion } from "@/lib/documents";
import { restoreInput } from "@/lib/validation";

export const GET = userRoute(async ({ params, user }) =>
  getVersion(await getDb(), documentId(params), user.id, versionId(params)),
);

/** Restores this version as the current document. */
export const POST = userRoute(async ({ request, params, user }) => {
  const { baseRevision } = await readJson(request, restoreInput);
  await restoreVersion(await getDb(), documentId(params), user.id, versionId(params), baseRevision);
});
