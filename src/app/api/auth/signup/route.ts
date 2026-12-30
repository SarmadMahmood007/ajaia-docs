import { publicRoute, readJson } from "@/lib/api";
import { signUp } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { startSession } from "@/lib/session";
import { signUpInput } from "@/lib/validation";

export const POST = publicRoute(async ({ request }) => {
  const user = await signUp(await getDb(), await readJson(request, signUpInput));
  await startSession(user.id);
});
