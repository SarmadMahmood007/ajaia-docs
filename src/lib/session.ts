import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createSession, deleteSession, getSessionUser, SESSION_DAYS } from "./auth";
import { getDb } from "./db";
import type { User } from "./types";

const COOKIE = "session";

export const getCurrentUser = cache(async (): Promise<User | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  return token ? getSessionUser(await getDb(), token) : null;
});

/** For pages: sends signed-out visitors to the login page. */
export async function requirePageUser(): Promise<User> {
  return (await getCurrentUser()) ?? redirect("/login");
}

export async function startSession(userId: string) {
  const token = await createSession(await getDb(), userId);
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: Boolean(process.env.VERCEL),
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await deleteSession(await getDb(), token);
  jar.delete(COOKIE);
}
