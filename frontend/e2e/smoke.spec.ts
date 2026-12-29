import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const CORE_ROUTES = [
  "/command-center",
  "/markets",
  "/backtesting",
  "/execution",
  "/data-sources",
  "/settings",
];

test("login flow and core routes pass smoke + WCAG 2.2 AA critical checks", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (err) => pageErrors.push(err.message));

  await page.goto("/login");
  await expect(page.getByRole("heading", { name: /Sign In/i })).toBeVisible();

  await page.getByLabel(/Email/i).fill("vishnu@quantedge.demo");
  await page.getByLabel(/Password/i).fill("QuantEdge@2026");
  await page.getByRole("button", { name: /Sign In/i }).click();
  await page.waitForURL(/\/command-center/, { timeout: 15_000 });

  for (const route of CORE_ROUTES) {
    const res = await page.goto(route);
    expect(res?.status(), `HTTP status for ${route}`).toBe(200);
    await page.waitForLoadState("networkidle");

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag22aa"])
      .analyze();
    const critical = results.violations.filter((v) => v.impact === "critical");
    expect(critical, `Critical WCAG violations on ${route}: ${JSON.stringify(critical)}`).toEqual([]);
  }

  expect(pageErrors, `Uncaught page errors: ${pageErrors.join("; ")}`).toEqual([]);
});
