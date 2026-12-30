import type { JSONContent } from "@tiptap/core";
import type { Database } from "./db";
import { DEMO_PASSWORD, DEMO_USERS } from "./demo-users";
import { hashPassword } from "./passwords";

const text = (value: string, ...marks: string[]): JSONContent => ({
  type: "text",
  text: value,
  ...(marks.length ? { marks: marks.map((type) => ({ type })) } : {}),
});
const paragraph = (...content: JSONContent[]): JSONContent => ({ type: "paragraph", content });
const heading = (level: number, value: string): JSONContent => ({
  type: "heading",
  attrs: { level },
  content: [text(value)],
});
const list = (type: "bulletList" | "orderedList", items: string[]): JSONContent => ({
  type,
  content: items.map((item) => ({ type: "listItem", content: [paragraph(text(item))] })),
});

const WELCOME: JSONContent = {
  type: "doc",
  content: [
    heading(1, "Product launch plan"),
    paragraph(
      text("This is a sample document owned by Alice. "),
      text("Bob can edit it", "bold"),
      text(" and "),
      text("Carol can only view it", "italic"),
      text("."),
    ),
    heading(2, "Goals"),
    list("bulletList", ["Agree on the launch scope", "Assign an owner to each workstream"]),
    heading(2, "Next steps"),
    list("orderedList", ["Review this draft", "Share feedback", "Confirm the date"]),
  ],
};

/** Adds the demo users and one shared document. Does nothing if they already exist. */
export async function seed(db: Database) {
  const existing = await db.query("SELECT 1 FROM users WHERE email = $1", [DEMO_USERS[0].email]);
  if (existing.length) return;

  const passwordHash = await hashPassword(DEMO_PASSWORD);
  await db.transaction(async (tx) => {
    const ids: string[] = [];
    for (const user of DEMO_USERS) {
      const [row] = await tx.query<{ id: string }>(
        "INSERT INTO users (email, name, password_hash) VALUES ($1, $2, $3) RETURNING id",
        [user.email, user.name, passwordHash],
      );
      ids.push(row.id);
    }
    const [alice, bob, carol] = ids;
    const title = "Product launch plan";
    const content = JSON.stringify(WELCOME);
    const [doc] = await tx.query<{ id: string }>(
      "INSERT INTO documents (owner_id, title, content) VALUES ($1, $2, $3::jsonb) RETURNING id",
      [alice, title, content],
    );
    await tx.query(
      "INSERT INTO document_versions (document_id, author_id, title, content) VALUES ($1, $2, $3, $4::jsonb)",
      [doc.id, alice, title, content],
    );
    await tx.query(
      "INSERT INTO document_shares (document_id, user_id, role) VALUES ($1, $2, 'editor'), ($1, $3, 'viewer')",
      [doc.id, bob, carol],
    );
  });
}
