# Ajaia Docs

A lightweight collaborative document editor: write rich text, import files, and share documents with viewer or editor access.

**Live app:** https://ajaia-docs-umber-eight.vercel.app

![Editor](docs/screenshots/03-editor.png)

## Try it

The sign-in page has one-click buttons for these demo accounts. The password for all of them is `demo1234`.

| Account | Access to the sample "Product launch plan" |
| --- | --- |
| alice@example.com | Owner |
| bob@example.com | Can edit |
| carol@example.com | View only |

To test sharing, sign in as Alice in one browser and as Bob or Carol in a private window. You can also create your own account.

Demo accounts are public, so do not store anything private in them.

## Features

- **Documents:** create, rename, edit, autosave, reopen and delete.
- **Formatting:** headings, bold, italic, underline, strikethrough, code, links, lists and quotes.
- **Import:** upload `.txt`, `.md` or `.docx` (up to 4 MB) as a new editable document. Images are not imported, tables lose their layout, and links within the file become plain text.
- **Sharing:** the owner gives people view or edit access by email, and can change or remove it. Owned and shared documents are listed separately.
- **Public link:** an optional view-only link that needs no account. Turning it off permanently disables that link.
- **Version history:** preview and restore earlier versions (the latest 50 are listed).
- **Export:** download as Markdown, or use Print / PDF and choose "Save as PDF".

## Run locally

You need Node.js 22.12 or newer. No database setup is required.

```bash
npm install
npm run dev
```

Open http://localhost:3000. The first request takes several seconds while an embedded Postgres database is created in `.data/`. Stop the app and delete that folder to start over.

To use a hosted Postgres database instead, copy `.env.example` to `.env`, set `DATABASE_URL`, and run `npm run db:setup` once.

## Tests

```bash
npm test                            # unit and API tests
npm run typecheck
npm run build && npm run test:e2e   # browser tests, need Google Chrome
```

- **Unit and API tests** run against a real in-memory Postgres. They cover access rules, public links, save conflicts, version history, accounts, invalid input, and file import and export.
- **Browser tests** run the production build in Chrome with several signed-in users. They cover the full editing and sharing flows, and check that every screen fits at 320, 390, 768, 1024 and 1440 pixels wide. They use a separate local database, never the one in `DATABASE_URL`.

GitHub Actions runs all of these on every push.

On Windows, if Vitest reports that it "failed to find the runner", the terminal opened the folder with a lowercase drive letter. Run `cd C:\path\to\project` with a capital letter and try again.

## Deploy to Vercel

1. Import this repository in Vercel.
2. Add `DATABASE_URL` with a Postgres connection string (Neon's pooled URL works).
3. Deploy. The build creates the tables and demo accounts, and is safe to repeat.

## Known limits

- Editing is not real time. If two people edit at once, the second save is refused with a message, so nobody's work is overwritten. Returning to the tab loads the latest version.
- There is no password reset, email verification or sign-in rate limiting.
- Sharing requires the other person to have an account already.

See [ARCHITECTURE.md](ARCHITECTURE.md) for design decisions and [AI_WORKFLOW.md](AI_WORKFLOW.md) for how AI was used.
