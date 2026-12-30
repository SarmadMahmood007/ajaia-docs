import { expect, test } from "@playwright/test";
import { editorOf, expectSaved, newDocument, newPerson, openDocument, share, typeAtEnd } from "./helpers";

test("sign up, sign out and sign in through the form", async ({ page }) => {
  const email = `form-${process.pid}-${Date.now()}@example.com`;
  await page.goto("/");
  await expect(page).toHaveURL(/login/);
  await page.getByRole("button", { name: "Create a new account" }).click();
  await page.getByLabel("Name").fill("Form User");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("password1");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Documents" })).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/login/);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("wrong-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByText("Incorrect email or password.")).toBeVisible();
  await page.getByLabel("Password").fill("password1");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Documents" })).toBeVisible();
});

test("demo accounts have the expected access to the sample", async ({ browser }) => {
  for (const [name, badge] of [["Alice Morgan", "Shared with 2"], ["Bob Chen", "Can edit"], ["Carol Diaz", "View only"]]) {
    const page = await (await browser.newContext()).newPage();
    await page.goto("/login");
    await page.getByRole("button", { name }).click();
    await expect(page.getByRole("link", { name: /Product launch plan/ })).toContainText(badge);
  }
});

test("the owner shares, changes and removes access", async ({ browser }) => {
  const [owner, guest] = await Promise.all([newPerson(browser, "Owner"), newPerson(browser, "Guest")]);
  const id = await newDocument(owner.page, "Shared plan", "hello");
  await guest.page.goto(`/documents/${id}`);
  await expect(guest.page.getByText("Document not found")).toBeVisible();

  await openDocument(owner.page, id);
  await owner.page.getByRole("button", { name: "Share" }).click();
  const dialog = owner.page.getByRole("dialog");
  await dialog.getByLabel("Email address").fill("nobody@example.com");
  await dialog.getByRole("button", { name: "Share" }).click();
  await expect(dialog.getByText("No account uses that email")).toBeVisible();
  await dialog.getByLabel("Email address").fill(owner.email);
  await dialog.getByRole("button", { name: "Share" }).click();
  await expect(dialog.getByText("You already own this document.")).toBeVisible();
  await dialog.getByLabel("Email address").fill(guest.email);
  await dialog.getByRole("button", { name: "Share" }).click();
  await expect(dialog.getByLabel("Access for Guest")).toHaveValue("viewer");

  await guest.page.goto("/");
  await expect(guest.page.getByRole("link", { name: /Shared plan/ })).toContainText("Owned by Owner");
  await openDocument(guest.page, id);
  await expect(editorOf(guest.page)).toHaveAttribute("contenteditable", "false");
  await expect(guest.page.getByRole("toolbar")).toHaveCount(0);
  await expect(guest.page.getByRole("button", { name: "Share" })).toHaveCount(0);

  await dialog.getByLabel("Access for Guest").selectOption("editor");
  await expect(dialog.getByLabel("Access for Guest")).toBeEnabled();
  await openDocument(guest.page, id);
  await typeAtEnd(guest.page, " world");
  await expectSaved(guest.page);

  await dialog.getByRole("button", { name: "Remove Guest" }).click();
  await expect(dialog.getByText("Only you can open this document.")).toBeVisible();
  await typeAtEnd(guest.page, " again");
  await expect(guest.page.getByText("you don't have access")).toBeVisible();
});

test("a public link works signed out until it is turned off", async ({ browser }) => {
  const { page } = await newPerson(browser, "Owner");
  const id = await newDocument(page, "Public plan", "for everyone");
  await openDocument(page, id);
  await page.getByRole("button", { name: "Share" }).click();
  await page.getByRole("checkbox").click();
  const link = await page.getByRole("textbox", { name: "Public link" }).inputValue();
  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(link);
  await expect(visitor.getByText("for everyone")).toBeVisible();
  await visitor.goto(`/documents/${id}`);
  await expect(visitor).toHaveURL(/login/);
  await page.getByRole("checkbox").click();
  await expect(page.getByRole("textbox", { name: "Public link" })).toHaveCount(0);
  await visitor.goto(link);
  await expect(visitor.getByText("Document not found")).toBeVisible();
});

test("deleting asks first and removes it for everyone", async ({ browser }) => {
  const [owner, guest] = await Promise.all([newPerson(browser, "Owner"), newPerson(browser, "Guest")]);
  const id = await newDocument(owner.page, "Temporary");
  await share(owner.page, id, guest.email, "viewer");
  await owner.page.goto("/");
  await owner.page.getByRole("button", { name: "Delete Temporary" }).click();
  await owner.page.getByRole("button", { name: "Cancel" }).click();
  await expect(owner.page.getByRole("link", { name: /Temporary/ })).toBeVisible();
  await owner.page.getByRole("button", { name: "Delete Temporary" }).click();
  await owner.page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(owner.page.getByText("You have no documents yet")).toBeVisible();
  await guest.page.goto(`/documents/${id}`);
  await expect(guest.page.getByText("Document not found")).toBeVisible();
});

test("an expired session is explained while editing", async ({ browser }) => {
  const { page } = await newPerson(browser, "Writer");
  await openDocument(page, await newDocument(page, "Doc", "start"));
  await page.context().clearCookies();
  await typeAtEnd(page, " more");
  await expect(page.getByText("Please sign in again.")).toBeVisible();
});
