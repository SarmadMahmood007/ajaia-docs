import { createHash, randomBytes } from "node:crypto";
import type { Database } from "./db";
import { AppError } from "./errors";
import { hashPassword, verifyPassword } from "./passwords";
import type { User } from "./types";

export const SESSION_DAYS = 7;

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function signUp(
  db: Database,
  input: { name: string; email: string; password: string },
): Promise<User> {
  const [user] = await db.query<User>(
    `INSERT INTO users (email, name, password_hash) VALUES ($1, $2, $3)
     ON CONFLICT (email) DO NOTHING RETURNING id, email, name`,
    [input.email, input.name, await hashPassword(input.password)],
  );
  if (!user) throw new AppError(409, "An account with this email already exists.");
  return user;
}

export async function logIn(db: Database, email: string, password: string): Promise<User> {
  const [row] = await db.query<User & { password_hash: string }>(
    "SELECT id, email, name, password_hash FROM users WHERE email = $1",
    [email],
  );
  if (!row || !(await verifyPassword(password, row.password_hash))) {
    throw new AppError(401, "Incorrect email or password.");
  }
  return { id: row.id, email: row.email, name: row.name };
}

/** Returns the raw token for the cookie. Only its hash is stored. */
export async function createSession(db: Database, userId: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await db.query("DELETE FROM sessions WHERE user_id = $1 AND expires_at < now()", [userId]);
  await db.query(
    "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + $3 * interval '1 day')",
    [hashToken(token), userId, SESSION_DAYS],
  );
  return token;
}

export async function getSessionUser(db: Database, token: string): Promise<User | null> {
  const [user] = await db.query<User>(
    `SELECT u.id, u.email, u.name FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [hashToken(token)],
  );
  return user ?? null;
}

export async function deleteSession(db: Database, token: string) {
  await db.query("DELETE FROM sessions WHERE token_hash = $1", [hashToken(token)]);
}
