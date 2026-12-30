import { documentId, readJson, userRoute } from "@/lib/api";
import { getDb } from "@/lib/db";
import { setPublicLink } from "@/lib/documents";
import { publicLinkInput } from "@/lib/validation";

export const PUT = userRoute(async ({ request, params, user }) => {
  const { enabled } = await readJson(request, publicLinkInput);
  return { publicToken: await setPublicLink(await getDb(), documentId(params), user.id, enabled) };
});
