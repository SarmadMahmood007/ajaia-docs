# Submission

| Item | Where |
| --- | --- |
| Live app | https://ajaia-docs-umber-eight.vercel.app |
| Source code | This folder, and https://github.com/SarmadMahmood007/ajaia-docs |
| Setup instructions | [README.md](README.md) |
| Architecture note | [ARCHITECTURE.md](ARCHITECTURE.md) |
| AI workflow note | [AI_WORKFLOW.md](AI_WORKFLOW.md) |
| Walkthrough video | https://www.loom.com/share/8d252a218e6b4545a14b7de83841fdd9 (also in [video-url.txt](video-url.txt)) |
| Screenshots | [docs/screenshots](docs/screenshots) |

## Test accounts

`alice@example.com`, `bob@example.com` and `carol@example.com`, all with the password `demo1234`. The sign-in page has a button for each.

## Suggested review path

1. Sign in as Alice and open "Product launch plan".
2. Create a document, format some text and refresh the page.
3. Import a `.docx`, `.md` or `.txt` file.
4. Share a document with Bob as an editor and Carol as a viewer.
5. Sign in as each of them in a private window to compare access.
6. Turn on the public link and open it while signed out.
7. Open History and restore an earlier version.

## Status

**Working:** document editing, import, sharing with roles, public links, version history, and Markdown and PDF export.

**Partial:** collaboration is not real time. Conflicting saves are detected and refused, but not merged. Imported files lose images and table layout.

**Left out on purpose:** real-time editing, comments, file attachments, password reset, email verification and sign-in rate limiting.

**Next 2–4 hours:**

1. Rate-limit sign-in and sign-up.
2. Offer "save my version as a copy" when a save conflicts.
3. Add tables and images, including on import.
4. Prototype real-time editing with Yjs.
