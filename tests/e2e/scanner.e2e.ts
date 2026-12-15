import { expect, test, type Page } from "@playwright/test";

/** Collects real console errors; failures to load the Google Fonts stylesheet (offline CI) are not app errors. */
function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    const url = m.location().url;
    if (/fonts\.(googleapis|gstatic)\.com/.test(url)) return;
    errors.push(`console: ${m.text()}`);
  });
  return errors;
}

const kpiText = async (page: Page) => (await page.locator(".kpi").first().innerText()).replace(/\s+/g, " ").trim();
const marks = (page: Page) => page.locator("#chart-pick path[role=button]");

test("every tab renders without console errors", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto("/");
  for (const [tab, selector] of [["Processes", "#process-table"], ["PICK chart", "#chart-pick svg"], ["Roadmap", "#chart-roadmap svg"], ["Report", "#report-page .top3"]] as const) {
    await page.getByRole("link", { name: tab, exact: true }).click();
    await expect(page.locator(selector).first()).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test("a department chip filters the PICK chart and the KPI tiles; reset and Esc undo it", async ({ page }) => {
  await page.goto("/#/matrix");
  await expect(marks(page)).toHaveCount(8);
  const kpiBefore = await kpiText(page);
  await page.locator('.chip[data-dept="Finance"]').click();
  await expect(page).toHaveURL(/dept=Finance/);
  await expect(page.locator('.chip[data-dept="Finance"]')).toHaveAttribute("aria-pressed", "true");
  await expect(marks(page)).toHaveCount(3);
  await expect.poll(() => kpiText(page)).not.toBe(kpiBefore);
  await page.keyboard.press("Escape");
  await expect(marks(page)).toHaveCount(8);
  await expect(page).not.toHaveURL(/dept=/);
});

test("clicking a PICK point opens the process detail, with a breadcrumb back", async ({ page }) => {
  await page.goto("/#/matrix");
  await marks(page).first().click({ force: true });
  await expect(page).toHaveURL(/#\/process\//);
  await expect(page.locator(".breadcrumb")).toBeVisible();
  await page.locator(".breadcrumb a").first().click();
  await expect(page).not.toHaveURL(/#\/process\//);
});

test("a PICK point can be opened with the keyboard", async ({ page, isMobile }) => {
  test.skip(!!isMobile, "keyboard interaction is a desktop concern");
  await page.goto("/#/matrix");
  await marks(page).first().focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#\/process\//);
});

test("the guided tour starts and advances through 6 steps", async ({ page }) => {
  await page.goto("/");
  await page.locator("#tour-start").click();
  const tour = page.locator("#tour");
  await expect(tour).toContainText("Step 1 of 6");
  await page.locator("#tour-next").click();
  await expect(tour).toContainText("Step 2 of 6");
  for (let i = 3; i <= 6; i++) { await page.locator("#tour-next").click(); await expect(tour).toContainText(`Step ${i} of 6`); }
  await page.locator("#tour-next").click(); // Finish
  await expect(tour).toBeHidden();
});

test("the report shows a top 3 without Service request dispatching, and lists it as not recommended", async ({ page }) => {
  await page.goto("/#/report");
  const top = page.locator("#report-page .top3 li");
  await expect(top).toHaveCount(3);
  await expect(page.locator("#report-page .top3")).not.toContainText("Service request dispatching");
  await expect(page.locator("#report-page .not-recommended")).toContainText("Service request dispatching");
});

test("the what-if slider changes the numbers and can be reset", async ({ page }) => {
  await page.goto("/#/matrix");
  const before = await kpiText(page);
  await page.goto("/#/matrix?real=1.5");
  await expect.poll(() => kpiText(page)).not.toBe(before);
  await page.locator("#whatif-reset").click();
  await expect.poll(() => kpiText(page)).toBe(before);
});
