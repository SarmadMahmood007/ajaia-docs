import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { editorOf, expectSaved, newDocument, newPerson, openDocument, share, typeAtEnd } from "./helpers";

test("create, rename, format and reopen a document", async ({ browser }) => {
  const { page } = await newPerson(browser, "Writer");
  await page.goto("/");
  await expect(page.getByText("You have no documents yet")).toBeVisible();
  await page.getByRole("button", { name: "New document" }).click();
  await page.getByLabel("Document title").fill("My notes");
  const editor = editorOf(page);
  await editor.click();
  for (const level of ["1", "2", "3"]) {
    await page.getByLabel("Text style").selectOption(level);
    await page.keyboard.type(`Heading ${level}`);
    await page.keyboard.press("Enter");
  }
  for (const mark of ["Bold", "Italic", "Underline", "Strikethrough", "Code"]) {
    await page.getByRole("button", { name: mark, exact: true }).click();
    await page.keyboard.type(mark.toLowerCase());
    await page.getByRole("button", { name: mark, exact: true }).click();
    await page.keyboard.type(" ");
  }
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Bulleted list" }).click();
  await page.keyboard.type("bullet");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Numbered list" }).click();
  await page.keyboard.type("number");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Quote" }).click();
  await page.keyboard.type("quote");
  await expectSaved(page);
  await page.reload();
  await expect(page.getByLabel("Document title")).toHaveValue("My notes");
  for (const [tag, text] of [
    ["h1", "Heading 1"], ["h2", "Heading 2"], ["h3", "Heading 3"], ["strong", "bold"], ["em", "italic"], ["u", "underline"],
    ["s", "strikethrough"], ["code", "code"], ["ul li", "bullet"], ["ol li", "number"], ["blockquote", "quote"],
  ]) {
    await expect(editor.locator(tag)).toHaveText(text);
  }
});

test("links can be added and removed, and unsafe ones are refused", async ({ browser }) => {
  const { page } = await newPerson(browser, "Writer");
  await openDocument(page, await newDocument(page));
  await editorOf(page).click();
  await page.getByRole("button", { name: "Link" }).click();
  await page.getByLabel("Link address").fill("javascript:alert(1)");
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page.getByText("Enter a web, email or phone link.")).toBeVisible();
  await page.getByLabel("Link address").fill("example.com");
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(editorOf(page).locator("a")).toHaveAttribute("href", "https://example.com");
  await expectSaved(page);
  await editorOf(page).locator("a").click();
  await page.getByRole("button", { name: "Link" }).click();
  await page.getByLabel("Link address").fill("");
  await page.getByRole("button", { name: "Remove link" }).click();
  await expect(editorOf(page).locator("a")).toHaveCount(0);
});

test("undo and redo work", async ({ browser }) => {
  const { page } = await newPerson(browser, "Writer");
  await openDocument(page, await newDocument(page, "Doc", "start"));
  await typeAtEnd(page, " more");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(editorOf(page)).toHaveText("start");
  await page.getByRole("button", { name: "Redo" }).click();
  await expect(editorOf(page)).toHaveText("start more");
});

test("an empty title goes back to the last one", async ({ browser }) => {
  const { page } = await newPerson(browser, "Writer");
  await openDocument(page, await newDocument(page, "Keep me"));
  await page.getByLabel("Document title").fill("");
  await page.getByLabel("Document title").blur();
  await expect(page.getByLabel("Document title")).toHaveValue("Keep me");
});

test("a failed save keeps the text and can be retried", async ({ browser }) => {
  const { page } = await newPerson(browser, "Writer");
  const id = await newDocument(page, "Doc", "start");
  await openDocument(page, id);
  await page.context().setOffline(true);
  await typeAtEnd(page, " offline words");
  await expect(page.getByText("Could not reach the server")).toBeVisible();
  await page.getByLabel("Back to documents").click();
  await expect(editorOf(page)).toContainText("offline words");
  await page.context().setOffline(false);
  await page.getByRole("button", { name: "Try again" }).click();
  await expectSaved(page);
  await page.reload();
  await expect(editorOf(page)).toHaveText("start offline words");
});

test("leaving right after an edit saves it and updates the dashboard", async ({ browser }) => {
  const { page } = await newPerson(browser, "Writer");
  await newDocument(page, "Old title", "start");
  await page.goto("/");
  await page.getByRole("link", { name: /Old title/ }).click();
  await typeAtEnd(page, " quick");
  await page.getByLabel("Document title").fill("New title");
  await page.getByLabel("Back to documents").click();
  await expect(page.getByRole("link", { name: /New title/ })).toBeVisible();
  await page.getByRole("link", { name: /New title/ }).click();
  await expect(editorOf(page)).toHaveText("start quick");
  await page.getByLabel("Document title").fill("Third title");
  await page.goBack();
  await expect(page.getByRole("link", { name: /Third title/ })).toBeVisible();
});

test("conflicting edits are reported and never overwrite", async ({ browser }) => {
  const [a, b] = await Promise.all([newPerson(browser, "Ann"), newPerson(browser, "Ben")]);
  const id = await newDocument(a.page, "Doc", "start");
  await share(a.page, id, b.email, "editor");
  await openDocument(a.page, id);
  await openDocument(b.page, id);
  await typeAtEnd(b.page, " from Ben");
  await expectSaved(b.page);
  await typeAtEnd(a.page, " stale");
  await expect(a.page.getByText("Someone else changed this document")).toBeVisible();
  a.page.on("dialog", (dialog) => dialog.accept());
  await a.page.getByRole("button", { name: "Reload" }).click();
  await expect(editorOf(a.page)).toHaveText("start from Ben");
});

test("changes loaded from a collaborator cannot be undone by accident", async ({ browser }) => {
  const [a, b] = await Promise.all([newPerson(browser, "Ann"), newPerson(browser, "Ben")]);
  const id = await newDocument(a.page, "Doc", "start");
  await share(a.page, id, b.email, "editor");
  await openDocument(a.page, id);
  await openDocument(b.page, id);
  await typeAtEnd(b.page, " from Ben");
  await expectSaved(b.page);
  await a.page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(editorOf(a.page)).toHaveText("start from Ben");
  await editorOf(a.page).click();
  await a.page.keyboard.press("Control+z");
  await expect(editorOf(a.page)).toHaveText("start from Ben");
});

test("history previews and restores an earlier version", async ({ browser }) => {
  const { page } = await newPerson(browser, "Writer");
  const id = await newDocument(page, "Final", "second draft");
  await openDocument(page, id);
  await page.getByRole("button", { name: "Version history" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("second draft")).toBeVisible();
  await dialog.getByRole("button", { name: /Writer/ }).last().click();
  await expect(dialog.getByText("Untitled document")).toBeVisible();
  await dialog.getByRole("button", { name: "Restore this version" }).click();
  await expect(page.getByLabel("Document title")).toHaveValue("Untitled document");
  await expect(editorOf(page)).toHaveText("");
  await page.getByRole("button", { name: "Version history" }).click();
  await expect(dialog.getByRole("button", { name: /Writer/ })).toHaveCount(3);
});

test("files import with formatting, bad files are explained, and export works", async ({ browser }) => {
  const { page } = await newPerson(browser, "Writer");
  await page.goto("/");
  const input = page.getByLabel("File to import");
  const file = (name: string, text: string) => ({ name, mimeType: "application/octet-stream", buffer: Buffer.from(text) });
  // Retried because a file chosen before the page is interactive is ignored.
  await expect(async () => {
    await input.setInputFiles(file("photo.png", "x"));
    await expect(page.getByText("Unsupported file type")).toBeVisible({ timeout: 2_000 });
  }).toPass();
  await input.setInputFiles({ ...file("big.txt", ""), buffer: Buffer.alloc(4 * 1024 * 1024 + 1, "a") });
  await expect(page.getByText("The limit is 4 MB")).toBeVisible();
  await input.setInputFiles(file("plan.md", "# Plan\n\n**bold** [top](#plan)\n\n- one\n"));
  await expect(editorOf(page).locator("h1")).toHaveText("Plan");
  await expect(editorOf(page).locator("strong")).toHaveText("bold");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download as Markdown" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("plan.md");
  expect(await readFile(await download.path(), "utf8")).toBe("# Plan\n\n**bold** top\n\n- one\n");
});

test("printing shows only the document", async ({ browser }) => {
  const { page } = await newPerson(browser, "Writer");
  await openDocument(page, await newDocument(page, "Doc", "print me"));
  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("toolbar")).toBeHidden();
  await expect(page.getByLabel("Document title")).toBeHidden();
  await expect(editorOf(page)).toBeVisible();
});
