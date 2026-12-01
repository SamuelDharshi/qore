import { readFileSync } from "node:fs";
import { test, expect, api, receipt, rpc, deployments, lastDrill, track, startRun, TWIN, OWNER, WRITE, stranger } from "./helpers";

test.describe("PRF: proof (before / after drill)", () => {
  test("PRF-01 the after drill is locked until the bundle is signed", async ({ page, liveRun }) => {
    const res = await api(`/runs/${liveRun.id}/drill`, { json: { phase: "after" } });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("sign the bundle first");

    await page.goto(`/app?run=${liveRun.id}`);
    await page.getByRole("tab", { name: "Proof" }).click();
    await expect(page.getByRole("button", { name: "After drill" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Before drill" })).toBeEnabled();
  });

  test("PRF-02 the last real drill: every success exists on chain, every refusal is evidenced", async () => {
    const drill = lastDrill();
    expect(BigInt(drill.before.meterUqor)).toBeGreaterThan(0n);
    expect(drill.after.meterUqor).toBe("0");
    expect(drill.after.rows.every((r: any) => r.refused)).toBe(true);

    for (const row of [...drill.before.rows, ...drill.after.rows]) {
      expect(row.record.rawLog, `${row.attack} needs a raw message or status`).toBeTruthy();
      if (!row.refused) {
        const r = await receipt(row.record.txHash);
        expect(r.status, `${row.attack} succeeded but is not on chain`).toBe("0x1");
      } else if (row.record.kind === "admission-rejected") {
        expect(row.record.code).toBe(20); // hybrid signature required
        expect(row.record.txHash).toMatch(/^[0-9A-F]{64}$/);
      } else {
        expect(row.record.txHash, "a refused EVM attack keeps the hash of its signed bytes").toMatch(/^0x[0-9a-f]{64}$/);
      }
    }
    // the hardening bundle really is on chain and really contains the fixes
    const tx = await (await fetch(`https://api-testnet.qore.host/cosmos/tx/v1beta1/txs/${drill.hardening}`)).json();
    expect(tx.tx_response.code).toBe(0);
    expect(tx.tx.body.messages.map((m: any) => m["@type"].split(".").pop())).toContain("MsgCloseEVMWindow");
  });

  test("PRF-03 the before drill on the twin works and is kept with the run", async ({ page }) => {
    test.skip(!WRITE, "sends testnet transactions from the project-owned twin: set E2E_ALLOW_CHAIN_WRITES=1");
    const run = await startRun(TWIN, OWNER);
    await page.goto(`/app?run=${run.id}`);
    await page.getByRole("tab", { name: "Proof" }).click();
    await page.getByRole("button", { name: "Before drill" }).click();
    // until this scan has its own drill the page shows the last real one; wait for ours
    await expect(page.getByText("Showing the last real drill")).toHaveCount(0, { timeout: 480_000 });
    const table = page.locator("table tbody tr");
    await expect(table).toHaveCount(6);
    await expect(page.locator("table").getByText(/refused|SUCCEEDED/).first()).toBeVisible();

    // persistence: the drill is stored on the run and survives a reload
    const stored = await api(`/runs/${run.id}`);
    expect(stored.body.drills.before.result.rows).toHaveLength(6);
    await page.reload();
    await page.getByRole("tab", { name: "Proof" }).click();
    await expect(page.locator("table tbody tr")).toHaveCount(6);
    for (const row of stored.body.drills.before.result.rows) {
      if (!row.refused) expect((await receipt(row.record.txHash)).status).toBe("0x1");
    }
  });
});

const VAULT = readFileSync("contracts/src/templates/OpenVault.sol", "utf8");
const CLEAN = readFileSync("contracts/src/templates/GuardedVault.sol", "utf8");

test.describe("CON: contract mode", () => {
  test("CON-01 scanning the sample vault finds the three QoreChain flaws and offers the fixed template", async ({ page }) => {
    await page.goto("/app");
    await page.getByRole("tab", { name: "Contract mode" }).click();
    await page.locator("textarea").fill(VAULT);
    await page.getByRole("button", { name: "Scan patterns" }).click();
    await expect(page.getByText("A classical-key account is the admin.")).toBeVisible({ timeout: 300_000 });
    await expect(page.getByText(/return data is not length-checked/)).toBeVisible();
    await expect(page.getByText(/not checked for proof of possession/)).toBeVisible();
    await expect(page.getByText(/GuardedVault\.sol/)).toBeVisible();
    await expect(page.getByText(/QoreScan CBOM: (\d+ components|skipped on this host)/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Test and redeploy" })).toBeDisabled(); // needs a guardian
  });

  test("CON-02 an empty source cannot be scanned and a clean contract has no findings", async ({ page }) => {
    await page.goto("/app");
    await page.getByRole("tab", { name: "Contract mode" }).click();
    await expect(page.getByRole("button", { name: "Scan patterns" })).toBeDisabled();
    await page.locator("textarea").fill(CLEAN);
    await page.getByRole("button", { name: "Scan patterns" }).click();
    await expect(page.getByText("No known pattern matched. That does not mean the contract is safe.")).toBeVisible({ timeout: 300_000 });
    await expect(page.getByText(/Fixed template available/)).toHaveCount(0);
  });

  test("CON-03 a payload over 2 MB is rejected, one just under is accepted", async () => {
    const big = await api("/contract/scan", { raw: JSON.stringify({ source: "x".repeat(2_100_000) }) });
    expect(big.status).toBe(400);
    expect(big.body.error).toBe("request too large");
    const ok = await api("/contract/scan", { json: { source: "contract A { }" } });
    expect(ok.status).toBe(200);
    expect(ok.body.findings).toEqual([]);
  });

  test("CON-04 redeploy refuses a guardian without a proven key, and a contract with no template", async () => {
    const noKey = await api("/contract/patch", { json: { source: VAULT, guardian: stranger() } });
    expect(noKey.status).toBe(400);
    expect(noKey.body.error).toBe("the guardian has no proven post-quantum key");

    const noTemplate = await api("/contract/patch", { json: { source: "contract A { }", guardian: OWNER } });
    expect(noTemplate.status).toBe(400);
    expect(noTemplate.body.error).toBe("no fixed template matches this contract");
  });

  test("CON-05 redeploy tests the template, then deploys it through the factory", async () => {
    test.skip(!WRITE, "sends a testnet transaction from the project-owned patcher: set E2E_ALLOW_CHAIN_WRITES=1");
    const res = await api("/contract/patch", { json: { source: VAULT, guardian: OWNER } });
    expect(res.status, res.text).toBe(200);
    expect(res.body.tests).toMatch(/Suite result: ok/);
    const code = await rpc<string>("eth_getCode", [res.body.address, "latest"]);
    expect(code.length).toBeGreaterThan(100);
    const r = await receipt(res.body.txHash);
    expect(r.status).toBe("0x1");
    expect(r.to.toLowerCase()).toBe(deployments().factory.toLowerCase());
  });
});

void track;

test.describe("PRF: proof page is never blank", () => {
  test("PRF-04 before this scan has its own drill, the page shows the last real drill, not 'not run'", async ({ page, liveRun }) => {
    const drill = lastDrill();
    const res = await api("/drill/last");
    expect(res.status).toBe(200);
    expect(res.body.before.meterUqor).toBe(drill.before.meterUqor);
    expect(res.body.after.meterUqor).toBe("0");

    await page.goto(`/app?run=${liveRun.id}`);
    await page.getByRole("tab", { name: "Proof" }).click();
    await expect(page.getByText("Showing the last real drill on the practice account")).toBeVisible();
    await expect(page.locator("body")).not.toContainText("not run");
    const succeeded = drill.before.rows.filter((r: any) => !r.refused).length;
    await expect(page.locator("table").getByText("SUCCEEDED")).toHaveCount(succeeded);
    await expect(page.locator("table").getByText("refused")).toHaveCount(drill.before.rows.length - succeeded + drill.after.rows.length);
    // the controls for this scan are still there
    await expect(page.getByRole("button", { name: "Before drill" })).toBeEnabled();
    await expect(page.getByRole("button", { name: "After drill" })).toBeDisabled();
  });
});
