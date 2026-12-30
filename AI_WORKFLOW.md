# AI workflow note

## Tools used

Claude Code (Claude Opus 5.6) in VS Code, for planning, code, tests and documentation.

## Where it sped up the work

- Turning the brief into a short list of product and technical choices to decide on.
- Writing the database, API and interface code in one consistent style.
- Writing tests alongside the features, and driving a real browser through the full flow.

## Decisions made by a person

I chose the stack, hosting and scope from the options presented: sign-up as well as demo accounts, viewer and editor roles, a public link, import as a new document, and history plus export as the only extras. Comments, attachments and inserting files into existing documents were offered and declined.

## AI output that was changed or rejected

- **Markdown import:** the first version added a blank line to code blocks on every import. A test that exports and re-imports a document caught it, and the import was fixed.
- **Test setup:** the first version started a new database for every test and took two minutes. It now shares one database and resets the data, which takes about nine seconds.

## How the result was verified

- **Automated tests:** 30 tests on a real Postgres engine cover permissions, conflicts, history, accounts and files.
- **Browser checks:** a temporary script (not in this repository) ran 20 checks on the production build in Chrome, signed in as Alice, Bob, Carol, a new user and a signed-out visitor. It included attempts that should fail, such as a viewer saving through the API.
- **Visual review:** screenshots were checked at desktop and phone sizes.
- **Every push:** GitHub Actions runs the type check, tests and build.
