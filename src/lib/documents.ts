import { randomBytes } from "node:crypto";
import type { JSONContent } from "@tiptap/core";
import type { Database, Queryable } from "./db";
import { AppError, forbidden, notFound } from "./errors";
import type {
  DocumentDetail,
  DocumentSummary,
  Role,
  Share,
  ShareRole,
  VersionDetail,
  VersionSummary,
} from "./types";

/** Consecutive saves by one author inside this window are grouped into a single version. */
const VERSION_WINDOW_MINUTES = 5;
const MAX_VERSIONS_LISTED = 50;

/**
 * Every operation goes through here. No access is reported as "not found", so the
 * response does not reveal whether a document exists.
 */
async function requireRole(db: Queryable, documentId: string, userId: string, allowed: Role[]): Promise<Role> {
  const [row] = await db.query<{ role: Role }>(
    `SELECT CASE WHEN d.owner_id = $2 THEN 'owner' ELSE s.role END AS role
     FROM documents d
     LEFT JOIN document_shares s ON s.document_id = d.id AND s.user_id = $2
     WHERE d.id = $1 AND (d.owner_id = $2 OR s.user_id IS NOT NULL)`,
    [documentId, userId],
  );
  if (!row) throw notFound();
  if (!allowed.includes(row.role)) {
    throw forbidden(
      allowed.includes("editor") ? "You have view-only access to this document." : "Only the owner can do this.",
    );
  }
  return row.role;
}

const ANY_ROLE: Role[] = ["owner", "editor", "viewer"];
const CAN_EDIT: Role[] = ["owner", "editor"];
const OWNER_ONLY: Role[] = ["owner"];

export async function listDocuments(db: Database, userId: string): Promise<DocumentSummary[]> {
  const rows = await db.query<Omit<DocumentSummary, "updatedAt"> & { updatedAt: Date }>(
    `SELECT d.id, d.title, u.name AS "ownerName", d.updated_at AS "updatedAt",
            CASE WHEN d.owner_id = $1 THEN 'owner' ELSE mine.role END AS role,
            (SELECT count(*)::int FROM document_shares s WHERE s.document_id = d.id) AS "shareCount",
            d.public_token IS NOT NULL AS "isPublic"
     FROM documents d
     JOIN users u ON u.id = d.owner_id
     LEFT JOIN document_shares mine ON mine.document_id = d.id AND mine.user_id = $1
     WHERE d.owner_id = $1 OR mine.user_id IS NOT NULL
     ORDER BY d.updated_at DESC`,
    [userId],
  );
  return rows.map((row) => ({ ...row, updatedAt: row.updatedAt.toISOString() }));
}

export async function createDocument(
  db: Database,
  userId: string,
  input: { title: string; content: JSONContent },
): Promise<string> {
  return db.transaction(async (tx) => {
    const [doc] = await tx.query<{ id: string }>(
      "INSERT INTO documents (owner_id, title, content) VALUES ($1, $2, $3::jsonb) RETURNING id",
      [userId, input.title, JSON.stringify(input.content)],
    );
    await insertVersion(tx, doc.id, userId, input);
    return doc.id;
  });
}

export async function getDocument(db: Database, documentId: string, userId: string): Promise<DocumentDetail> {
  const role = await requireRole(db, documentId, userId, ANY_ROLE);
  const [row] = await db.query<Omit<DocumentDetail, "role" | "updatedAt"> & { updatedAt: Date }>(
    `SELECT d.id, d.title, d.content, d.revision, d.updated_at AS "updatedAt", u.name AS "ownerName"
     FROM documents d JOIN users u ON u.id = d.owner_id WHERE d.id = $1`,
    [documentId],
  );
  if (!row) throw notFound();
  return { ...row, role, updatedAt: row.updatedAt.toISOString() };
}

/**
 * Saves only if the caller has seen the latest revision. A stale save is rejected
 * instead of silently overwriting a collaborator's work.
 */
export async function updateDocument(
  db: Database,
  documentId: string,
  userId: string,
  input: { baseRevision: number; title?: string; content?: JSONContent },
): Promise<{ revision: number; updatedAt: string }> {
  return db.transaction(async (tx) => {
    await requireRole(tx, documentId, userId, CAN_EDIT);
    const saved = await writeDocument(tx, documentId, input);
    await recordVersion(tx, documentId, userId, saved);
    return { revision: saved.revision, updatedAt: saved.updatedAt.toISOString() };
  });
}

export async function deleteDocument(db: Database, documentId: string, userId: string) {
  await requireRole(db, documentId, userId, OWNER_ONLY);
  await db.query("DELETE FROM documents WHERE id = $1", [documentId]);
}

// --- Sharing -----------------------------------------------------------------

export async function getSharing(
  db: Database,
  documentId: string,
  userId: string,
): Promise<{ shares: Share[]; publicToken: string | null }> {
  await requireRole(db, documentId, userId, OWNER_ONLY);
  const shares = await db.query<Share>(
    `SELECT u.id AS "userId", u.name, u.email, s.role
     FROM document_shares s JOIN users u ON u.id = s.user_id
     WHERE s.document_id = $1 ORDER BY s.created_at, u.email`,
    [documentId],
  );
  const [doc] = await db.query<{ public_token: string | null }>(
    "SELECT public_token FROM documents WHERE id = $1",
    [documentId],
  );
  return { shares, publicToken: doc?.public_token ?? null };
}

/** Grants access, or changes the role of someone who already has it. */
export async function shareDocument(
  db: Database,
  documentId: string,
  ownerId: string,
  input: { email: string; role: ShareRole },
) {
  await requireRole(db, documentId, ownerId, OWNER_ONLY);
  const [target] = await db.query<{ id: string }>("SELECT id FROM users WHERE email = $1", [input.email]);
  if (!target) throw new AppError(404, "No account uses that email. Ask them to sign up first.");
  if (target.id === ownerId) throw new AppError(400, "You already own this document.");
  await db.query(
    `INSERT INTO document_shares (document_id, user_id, role) VALUES ($1, $2, $3)
     ON CONFLICT (document_id, user_id) DO UPDATE SET role = EXCLUDED.role`,
    [documentId, target.id, input.role],
  );
}

export async function removeShare(db: Database, documentId: string, ownerId: string, targetUserId: string) {
  await requireRole(db, documentId, ownerId, OWNER_ONLY);
  await db.query("DELETE FROM document_shares WHERE document_id = $1 AND user_id = $2", [documentId, targetUserId]);
}

/** Turning the link off discards the token, so an old link never works again. */
export async function setPublicLink(
  db: Database,
  documentId: string,
  ownerId: string,
  enabled: boolean,
): Promise<string | null> {
  await requireRole(db, documentId, ownerId, OWNER_ONLY);
  const [row] = await db.query<{ public_token: string | null }>(
    enabled
      ? "UPDATE documents SET public_token = COALESCE(public_token, $2) WHERE id = $1 RETURNING public_token"
      : "UPDATE documents SET public_token = NULL WHERE id = $1 AND $2::text IS NOT NULL RETURNING public_token",
    [documentId, randomBytes(24).toString("base64url")],
  );
  if (!row) throw notFound();
  return row.public_token;
}

export async function getPublicDocument(
  db: Database,
  token: string,
): Promise<{ title: string; content: JSONContent; ownerName: string } | null> {
  const [row] = await db.query<{ title: string; content: JSONContent; ownerName: string }>(
    `SELECT d.title, d.content, u.name AS "ownerName"
     FROM documents d JOIN users u ON u.id = d.owner_id WHERE d.public_token = $1`,
    [token],
  );
  return row ?? null;
}

// --- Version history ---------------------------------------------------------

export async function listVersions(db: Database, documentId: string, userId: string): Promise<VersionSummary[]> {
  await requireRole(db, documentId, userId, CAN_EDIT);
  const rows = await db.query<Omit<VersionSummary, "updatedAt"> & { updatedAt: Date }>(
    `SELECT v.id::text AS id, v.title, u.name AS "authorName", v.updated_at AS "updatedAt"
     FROM document_versions v LEFT JOIN users u ON u.id = v.author_id
     WHERE v.document_id = $1 ORDER BY v.id DESC LIMIT ${MAX_VERSIONS_LISTED}`,
    [documentId],
  );
  return rows.map((row) => ({ ...row, updatedAt: row.updatedAt.toISOString() }));
}

export async function getVersion(
  db: Queryable,
  documentId: string,
  userId: string,
  versionId: string,
): Promise<VersionDetail> {
  await requireRole(db, documentId, userId, CAN_EDIT);
  const [row] = await db.query<Omit<VersionDetail, "updatedAt"> & { updatedAt: Date }>(
    `SELECT v.id::text AS id, v.title, v.content, u.name AS "authorName", v.updated_at AS "updatedAt"
     FROM document_versions v LEFT JOIN users u ON u.id = v.author_id
     WHERE v.document_id = $1 AND v.id = $2`,
    [documentId, versionId],
  );
  if (!row) throw new AppError(404, "That version no longer exists.");
  return { ...row, updatedAt: row.updatedAt.toISOString() };
}

/** Restoring adds a new version, so the state before the restore can also be recovered. */
export async function restoreVersion(
  db: Database,
  documentId: string,
  userId: string,
  versionId: string,
  baseRevision: number,
) {
  await db.transaction(async (tx) => {
    const { title, content } = await getVersion(tx, documentId, userId, versionId);
    await writeDocument(tx, documentId, { baseRevision, title, content });
    await insertVersion(tx, documentId, userId, { title, content });
  });
}

interface SavedDocument {
  title: string;
  content: JSONContent;
  revision: number;
  updatedAt: Date;
}

async function writeDocument(
  tx: Queryable,
  documentId: string,
  input: { baseRevision: number; title?: string; content?: JSONContent },
): Promise<SavedDocument> {
  const [saved] = await tx.query<SavedDocument>(
    `UPDATE documents
     SET title = COALESCE($3, title), content = COALESCE($4::jsonb, content),
         revision = revision + 1, updated_at = now()
     WHERE id = $1 AND revision = $2
     RETURNING title, content, revision, updated_at AS "updatedAt"`,
    [documentId, input.baseRevision, input.title ?? null, input.content ? JSON.stringify(input.content) : null],
  );
  if (!saved) {
    throw new AppError(409, "Someone else changed this document. Reload to get the latest version.", "conflict");
  }
  return saved;
}

async function insertVersion(
  tx: Queryable,
  documentId: string,
  authorId: string,
  state: { title: string; content: JSONContent },
) {
  await tx.query(
    "INSERT INTO document_versions (document_id, author_id, title, content) VALUES ($1, $2, $3, $4::jsonb)",
    [documentId, authorId, state.title, JSON.stringify(state.content)],
  );
}

async function recordVersion(
  tx: Queryable,
  documentId: string,
  authorId: string,
  state: { title: string; content: JSONContent },
) {
  // The first version is never folded into, so the original document stays recoverable.
  const grouped = await tx.query(
    `UPDATE document_versions SET title = $3, content = $4::jsonb, updated_at = now()
     WHERE id = (SELECT max(id) FROM document_versions WHERE document_id = $1)
       AND id <> (SELECT min(id) FROM document_versions WHERE document_id = $1)
       AND author_id = $2
       AND created_at > now() - interval '${VERSION_WINDOW_MINUTES} minutes'
     RETURNING id`,
    [documentId, authorId, state.title, JSON.stringify(state.content)],
  );
  if (!grouped.length) await insertVersion(tx, documentId, authorId, state);
}
