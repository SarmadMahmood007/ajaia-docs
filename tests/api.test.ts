import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createEmbedded, setupDatabase, type Database } from "@/lib/db";

// Route handlers read cookies through Next.js, so a simple in-memory jar stands in for the browser.
const jar = vi.hoisted(() => new Map<string, string>());
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
    set: (name: string, value: string) => void jar.set(name, value),
    delete: (name: string) => void jar.delete(name),
  }),
}));

import { POST as login } from "@/app/api/auth/login/route";
import { POST as logout } from "@/app/api/auth/logout/route";
import { POST as signup } from "@/app/api/auth/signup/route";
import { DELETE, GET as read, PATCH } from "@/app/api/documents/[id]/route";
import { GET as exportFile } from "@/app/api/documents/[id]/export/route";
import { PUT as publicLink } from "@/app/api/documents/[id]/public-link/route";
import { DELETE as unshare } from "@/app/api/documents/[id]/shares/[userId]/route";
import { PUT as share } from "@/app/api/documents/[id]/shares/route";
import { GET as readVersion, POST as restore } from "@/app/api/documents/[id]/versions/[versionId]/route";
import { GET as versions } from "@/app/api/documents/[id]/versions/route";
import { POST as importRoute } from "@/app/api/documents/import/route";
import { GET as list, POST as create } from "@/app/api/documents/route";

type Route = (request: Request, context: { params: Promise<Record<string, string>> }) => Promise<Response>;

async function call(route: Route, body?: unknown, params: Record<string, string> = {}) {
  const raw = body instanceof FormData || typeof body === "string";
  const response = await route(
    new Request("http://test.local/api", {
      method: body === undefined ? "GET" : "POST",
      body: body === undefined ? undefined : raw ? (body as BodyInit) : JSON.stringify(body),
    }),
    { params: Promise.resolve(params) },
  );
  const text = await response.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {}
  return { status: response.status, headers: response.headers, text, data };
}

const signInAs = (name: string) => call(login, { email: `${name}@example.com`, password: "demo1234" });
const text = (value: string) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: value }] }] });
const upload = (name: string, content: BlobPart) => {
  const form = new FormData();
  form.set("file", new File([content], name));
  return form;
};

let db: Database;
let id: string;

beforeAll(async () => {
  db = await createEmbedded();
  (globalThis as { __db?: unknown }).__db = Promise.resolve(db);
});

beforeEach(async () => {
  jar.clear();
  await db.exec("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  await setupDatabase(db);
  await signInAs("alice");
  id = (await call(create, {})).data.id;
});

describe("authentication", () => {
  it("requires sign-in for every document route", async () => {
    jar.clear();
    const params = { id, userId: id, versionId: "1" };
    for (const route of [list, create, read, PATCH, DELETE, share, unshare, publicLink, versions, readVersion, restore, exportFile, importRoute]) {
      expect((await call(route, {}, params)).status).toBe(401);
    }
  });

  it("rejects wrong passwords, forged cookies and use after sign-out", async () => {
    expect((await call(login, { email: "alice@example.com", password: "nope" })).status).toBe(401);
    const token = jar.get("session")!;
    await call(logout, {});
    jar.set("session", token);
    expect((await call(list)).status).toBe(401);
    jar.set("session", "forged");
    expect((await call(list)).status).toBe(401);
  });

  it("ignores letter case and spaces in emails", async () => {
    expect((await call(login, { email: "  ALICE@Example.com ", password: "demo1234" })).status).toBe(200);
    expect((await call(signup, { name: "A", email: "Alice@EXAMPLE.com", password: "password1" })).status).toBe(409);
  });

  it.each([
    [{ name: " ", email: "x@example.com", password: "password1" }],
    [{ name: "X", email: "not-an-email", password: "password1" }],
    [{ name: "X", email: "x@example.com", password: "short" }],
    [{ name: "X\u0000", email: "x@example.com", password: "password1" }],
    [{}],
    ["not json"],
  ])("rejects invalid sign-up %#", async (body) => {
    const result = await call(signup, body);
    expect(result.status).toBe(400);
    expect(result.data.error).toBeTruthy();
  });
});

describe("documents", () => {
  it("treats malformed ids as missing", async () => {
    expect((await call(read, undefined, { id: "not-a-uuid" })).status).toBe(404);
    expect((await call(readVersion, undefined, { id, versionId: "1; DROP TABLE users" })).status).toBe(404);
  });

  it.each([
    [{ baseRevision: 1 }],
    [{ baseRevision: 0, title: "x" }],
    [{ title: "x" }],
    [{ baseRevision: 1, title: "   " }],
    [{ baseRevision: 1, title: "x".repeat(201) }],
    [{ baseRevision: 1, content: null }],
    [{ baseRevision: 1, content: { type: "doc", content: [{ type: "iframe" }] } }],
    ["not json"],
  ])("rejects invalid updates %#", async (body) => {
    expect((await call(PATCH, body, { id })).status).toBe(400);
  });

  it("saves emoji, right-to-left text and quotes unchanged", async () => {
    const value = `👩‍👩‍👧 مرحبا "quotes" '; DROP TABLE documents; -- <b>`;
    expect((await call(PATCH, { baseRevision: 1, title: value, content: text(value) }, { id })).status).toBe(200);
    expect((await call(read, undefined, { id })).data).toMatchObject({ title: value, content: text(value) });
  });

  it("saves text containing characters Postgres cannot store", async () => {
    const result = await call(PATCH, { baseRevision: 1, title: "a\u0000b\ud800", content: text("a\u0000b\ud800c") }, { id });
    expect(result.status).toBe(200);
  });

  it("rejects content over the size limit", async () => {
    expect((await call(PATCH, { baseRevision: 1, content: text("x".repeat(1_000_001)) }, { id })).status).toBe(413);
  });

  it("lets only one of two simultaneous saves win", async () => {
    const results = await Promise.all(["a", "b"].map((title) => call(PATCH, { baseRevision: 1, title }, { id })));
    expect(results.map((result) => result.status).sort()).toEqual([200, 409]);
  });

  it("removes shares and versions with the document", async () => {
    await call(share, { email: "bob@example.com", role: "viewer" }, { id });
    expect((await call(DELETE, {}, { id })).status).toBe(200);
    expect(await db.query("SELECT 1 FROM document_versions WHERE document_id = $1", [id])).toHaveLength(0);
    expect((await call(read, undefined, { id })).status).toBe(404);
  });
});

describe("sharing", () => {
  it.each([[{ email: "bob@example.com", role: "owner" }], [{ email: "bad", role: "viewer" }], [{}]])(
    "rejects invalid input %#",
    async (body) => expect((await call(share, body, { id })).status).toBe(400),
  );

  it("applies a downgrade and a removal immediately", async () => {
    const shared = await call(share, { email: "BOB@example.com", role: "editor" }, { id });
    const bob = shared.data.shares[0].userId;
    const actAs = async (who: string, action: () => ReturnType<typeof call>) => {
      await signInAs(who);
      return (await action()).status;
    };
    const edit = (baseRevision: number) => () => call(PATCH, { baseRevision, title: "Bob" }, { id });
    expect(await actAs("bob", edit(1))).toBe(200);
    expect(await actAs("alice", () => call(share, { email: "bob@example.com", role: "viewer" }, { id }))).toBe(200);
    expect(await actAs("bob", edit(2))).toBe(403);
    expect(await actAs("alice", () => call(unshare, {}, { id, userId: bob }))).toBe(200);
    expect(await actAs("bob", edit(2))).toBe(404);
  });
});

describe("files", () => {
  it("imports an upload as a new owned document", async () => {
    const { status, data } = await call(importRoute, upload("Plan.MD", "# Hi"));
    expect(status).toBe(200);
    expect((await call(read, undefined, { id: data.id })).data).toMatchObject({ title: "Plan", role: "owner" });
  });

  it("rejects a request without a file", async () => {
    expect((await call(importRoute, new FormData())).status).toBe(400);
    expect((await call(importRoute, "not a form")).status).toBe(400);
  });

  it("exports with a safe file name", async () => {
    await call(PATCH, { baseRevision: 1, title: 'Résumé "a/b"\r\n😀', content: text("hi") }, { id });
    const result = await call(exportFile, undefined, { id });
    expect(result.text).toBe("hi\n");
    expect(decodeURIComponent(result.headers.get("content-disposition")!)).toContain("Résumé -a-b---😀.md");
  });
});
