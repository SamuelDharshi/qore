import { test, expect, api, receipt, deployments, REFUSED_TOPIC } from "./helpers";

const ZERO32 = `0x${"0".repeat(64)}`;

test.describe("CRW: crew room and the on-chain ledger", () => {
  test("CRW-01 the quorum rule holds: 2 of 3 signatures <=> signable <=> ledger accepted", async ({ page, liveRun }) => {
    const signed = liveRun.audits.filter((a: any) => a.approve && a.signature).length;
    expect(liveRun.approvals).toBe(signed);
    expect(liveRun.signable).toBe(signed >= 2 && liveRun.bundle.messages.length > 0);
    if (liveRun.signable) expect(liveRun.ledger.status).toBe("accepted");
    else expect(["refused", "failed"]).toContain(liveRun.ledger?.status);
    // an auditor that cannot answer abstains: it never counts as a yes
    for (const a of liveRun.audits) if (a.verdict?.abstained) expect(a.approve).toBe(false);

    await page.goto(`/app?run=${liveRun.id}`);
    await page.getByRole("tab", { name: "Crew room" }).click();
    await expect(page.getByText(`${liveRun.approvals} of 3 auditors signed`)).toBeVisible();
    await expect(page.locator(".grid .panel").filter({ hasText: /auditor-[abc]\s*(signed|refused|abstained)/ })).toHaveCount(3);
  });

  test("CRW-02 work orders form a chain where authority only shrinks", async ({ liveRun }) => {
    const orders = liveRun.orders.map((o: any) => o.handoff.order);
    expect(orders).toHaveLength(5);
    const byHash = new Map(orders.map((o: any) => [o.hash, o]));
    const roots = orders.filter((o: any) => o.order.parentHash === ZERO32);
    expect(roots).toHaveLength(1);
    for (const o of orders) {
      if (o.order.parentHash === ZERO32) continue;
      const parent: any = byHash.get(o.order.parentHash);
      expect(parent, "every child names a parent from the same run").toBeTruthy();
      expect(BigInt(o.order.budget)).toBeLessThanOrEqual(BigInt(parent.order.budget));
      expect(BigInt(o.order.expiry)).toBeLessThanOrEqual(BigInt(parent.order.expiry));
      expect(o.order.runId).toBe(parent.order.runId);
    }
    expect(o0(orders).order.budget).toBe("5000000");
  });

  test("CRW-03 every anchored order and the plan approval exist on chain, from the ledger", async ({ liveRun }) => {
    const ledger = deployments().ledger.toLowerCase();
    const anchors = liveRun.orders.map((o: any) => o.handoff.anchor);
    for (const a of anchors) {
      expect(a.status, `work order was not accepted: ${a.detail}`).toBe("accepted");
      const r = await receipt(a.txHash);
      expect(r.status).toBe("0x1");
      expect(r.to.toLowerCase()).toBe(ledger);
      expect(r.logs.some((l: any) => l.address.toLowerCase() === ledger && l.topics[0] !== REFUSED_TOPIC)).toBe(true);
    }
    if (liveRun.ledger?.txHash) {
      const r = await receipt(liveRun.ledger.txHash);
      expect(r.status).toBe("0x1");
      const refused = r.logs.some((l: any) => l.topics[0] === REFUSED_TOPIC);
      expect(refused).toBe(liveRun.ledger.status === "refused");
    }
  });

  test("CRW-04 a destination with no post-quantum key is refused by every auditor and by the ledger", async ({ page, plantedRun }) => {
    expect(plantedRun.bundle.destination.possessionProven).toBe(false);
    expect(plantedRun.approvals).toBe(0);
    expect(plantedRun.signable).toBe(false);
    for (const a of plantedRun.audits) {
      expect(a.approve).toBe(false);
      expect(a.problems.join(" ")).toContain("no proven post-quantum key");
    }
    expect(plantedRun.ledger.status).toBe("refused");
    const r = await receipt(plantedRun.ledger.txHash);
    const log = r.logs.find((l: any) => l.topics[0] === REFUSED_TOPIC);
    expect(parseInt(log.data, 16)).toBe(13); // DestinationUnproven

    await page.goto(`/app?run=${plantedRun.id}`);
    await page.getByRole("tab", { name: "Crew room" }).click();
    await expect(page.getByText("0 of 3 auditors signed")).toBeVisible();
    await expect(page.getByText(/no proven post-quantum key/).first()).toBeVisible();
  });
});

const o0 = (orders: any[]) => orders.find((o) => o.order.parentHash === ZERO32);

test.describe("EVC: evacuate", () => {
  test("EVC-01 the bundle matches what the scan found", async ({ page, liveRun }) => {
    const f = liveRun.exposure.facts;
    const types: string[] = liveRun.bundle.messages.map((m: any) => m.typeUrl);
    expect(types.filter((t) => t.endsWith("MsgCloseEVMWindow")).length).toBe(f.window.live ? 1 : 0);
    expect(types.filter((t) => t.endsWith("MsgRevoke")).length).toBe(f.grants.length);
    expect(types.filter((t) => t.endsWith("MsgRevokeAllowance")).length).toBe(f.feeGrants.length);
    const send = liveRun.bundle.messages.find((m: any) => m.typeUrl.endsWith("MsgSend"));
    expect(send).toBeTruthy();
    expect(BigInt(liveRun.bundle.amountUqor)).toBe(f.balanceUqor - 1_000_000n); // one QOR stays for the fee
    expect(liveRun.bundle.messages.length).toBeLessThanOrEqual(32);
    expect(liveRun.bundle.planHash).toMatch(/^0x[0-9a-f]{64}$/);

    await page.goto(`/app?run=${liveRun.id}`);
    await page.getByRole("tab", { name: "Evacuate" }).click();
    await expect(page.getByText(`The bundle (${liveRun.bundle.messages.length} messages)`)).toBeVisible();
    for (const m of liveRun.bundle.messages) await expect(page.getByText(m.summary)).toBeVisible();
  });

  test("EVC-02 Sign stays off when the plan is not approved", async ({ page, plantedRun }) => {
    await page.goto(`/app?run=${plantedRun.id}`);
    await page.getByRole("tab", { name: "Evacuate" }).click();
    await expect(page.getByRole("button", { name: "Sign once in QoreX" })).toBeDisabled();
    await expect(page.getByText("Blocked: fewer than 2 auditors signed.")).toBeVisible();
  });

  test("EVC-03 signing without the wallet fails gracefully and sends nothing", async ({ page, liveRun }) => {
    test.skip(!liveRun.signable, "needs two real auditor signatures; the models were unavailable");
    await page.goto(`/app?run=${liveRun.id}`);
    await page.getByRole("tab", { name: "Evacuate" }).click();
    const sign = page.getByRole("button", { name: "Sign once in QoreX" });
    await expect(sign).toBeEnabled();
    await sign.click();
    await expect(page.locator('.panel[role="alert"]')).toHaveText("QoreX is not installed in this browser.");
    const run = await api(`/runs/${liveRun.id}`);
    expect(run.body.signed).toBeUndefined();
  });

  test("EVC-04 only this run's real transaction can be recorded as signed", async ({ liveRun }) => {
    const base = `/runs/${liveRun.id}/signed`;
    const garbage = await api(base, { json: { txHash: "not-a-hash" } });
    expect(garbage.status).toBe(400);
    expect(garbage.body.error).toContain("bad tx hash");

    const missing = await api(base, { json: { txHash: "A".repeat(64) } });
    expect(missing.status).toBe(400);
    expect(missing.body.error).toContain("not on chain yet");

    // a real, successful transaction on the chain that is NOT this bundle
    const other = deployments().transactions.window;
    const wrong = await api(base, { json: { txHash: other } });
    expect(wrong.status).toBe(400);
    expect(wrong.body.error).toContain("not this run's bundle");

    const after = await api(`/runs/${liveRun.id}`);
    expect(after.body.signed).toBeUndefined();
  });
});
