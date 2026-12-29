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
  test.setTimeout(90_000);
  const pageErrors: string[] = [];
  page.on("pageerror", (err) => pageErrors.push(err.message));

  await page.goto("/login", { waitUntil: "domcontentloaded" });
  await expect(page.getByText("Account Access")).toBeVisible();

  await page.locator("#login-email").fill("vishnu@quantedge.demo");
  await page.locator("#login-password").fill("QuantEdge@2026");
  await page.getByRole("button", { name: /Sign In with JWT Session/i }).click();
  await page.waitForURL(/\/command-center/, { timeout: 20_000 });

  for (const route of CORE_ROUTES) {
    const res = await page.goto(route, { waitUntil: "domcontentloaded" });
    expect(res?.status(), `HTTP status for ${route}`).toBe(200);
    await page.waitForTimeout(800);

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag22aa"])
      .analyze();
    const critical = results.violations.filter((v) => v.impact === "critical");
    expect(critical, `Critical WCAG violations on ${route}: ${JSON.stringify(critical)}`).toEqual([]);
  }

  expect(pageErrors, `Uncaught page errors: ${pageErrors.join("; ")}`).toEqual([]);
});
