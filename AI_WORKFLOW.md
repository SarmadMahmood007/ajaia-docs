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

- **Edge cases:** after the main flows worked, tests written to break the app found five failures. The most serious was that a file with a table of contents or relative links could not be imported at all. All five are fixed and covered by tests.
- **Undo after a refresh:** reviewing the code showed that Undo could remove a collaborator's changes that had just been loaded. Loaded changes are now kept out of the undo history.

## How the result was verified

- **Unit and API tests:** 68 tests on a real Postgres engine cover permissions, conflicts, history, accounts, invalid input and files.
- **Browser tests:** 22 tests run the production build in Chrome with several users at once. They include things that should fail, such as editing after access is removed, and check every screen at five widths.
- **Visual review:** screenshots were checked at desktop and phone sizes.
- **Every push:** GitHub Actions runs the type check, all tests and the build.
