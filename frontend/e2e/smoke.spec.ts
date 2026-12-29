import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const ALL_DASHBOARD_ROUTES = [
  "/command-center",
  "/markets",
  "/intelligence",
  "/watchlists",
  "/strategy-lab",
  "/algorithms",
  "/options",
  "/strategies",
  "/marketplace",
  "/optimizer",
  "/research",
  "/experiments",
  "/backtesting",
  "/portfolio",
  "/positions",
  "/orders",
  "/execution",
  "/risk",
  "/performance",
  "/journal",
  "/python-workspace",
  "/developer-api",
  "/data-sources",
  "/integrations",
  "/notifications",
  "/settings",
  "/admin/roles",
  "/guide",
];

test("login flow and all 27 routes pass smoke + WCAG 2.2 AA critical checks", async ({ page }) => {
  test.setTimeout(240_000);
  const pageErrors: string[] = [];
  page.on("pageerror", (err) => pageErrors.push(err.message));

  const loginRes = await page.goto("/login", { waitUntil: "domcontentloaded" });
  expect(loginRes?.status(), "HTTP status for /login").toBe(200);
  const loginHeaders = loginRes?.headers() ?? {};
  expect(loginHeaders["x-content-type-options"]).toBe("nosniff");
  expect(loginHeaders["x-frame-options"]).toBe("DENY");
  expect(loginHeaders["content-security-policy"]).toContain("frame-ancestors 'none'");
  await expect(page.getByText("Account Access")).toBeVisible();

  const loginAxe = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag22aa"])
    .analyze();
  const loginCritical = loginAxe.violations.filter((v) => v.impact === "critical");
  expect(
    loginCritical,
    `Critical WCAG violations on /login: ${JSON.stringify(loginCritical)}`
  ).toEqual([]);

  await page.locator("#login-email").fill("vishnu@quantedge.demo");
  await page.locator("#login-password").fill("QuantEdge@2026");
  await page.getByRole("button", { name: /Sign In with JWT Session/i }).click();
  await page.waitForURL(/\/command-center/, { timeout: 20_000 });

  const failures: string[] = [];

  for (const route of ALL_DASHBOARD_ROUTES) {
    const res = await page.goto(route, { waitUntil: "domcontentloaded" });
    if (res?.status() !== 200) {
      failures.push(`${route}: HTTP ${res?.status()}`);
      continue;
    }
    await page.waitForTimeout(350);

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag22aa"])
      .analyze();
    const critical = results.violations.filter((v) => v.impact === "critical");
    if (critical.length > 0) {
      failures.push(
        `${route}: ${critical.map((c) => `${c.id} (${c.nodes.map((n) => n.target.join(" ")).join(", ")})`).join(" | ")}`
      );
    }
  }

  expect(failures, `Route/WCAG failures:\n${failures.join("\n")}`).toEqual([]);
  expect(pageErrors, `Uncaught page errors: ${pageErrors.join("; ")}`).toEqual([]);
});
