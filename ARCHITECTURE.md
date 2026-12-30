# Architecture note

## Priorities

The core promise of a shared editor is that work is not lost and access rules hold. Most of the effort went into saving, permissions and file conversion. Real-time co-editing was left out because it needs a sync service and would have taken time from those basics.

## Structure

One Next.js app serves the pages and the API, backed by Postgres (Neon in production).

| Part | Location | Responsibility |
| --- | --- | --- |
| Pages and UI | `src/app`, `src/components` | Dashboard, editor, sharing, history, public view |
| API routes | `src/app/api` | Read input, call the logic below, return JSON |
| Document logic | `src/lib/documents.ts` | All permission checks, saving, sharing and versions |
| Content rules | `src/lib/editor-extensions.ts`, `content.ts` | One definition of valid content for browser and server |
| Files | `src/lib/import.ts`, `export.ts` | Convert `.txt`, `.md`, `.docx` in; Markdown out |
| Database | `src/lib/db.ts`, `schema.ts` | Postgres connection, tables and demo data |

## Key decisions

**Permissions are checked on the server for every operation.** Hiding a button is only a convenience. Someone without access gets "not found", so the app does not reveal that a document exists.

**A stale save is refused.** Each document has a revision number, and a save must name the revision it started from. If someone else saved first, the user sees a message instead of silently overwriting them. This is the simplest safe behaviour without real-time editing.

**Content is stored as structured JSON, not HTML.** The server checks it against the same schema the editor uses and rejects unknown elements and unsafe links. This keeps formatting intact and prevents script injection through saved documents or public links.

**Versions are grouped.** Saves by one person within five minutes become one version, so autosave does not flood the history. The original is always kept, and restoring adds a version instead of deleting later ones.

**Sessions live in the database.** The browser holds a random token in an HTTP-only cookie, and only its hash is stored. Passwords are hashed with scrypt.

**Local development uses embedded Postgres.** Reviewers can run the app without a database account, and tests use the same SQL as production.

## Left out on purpose

- Real-time editing and presence
- Comments and suggestions
- File attachments, images and tables
- Password reset, email verification and sign-in rate limiting

## Next 2–4 hours

1. Rate-limit sign-in and sign-up.
2. Offer "save my version as a copy" when a save conflicts.
3. Add tables and images, including on import.
4. Prototype real-time editing with Yjs, which Tiptap supports.
