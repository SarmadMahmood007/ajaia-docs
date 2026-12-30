import { expect, type Browser, type Page } from "@playwright/test";

let counter = 0;

export interface Person {
  page: Page;
  email: string;
}

/** Signs up a new user in a separate browser session, so tests never share data. */
export async function newPerson(browser: Browser, name: string, width = 1280): Promise<Person> {
  const context = await browser.newContext({ viewport: { width, height: 800 } });
  const page = await context.newPage();
  const email = `${process.pid}-${Date.now()}-${counter++}@example.com`;
  const response = await page.request.post("/api/auth/signup", { data: { name, email, password: "password1" } });
  expect(response.status()).toBe(200);
  return { page, email };
}

export async function newDocument(page: Page, title?: string, text?: string): Promise<string> {
  const { id } = await (await page.request.post("/api/documents")).json();
  if (title || text) {
    const content = text && { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] };
    const saved = await page.request.patch(`/api/documents/${id}`, { data: { baseRevision: 1, title, content } });
    expect(saved.status()).toBe(200);
  }
  return id;
}

export const editorOf = (page: Page) => page.getByLabel("Document content");

export async function openDocument(page: Page, id: string) {
  await page.goto(`/documents/${id}`);
  await expect(editorOf(page)).toBeVisible();
}

export async function typeAtEnd(page: Page, text: string) {
  await editorOf(page).click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type(text);
}

export async function expectSaved(page: Page) {
  await expect(page.getByRole("status")).toHaveText("Saved");
}

export async function share(page: Page, id: string, email: string, role: "viewer" | "editor") {
  expect((await page.request.put(`/api/documents/${id}/shares`, { data: { email, role } })).status()).toBe(200);
}
