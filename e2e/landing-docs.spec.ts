import { test, expect, deployments, lastDrill, qor, EXPLORER } from "./helpers";

test.describe("LND: landing page", () => {
  test("LND-01 hero, calls to action and fonts", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(".hero h1")).toContainText("Move before");
    await expect(page.locator(".hero h1 em")).toHaveText("Q-Day.");
    await expect(page.locator(".hero").getByRole("link", { name: /Open Evac/ })).toHaveAttribute("href", "/app");
    await expect(page.locator(".hero").getByRole("link", { name: "Docs" })).toHaveAttribute("href", "/docs");
    // the hero face must really load, not fall back silently
    const loaded = await page.evaluate(async () => {
      await document.fonts.ready;
      return [...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family);
    });
    for (const family of ["GeistPixelSquare", "Bricolage Grotesque", "Space Grotesk", "Geist Mono"]) {
      expect(loaded.some((f) => f.includes(family)), `${family} should be loaded`).toBe(true);
    }
  });

  test("LND-02 navbar is invisible over the hero and detaches after scrolling", async ({ page }) => {
    await page.goto("/");
    const nav = page.locator(".nav");
    await expect(nav).toBeVisible();
    const top = await nav.evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(top).toBe("rgba(0, 0, 0, 0)");

    await page.evaluate(() => window.scrollTo(0, window.innerHeight));
    await expect(page.locator(".nav-wrap")).toHaveClass(/scrolled/);
    const style = await nav.evaluate((el) => {
      const s = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return { bg: s.backgroundColor, radius: parseFloat(s.borderTopLeftRadius), height: r.height, top: r.top };
    });
    expect(style.bg).not.toBe("rgba(0, 0, 0, 0)"); // a bar appears
    expect(style.top).toBeGreaterThan(0); // detached from the top edge
    expect(style.radius).toBeGreaterThanOrEqual(8); // rounded
    expect(style.radius).toBeLessThan(style.height / 2); // but not a capsule
  });

  test("LND-03 shows the last real drill and real chain links", async ({ page }) => {
    const drill = lastDrill();
    const d = deployments();
    await page.goto("/");
    await expect(page.locator("#drill .lede")).toContainText(`${qor(BigInt(drill.before.meterUqor))} reachable before`);
    await expect(page.locator("#drill .lede")).toContainText(`${qor(BigInt(drill.after.meterUqor))} after`);

    const columns = page.locator("#drill .col");
    for (const [i, phase] of (["before", "after"] as const).entries()) {
      const rows = drill[phase].rows as { refused: boolean }[];
      await expect(columns.nth(i).locator(".chip.shut")).toHaveCount(rows.filter((r) => r.refused).length);
      await expect(columns.nth(i).locator(".chip.open")).toHaveCount(rows.filter((r) => !r.refused).length);
    }

    const hrefs = await page.locator('a[href^="https://explore.qore.network/"]').evaluateAll((as) => as.map((a) => a.getAttribute("href")!));
    expect(hrefs).toContain(`${EXPLORER}/address/${d.ledger}?network=testnet`);
    expect(hrefs).toContain(`${EXPLORER}/address/${d.factory}?network=testnet`);
    for (const h of hrefs) {
      expect(h, "explorer links must be tx or address links").toMatch(/explore\.qore\.network\/(tx\/(0x[0-9a-f]{64}|[0-9A-F]{64})|address\/0x[0-9a-f]{40}|\/?)(\?network=testnet)?$/);
    }
    await expect(page.locator('a[href^="https://explore.qore.network/"]').first()).toHaveAttribute("target", "_blank");
  });

  test.describe("phone width", () => {
    test.use({ viewport: { width: 390, height: 800 } });
    test("LND-04 no sideways scroll and the menu works", async ({ page }) => {
      await page.goto("/");
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
      await page.getByRole("button", { name: "Open menu" }).click();
      await expect(page.getByRole("link", { name: "Docs" }).first()).toBeVisible();
      await expect(page.getByRole("link", { name: "Open app" })).toBeVisible();
      await page.getByRole("link", { name: "Open app" }).click();
      await expect(page).toHaveURL(/\/app$/);
    });
  });

  test.describe("reduced motion", () => {
    test.use({ contextOptions: { reducedMotion: "reduce" } });
    test("LND-05 content is visible without any animation", async ({ page }) => {
      await page.goto("/");
      const hidden = await page.locator(".reveal").evaluateAll((els) => els.filter((e) => getComputedStyle(e).opacity !== "1").length);
      expect(hidden).toBe(0);
      await expect(page.locator(".cards .card")).toHaveCount(4);
    });
  });
});

test.describe("DOC: docs page", () => {
  test("DOC-01 explains the product and links to the tool", async ({ page }) => {
    await page.goto("/docs");
    await expect(page.getByRole("heading", { name: "Docs", level: 1 })).toBeVisible();
    for (const h of ["What it does", "The flow", "How a plan is checked", "What it does not stop", "Twin account", "Contracts"]) {
      await expect(page.getByRole("heading", { name: h, exact: true })).toBeVisible();
    }
    await page.getByRole("link", { name: "Open Evac" }).last().click();
    await expect(page).toHaveURL(/\/app$/);
  });

  test("DOC-02 lists the contracts that are really deployed", async ({ page }) => {
    const d = deployments();
    await page.goto("/docs");
    await expect(page.locator(`a[href="${EXPLORER}/address/${d.ledger}?network=testnet"]`)).toBeVisible();
    await expect(page.locator(`a[href="${EXPLORER}/address/${d.factory}?network=testnet"]`)).toBeVisible();
    await expect(page.locator(`a[href="${EXPLORER}/tx/${d.transactions.auditors}?network=testnet"]`)).toBeVisible();
  });

  test("DOC-03 an unknown route returns a real 404", async ({ page }) => {
    const res = await page.goto("/this-page-does-not-exist");
    expect(res?.status()).toBe(404);
    await expect(page.locator("body")).not.toContainText("Application error");
  });
});
