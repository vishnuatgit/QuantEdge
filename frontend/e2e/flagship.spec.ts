import { expect, test } from "@playwright/test";

test("flagship flows: ticker, quick trade, shortcuts, demo suite, stress test, arena, Yahoo & API keys", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const pageErrors: string[] = [];
  const serverErrors: string[] = [];
  page.on("pageerror", (err) => pageErrors.push(err.message));
  page.on("response", (res) => {
    if (res.status() >= 500 && res.url().includes("/api/v1/")) {
      serverErrors.push(`${res.status()} ${res.url()}`);
    }
  });

  // 1. Login via JWT
  await page.goto("/login", { waitUntil: "domcontentloaded" });
  await page.locator("#login-email").fill("vishnu@quantedge.demo");
  await page.locator("#login-password").fill("QuantEdge@2026");
  await page.getByRole("button", { name: /Sign In with JWT Session/i }).click();
  await page.waitForURL(/\/command-center/, { timeout: 20_000 });

  // 2. Live NSE Market Ticker Tape visible, pause button works & symbol link navigates
  const ticker = page.getByRole("region", { name: /NSE Live Market Ticker Tape/i });
  await expect(ticker).toBeVisible({ timeout: 15_000 });
  const pauseBtn = ticker.getByRole("button", { name: /Pause ticker scroll/i });
  if (await pauseBtn.isVisible()) {
    await pauseBtn.click();
  }
  await ticker.getByRole("link", { name: /RELIANCE/i }).first().click();
  await page.waitForURL(/\/markets\?symbol=NSE%3ARELIANCE|\/markets\?symbol=NSE:RELIANCE/, {
    timeout: 15_000,
  });

  // 3. Header Quick Trade drawer -> Preview Risk & Costs -> Close
  await page.getByRole("button", { name: /Quick Trade/i }).click();
  await expect(page.getByText("Quick Paper Trade")).toBeVisible();
  await page.getByRole("button", { name: /Preview Risk & Costs/i }).click();
  await expect(
    page.getByText(/Pre-Trade Risk Approved|Blocked by Risk Guardrails/i)
  ).toBeVisible({ timeout: 15_000 });
  await page.keyboard.press("Escape");

  // 4. Keyboard Shortcuts dialog
  await page.getByRole("button", { name: /Keyboard shortcuts/i }).click();
  await expect(page.getByRole("dialog").getByRole("heading", { name: "Keyboard Shortcuts" })).toBeVisible();
  await page.keyboard.press("Escape");

  // 5. Portfolio: Load Full Demo Suite + BUY/HOLD/SELL Signals + Stress Tester buttons
  await page.goto("/portfolio", { waitUntil: "domcontentloaded" });
  await expect(
    page.getByText(/Portfolio What-If Stress Test/i)
  ).toBeVisible({ timeout: 15_000 });
  await page.getByRole("button", { name: /Load Full Demo Suite/i }).first().click();
  await page.waitForTimeout(1500);
  await expect(
    page.getByText(/Quantitative Trade Signals · BUY \/ HOLD \/ SELL/i)
  ).toBeVisible({ timeout: 15_000 });
  await page.getByRole("button", { name: /^My Holdings/i }).click();
  await page.getByRole("button", { name: "-10% Black Swan" }).click();
  await expect(page.getByText(/Simulated P&L/i)).toBeVisible({ timeout: 15_000 });
  await page.getByRole("button", { name: "+6% Rally" }).click();
  await expect(page.getByText(/Projected Equity/i)).toBeVisible({ timeout: 15_000 });

  // 6. Backtesting: Strategy Advisor + Strategy Comparison Arena + Yahoo Live-Delayed preset visible
  await page.goto("/backtesting", { waitUntil: "domcontentloaded" });
  await expect(
    page.getByText(/Strategy Advisor · Why This Strategy/i)
  ).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(/When It Fails \/ Watch Out/i)).toBeVisible({ timeout: 10_000 });
  await expect(
    page.getByRole("button", { name: /Yahoo Live-Delayed/i })
  ).toBeVisible({ timeout: 15_000 });
  await page.getByRole("tab", { name: /Strategy Arena/i }).click();
  await page.getByRole("button", { name: /Run 5-Strategy Arena/i }).click();
  await expect(page.getByText(/#1 Winner:/i)).toBeVisible({ timeout: 25_000 });

  // 7. Settings -> Security & Sessions: 12 layers + create & revoke Scoped API Key
  await page.goto("/settings", { waitUntil: "domcontentloaded" });
  await page.getByRole("tab", { name: /Security & Sessions/i }).click();
  await expect(page.getByText(/Scoped Personal API Keys/i)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(/SHA-256 Hashed Scoped API Keys/i)).toBeVisible({ timeout: 15_000 });

  await page.locator("#api-key-name").fill("E2E Temp Key");
  await page.getByRole("button", { name: /Create API Key/i }).click();
  await expect(
    page.getByText(/Save this API key now/i)
  ).toBeVisible({ timeout: 15_000 });
  const keyRow = page.locator("tr", { hasText: "E2E Temp Key" }).first();
  await keyRow.getByRole("button", { name: /Revoke/i }).click();
  await expect(keyRow.getByText("REVOKED")).toBeVisible({ timeout: 10_000 });

  // 8. Seeded Journal & Experiments populated
  await page.goto("/journal", { waitUntil: "domcontentloaded" });
  await expect(page.getByText(/RELIANCE Momentum Breakout Trim/i)).toBeVisible({
    timeout: 15_000,
  });
  await page.goto("/experiments", { waitUntil: "domcontentloaded" });
  await expect(page.getByText(/BTR-/i).first()).toBeVisible({ timeout: 15_000 });

  expect(pageErrors, `Uncaught page errors: ${pageErrors.join("; ")}`).toEqual([]);
  expect(serverErrors, `API 5xx errors: ${serverErrors.join("; ")}`).toEqual([]);
});
