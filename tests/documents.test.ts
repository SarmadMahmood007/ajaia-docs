import type { JSONContent } from "@tiptap/core";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createSession, deleteSession, getSessionUser, logIn, signUp } from "@/lib/auth";
import { createEmbedded, setupDatabase, type Database } from "@/lib/db";
import { DEMO_PASSWORD } from "@/lib/demo-users";
import * as docs from "@/lib/documents";

const body = (text: string): JSONContent => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text, marks: [{ type: "bold" }] }] }],
});

let db: Database;
let alice: string, bob: string, carol: string, id: string;

// Starting Postgres is slow, so the file shares one instance and each test starts from fresh data.
beforeAll(async () => {
  db = await createEmbedded();
});

beforeEach(async () => {
  await db.exec("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  await setupDatabase(db);
  const users = await db.query<{ id: string }>("SELECT id FROM users ORDER BY email");
  [alice, bob, carol] = users.map((user) => user.id);
  id = await docs.createDocument(db, alice, { title: "Plan", content: body("v1") });
});

describe("access control", () => {
  it("hides a document from people it is not shared with", async () => {
    await expect(docs.getDocument(db, id, bob)).rejects.toMatchObject({ status: 404 });
    await expect(docs.updateDocument(db, id, bob, { baseRevision: 1, title: "x" })).rejects.toMatchObject({ status: 404 });
    expect((await docs.listDocuments(db, bob)).map((doc) => doc.id)).not.toContain(id);
  });

  it("lets a viewer read but not edit, delete, share or see history", async () => {
    await docs.shareDocument(db, id, alice, { email: "bob@example.com", role: "viewer" });
    expect(await docs.getDocument(db, id, bob)).toMatchObject({ title: "Plan", role: "viewer", ownerName: "Alice Morgan" });
    for (const attempt of [
      docs.updateDocument(db, id, bob, { baseRevision: 1, title: "x" }),
      docs.deleteDocument(db, id, bob),
      docs.shareDocument(db, id, bob, { email: "carol@example.com", role: "editor" }),
      docs.setPublicLink(db, id, bob, true),
      docs.listVersions(db, id, bob),
    ]) {
      await expect(attempt).rejects.toMatchObject({ status: 403 });
    }
  });

  it("lets an editor edit but not manage the document", async () => {
    await docs.shareDocument(db, id, alice, { email: "bob@example.com", role: "editor" });
    await docs.updateDocument(db, id, bob, { baseRevision: 1, content: body("from Bob") });
    expect((await docs.getDocument(db, id, alice)).content).toEqual(body("from Bob"));
    await expect(docs.deleteDocument(db, id, bob)).rejects.toMatchObject({ status: 403 });
    await expect(docs.getSharing(db, id, bob)).rejects.toMatchObject({ status: 403 });
  });

  it("changes and removes access", async () => {
    await docs.shareDocument(db, id, alice, { email: "bob@example.com", role: "editor" });
    await docs.shareDocument(db, id, alice, { email: "bob@example.com", role: "viewer" });
    expect((await docs.getSharing(db, id, alice)).shares).toMatchObject([{ email: "bob@example.com", role: "viewer" }]);
    await docs.removeShare(db, id, alice, bob);
    await expect(docs.getDocument(db, id, bob)).rejects.toMatchObject({ status: 404 });
  });

  it("rejects sharing with an unknown email or with yourself", async () => {
    await expect(docs.shareDocument(db, id, alice, { email: "no@example.com", role: "viewer" })).rejects.toMatchObject({ status: 404 });
    await expect(docs.shareDocument(db, id, alice, { email: "alice@example.com", role: "viewer" })).rejects.toMatchObject({ status: 400 });
  });

  it("marks owned and shared documents differently in the list", async () => {
    const list = await docs.listDocuments(db, carol);
    expect(list).toMatchObject([{ title: "Product launch plan", role: "viewer", ownerName: "Alice Morgan" }]);
    expect((await docs.listDocuments(db, alice)).every((doc) => doc.role === "owner")).toBe(true);
  });
});

describe("public link", () => {
  it("works while enabled and never again after being turned off", async () => {
    const token = (await docs.setPublicLink(db, id, alice, true))!;
    expect(await docs.setPublicLink(db, id, alice, true)).toBe(token);
    expect(await docs.getPublicDocument(db, token)).toMatchObject({ title: "Plan" });
    expect(await docs.setPublicLink(db, id, alice, false)).toBeNull();
    expect(await docs.getPublicDocument(db, token)).toBeNull();
    expect(await docs.setPublicLink(db, id, alice, true)).not.toBe(token);
  });
});

describe("saving and history", () => {
  it("rejects a stale save instead of overwriting newer work", async () => {
    await docs.updateDocument(db, id, alice, { baseRevision: 1, content: body("newer") });
    await expect(docs.updateDocument(db, id, alice, { baseRevision: 1, content: body("stale") })).rejects.toMatchObject({
      status: 409,
      code: "conflict",
    });
    expect((await docs.getDocument(db, id, alice)).content).toEqual(body("newer"));
  });

  it("groups quick saves by one author and separates authors", async () => {
    await docs.shareDocument(db, id, alice, { email: "bob@example.com", role: "editor" });
    await docs.updateDocument(db, id, alice, { baseRevision: 1, content: body("a") });
    await docs.updateDocument(db, id, alice, { baseRevision: 2, content: body("b") });
    await docs.updateDocument(db, id, bob, { baseRevision: 3, content: body("c") });
    const versions = await docs.listVersions(db, id, alice);
    expect(versions.map((version) => version.authorName)).toEqual(["Bob Chen", "Alice Morgan", "Alice Morgan"]);
    expect((await docs.getVersion(db, id, alice, versions[1].id)).content).toEqual(body("b"));
  });

  it("restores an old version and keeps the replaced one", async () => {
    await docs.updateDocument(db, id, alice, { baseRevision: 1, title: "Changed", content: body("v2") });
    const [latest, original] = await docs.listVersions(db, id, alice);
    await docs.restoreVersion(db, id, alice, original.id, 2);
    expect(await docs.getDocument(db, id, alice)).toMatchObject({ title: "Plan", content: body("v1"), revision: 3 });
    expect((await docs.getVersion(db, id, alice, latest.id)).content).toEqual(body("v2"));
    expect(await docs.listVersions(db, id, alice)).toHaveLength(3);
  });

  it("does not return a version through a different document", async () => {
    const other = await docs.createDocument(db, bob, { title: "Private", content: body("secret") });
    const [version] = await docs.listVersions(db, other, bob);
    await expect(docs.getVersion(db, id, alice, version.id)).rejects.toMatchObject({ status: 404 });
  });
});

describe("accounts", () => {
  it("signs up, signs in and ends sessions", async () => {
    const user = await signUp(db, { name: "Dana", email: "dana@example.com", password: "password1" });
    await expect(signUp(db, { name: "Dana", email: "dana@example.com", password: "password1" })).rejects.toMatchObject({ status: 409 });
    await expect(logIn(db, "dana@example.com", "wrong")).rejects.toMatchObject({ status: 401 });
    expect(await logIn(db, "dana@example.com", "password1")).toEqual(user);
    const token = await createSession(db, user.id);
    expect(await getSessionUser(db, token)).toEqual(user);
    await deleteSession(db, token);
    expect(await getSessionUser(db, token)).toBeNull();
  });

  it("ignores expired sessions, and seeding twice is harmless", async () => {
    const user = await logIn(db, "alice@example.com", DEMO_PASSWORD);
    const token = await createSession(db, user.id);
    await db.query("UPDATE sessions SET expires_at = now() - interval '1 second'");
    expect(await getSessionUser(db, token)).toBeNull();
    await setupDatabase(db);
    expect(await db.query("SELECT 1 FROM users")).toHaveLength(3);
  });
});
