import { documentId, userRoute } from "@/lib/api";
import { getDb } from "@/lib/db";
import { getDocument } from "@/lib/documents";
import { toMarkdown } from "@/lib/export";

export const GET = userRoute(async ({ params, user }) => {
  const { title, content } = await getDocument(await getDb(), documentId(params), user.id);
  const fileName = `${title.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "-")}.md`;
  return new Response(toMarkdown(content), {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename="document.md"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
    },
  });
});
