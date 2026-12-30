import { publicRoute, readJson } from "@/lib/api";
import { logIn } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { startSession } from "@/lib/session";
import { loginInput } from "@/lib/validation";

export const POST = publicRoute(async ({ request }) => {
  const { email, password } = await readJson(request, loginInput);
  const user = await logIn(await getDb(), email, password);
  await startSession(user.id);
});
