import { NextResponse } from "next/server";
import { z } from "zod";
import { AppError, notFound } from "./errors";
import { getCurrentUser } from "./session";
import type { User } from "./types";

type Context = { params: Promise<Record<string, string>> };
type Handler<A> = (args: { request: Request; params: Record<string, string>; user: A }) => Promise<unknown>;

function errorResponse(error: unknown) {
  if (error instanceof AppError) {
    return NextResponse.json({ error: error.message, code: error.code }, { status: error.status });
  }
  if (error instanceof z.ZodError) {
    return NextResponse.json({ error: error.issues[0]?.message ?? "Invalid input." }, { status: 400 });
  }
  console.error(error);
  return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
}

/** Wraps a route so handlers return plain data and throw for failures. */
export function publicRoute(handler: Handler<null>) {
  return async (request: Request, context: Context) => {
    try {
      const result = await handler({ request, params: await context.params, user: null });
      return result instanceof Response ? result : NextResponse.json(result ?? { ok: true });
    } catch (error) {
      return errorResponse(error);
    }
  };
}

export function userRoute(handler: Handler<User>) {
  return publicRoute(async ({ request, params }) => {
    const user = await getCurrentUser();
    if (!user) throw new AppError(401, "Please sign in again.", "signed_out");
    return handler({ request, params, user });
  });
}

export async function readJson<T>(request: Request, shape: z.ZodType<T>): Promise<T> {
  const body = await request.json().catch(() => {
    throw new AppError(400, "The request body must be valid JSON.");
  });
  return shape.parse(body);
}

/** Malformed ids are treated as missing documents rather than reaching Postgres as a cast error. */
export function documentId(params: Record<string, string>): string {
  if (!z.guid().safeParse(params.id).success) throw notFound();
  return params.id;
}

export function versionId(params: Record<string, string>): string {
  if (!/^\d{1,18}$/.test(params.versionId)) throw new AppError(404, "That version no longer exists.");
  return params.versionId;
}
