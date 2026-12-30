import { expect, test, type Page } from "@playwright/test";
import { editorOf, newDocument, newPerson, openDocument, share } from "./helpers";

const SIZES = { "small-phone": 320, phone: 390, tablet: 768, laptop: 1024, desktop: 1440 };
const LONG = "Quarterly-planning-".repeat(9);

/** Fails if the page scrolls sideways or a visible control is cut off by the screen edge. */
async function expectFits(page: Page, screen: string) {
  await page.waitForTimeout(150);
  const problems = await page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const found: string[] = [];
    if (document.documentElement.scrollWidth > width) found.push(`page is ${document.documentElement.scrollWidth}px wide`);
    const root = document.querySelector("dialog[open]") ?? document.body;
    if (root.scrollWidth > root.clientWidth + 1) found.push("content is wider than its container");
    for (const element of root.querySelectorAll("button, a, input, select, h1, h2, p")) {
      const box = element.getBoundingClientRect();
      const label = element.getAttribute("aria-label") ?? element.textContent?.slice(0, 30) ?? "";
      if (!box.width || element.closest('[role="toolbar"]')) continue;
      if (box.left < -1 || box.right > width + 1) found.push(`"${label}" is cut off`);
      if (element.matches("p") && element.scrollWidth > element.clientWidth + 1) found.push(`"${label}" overlaps its neighbour`);
      const isControl = element.matches("button, select, header a");
      if (isControl && width < 640 && box.height < 36) found.push(`"${label}" is too small to tap`);
    }
    return found;
  });
  expect(problems, screen).toEqual([]);
  if (process.env.SHOTS) {
    await page.screenshot({ path: `${process.env.SHOTS}/${screen}-${page.viewportSize()!.width}.png` });
  }
}

for (const [name, width] of Object.entries(SIZES)) {
  test(`every screen fits on ${name} (${width}px)`, async ({ browser }) => {
    test.slow(); // Visits every screen, so it needs longer than the other tests.
    const [owner, guest] = await Promise.all([
      newPerson(browser, "Bartholomew Featherstonehaugh-Montgomery III", width),
      newPerson(browser, "Guest", width),
    ]);
    const { page } = owner;
    const id = await newDocument(page, LONG, `${"Unbroken".repeat(40)} and normal words after it.`);
    await newDocument(page, "Meeting notes");
    await share(page, id, guest.email, "editor");
    const link = await page.request.put(`/api/documents/${id}/public-link`, { data: { enabled: true } });
    const { publicToken } = await link.json();

    const visitor = await (await browser.newContext({ viewport: { width, height: 800 } })).newPage();
    await visitor.goto("/login");
    await expectFits(visitor, "login");
    await visitor.getByRole("button", { name: "Create a new account" }).click();
    await expectFits(visitor, "signup");
    await visitor.goto(`/p/${publicToken}`);
    await expect(visitor.getByText("normal words")).toBeVisible();
    await expectFits(visitor, "public");

    await page.goto("/");
    await expect(page.getByText("Public link")).toBeVisible();
    await expectFits(page, "dashboard");
    await page.getByRole("button", { name: `Delete ${LONG}` }).click();
    await expectFits(page, "delete");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);

    await openDocument(page, id);
    await expect(page.getByRole("toolbar")).toBeVisible();
    await expectFits(page, "editor");
    // The last tool must be reachable even when the toolbar scrolls.
    await page.getByRole("button", { name: "Quote" }).click();
    await expect(editorOf(page).locator("blockquote")).toHaveCount(1);
    await page.getByRole("button", { name: "Link" }).click();
    await expectFits(page, "link");
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Share" }).click();
    await expect(page.getByLabel("Access for Guest")).toBeVisible();
    await expectFits(page, "share");
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Version history" }).click();
    await expect(page.getByRole("dialog").getByText("normal words")).toBeVisible();
    await expectFits(page, "history");

    await guest.page.goto("/");
    await expect(guest.page.getByText("Can edit")).toBeVisible();
    await expectFits(guest.page, "dashboard-shared");
    await openDocument(guest.page, id);
    await expectFits(guest.page, "editor-shared");
    await guest.page.goto("/documents/missing");
    await expectFits(guest.page, "not-found");
  });
}
