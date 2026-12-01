import { readdirSync } from "node:fs";
import { test, expect, api, track, rest, qor, TWIN, OWNER } from "./helpers";

const runCount = () => readdirSync("runs").filter((f) => f.endsWith(".json")).length;
const address = (page: any) => page.getByPlaceholder("qor1… or 0x…");

test.describe("SHL: app shell", () => {
  test("SHL-01 five tabs with correct roles; Exposure is the default", async ({ page }) => {
    await page.goto("/app");
    const tabs = page.getByRole("tab");
    await expect(tabs).toHaveCount(5);
    await expect(tabs).toHaveText(["Exposure", "Crew room", "Evacuate", "Proof", "Contract mode"]);
    await expect(page.getByRole("tab", { name: "Exposure" })).toHaveAttribute("aria-selected", "true");
    await expect(address(page)).toBeVisible();
  });

  test("SHL-02 tabs that need a scan say so instead of breaking", async ({ page }) => {
    await page.goto("/app");
    for (const tab of ["Crew room", "Evacuate", "Proof"]) {
      await page.getByRole("tab", { name: tab }).click();
      await expect(page.getByText("Scan an address on the Exposure screen first.")).toBeVisible();
    }
  });

  test("SHL-03 header links reach Home and Docs", async ({ page }) => {
    await page.goto("/app");
    await page.locator(".shell-top nav").getByRole("link", { name: "Docs" }).click();
    await expect(page).toHaveURL(/\/docs$/);
    await page.goBack();
    await page.locator(".shell-top nav").getByRole("link", { name: "Home" }).click();
    await expect(page).toHaveURL(/\/$/);
  });

  test("SHL-04 keyboard: the address field is reachable and Scan stays off while it is empty", async ({ page }) => {
    await page.goto("/app");
    await address(page).focus();
    await expect(address(page)).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByPlaceholder("leave empty to keep funds here")).toBeFocused();
    await expect(page.getByRole("button", { name: "Scan", exact: true })).toBeDisabled();
  });
});

test.describe("SCN: exposure scan", () => {
  test("SCN-01 a real scan shows the meter, the risk and the ways in", async ({ page }) => {
    await page.goto("/app");
    await address(page).fill(TWIN);
    await page.getByPlaceholder("leave empty to keep funds here").fill(OWNER);
    await page.getByRole("button", { name: "Scan", exact: true }).click();

    await expect(page.getByText("Reachable with the classical key alone")).toBeVisible({ timeout: 480_000 });
    await expect(page.getByText(/(LOW|MEDIUM|HIGH|CRITICAL) RISK/)).toBeVisible();
    expect(await page.locator(".paths .path").count()).toBeGreaterThan(0);
    // a small host may skip the optional second opinions; the page then says so
    await expect(page.getByText(/QoreChain MCP: (answered|skipped on this host)/)).toBeVisible();
    await expect(page.getByText(/QoreScan CBOM: (\d+ components|skipped on this host)/)).toBeVisible();
    // the run id is now in the address bar, and is registered for cleanup
    const id = new URL(page.url()).searchParams.get("run");
    expect(id).toMatch(/^0x[0-9a-f]{64}$/);
    track(id!);
  });

  test("SCN-02 Scan is disabled until an address is entered", async ({ page }) => {
    await page.goto("/app");
    const scan = page.getByRole("button", { name: "Scan", exact: true });
    await expect(scan).toBeDisabled();
    await address(page).fill("qor1");
    await expect(scan).toBeEnabled();
    await address(page).fill("");
    await expect(scan).toBeDisabled();
  });

  for (const [label, value] of [["plain text", "hello"], ["a too-short hex address", "0x1234"], ["the wrong prefix", "cosmos1abcdefghijklmnopqrstuvwxyz0123456789ab"]] as const) {
    test(`SCN-03 rejects ${label} with a clear error and stores nothing`, async ({ page }) => {
      const before = runCount();
      await page.goto("/app");
      await address(page).fill(value);
      await page.getByRole("button", { name: "Scan", exact: true }).click();
      await expect(page.locator('.panel[role="alert"]')).toHaveText("expected a qor1… or 0x… account address");
      await expect(page.getByText("Reachable with the classical key alone")).toHaveCount(0);
      expect(runCount()).toBe(before);
    });
  }

  test("SCN-04 the meter equals an independent read of the chain", async ({ liveRun }) => {
    const a = liveRun.address as string;
    const [bal, pqc, win] = await Promise.all([
      rest(`/cosmos/bank/v1beta1/balances/${a}`),
      rest(`/qorechain/pqc/v1/account/${a}`),
      rest(`/qorechain/pqc/v1/evm_window/${a}`),
    ]);
    const balance = BigInt(bal?.balances?.find((b: any) => b.denom === "uqor")?.amount ?? "0");
    let expected = 0n;
    if (!pqc?.found) expected = balance;
    else if (win?.live && BigInt(win.remaining_txs) > 0n) {
      const left = BigInt(win.remaining_value);
      expected = left < balance ? left : balance;
    }
    expect(liveRun.exposure.reachableUqor).toBe(expected);
    expect(liveRun.advice.paths.some((p: any) => p.id === "open-window")).toBe(!!(win?.live && BigInt(win.remaining_txs) > 0n));
  });

  test("SCN-05 a reload brings the run back from the server", async ({ page, liveRun }) => {
    await page.goto(`/app?run=${liveRun.id}`);
    await expect(page.getByText("Reachable with the classical key alone")).toBeVisible();
    await expect(address(page)).toHaveValue(liveRun.address);
    await expect(page.getByText(qor(liveRun.exposure.reachableUqor), { exact: false }).first()).toBeVisible();
    await page.reload();
    await expect(page.getByText("Reachable with the classical key alone")).toBeVisible();
    await page.getByRole("tab", { name: "Crew room" }).click();
    await expect(page.getByText(/of 3 auditors signed/)).toBeVisible();
  });

  test("SCN-05b an unknown run id in the URL is ignored, not a crash", async ({ page }) => {
    await page.goto(`/app?run=0x${"0".repeat(64)}`);
    await expect(address(page)).toBeVisible();
    await expect(page.getByText("Reachable with the classical key alone")).toHaveCount(0);
    await expect.poll(() => new URL(page.url()).searchParams.has("run")).toBe(false);
    const missing = await api(`/runs/0x${"0".repeat(64)}`);
    expect(missing.status).toBe(400);
  });
});
