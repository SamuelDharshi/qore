import { existsSync } from "node:fs";
import { test, expect, api, track, BASE } from "./helpers";

test.describe("API: the orchestrator", () => {
  test("API-01 health reports the crew is up and the contracts are deployed", async () => {
    const res = await api("/health");
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.deployed).toBe(true);
    expect(Array.isArray(res.body.lowFunds)).toBe(true);
    expect(Array.isArray(res.body.lowWindow)).toBe(true);
  });

  test("API-02 a POST that is not JSON is refused", async () => {
    for (const contentType of ["text/plain", "application/x-www-form-urlencoded", "multipart/form-data"]) {
      const res = await api("/runs", { raw: "address=x", contentType });
      expect(res.status, contentType).toBe(415);
      expect(res.body.error).toBe("send application/json");
    }
  });

  test("API-03 bad input gets a 400 with a reason, never a crash", async () => {
    const malformed = await api("/runs", { raw: "{not json" });
    expect(malformed.status).toBe(400);
    const noAddress = await api("/runs", { json: {} });
    expect(noAddress.status).toBe(400);
    const wrongType = await api("/runs", { json: { address: 12345 } });
    expect(wrongType.status).toBe(400);
    const badId = await api("/runs/not-an-id");
    expect(badId.status).toBe(400);
    const unknown = await api(`/runs/0x${"ab".repeat(32)}`);
    expect(unknown.status).toBe(400);
    expect(unknown.body.error).toBe("no such run");
    const health = await api("/health"); // still alive after all of that
    expect(health.status).toBe(200);
  });

  test("API-03b bad input is rejected before any agent runs, with a clean message", async () => {
    const before = (await import("node:fs")).readdirSync("runs").length;
    for (const json of [{ address: "hello" }, { address: 12345 }, { address: "0x1234" }, { address: "qor1" + "a".repeat(38) }]) {
      const res = await api("/runs", { json });
      expect(res.status, JSON.stringify(json)).toBe(400);
      // a well-formed address with a bad checksum gets the more specific message
      expect(res.body.error).toMatch(/^(expected a qor1… or 0x… account address|Invalid checksum for qor1a+)$/);
      expect(res.body.error).not.toMatch(/inventory|planner|patcher|auditor/);
    }
    const badDestination = await api("/runs", { json: { address: "0x" + "ab".repeat(20), destination: "nope" } });
    expect(badDestination.status).toBe(400);
    const badNote = await api("/runs", { json: { address: "0x" + "ab".repeat(20), memo: { text: "x" } } });
    expect(badNote.status).toBe(400);
    expect(badNote.body.error).toBe("the account note must be text");
    expect((await import("node:fs")).readdirSync("runs").length).toBe(before); // nothing was stored
  });

  test("API-03c a scan is started and answered at once, then read until finished", async () => {
    const t0 = Date.now();
    const started = await api("/runs", { json: { address: "0x" + "cd".repeat(20), async: true } });
    expect(started.status).toBe(200);
    expect(Date.now() - t0, "the start must not wait for the scan").toBeLessThan(10_000);
    expect(started.body.status).toBe("running");
    expect(started.body.id).toMatch(/^0x[0-9a-f]{64}$/);
    track(started.body.id);
    // while it runs, the run can already be read, and says so
    const early = await api(`/runs/${started.body.id}`);
    expect(early.status).toBe(200);
    expect(["running", "done"]).toContain(early.body.status);
    let finished: any;
    for (let i = 0; i < 240 && !finished; i++) {
      const res = await api(`/runs/${started.body.id}`);
      if (res.body.status !== "running") finished = res.body;
      else await new Promise((resolve) => setTimeout(resolve, 2500));
    }
    expect(finished?.status, `the scan did not finish: ${finished?.error}`).toBe("done");
    expect(finished.exposure.facts.address).toMatch(/^qor1/);
    expect(finished.bundle.planHash).toMatch(/^0x[0-9a-f]{64}$/);
  });

  test("API-04 path traversal in a run id cannot reach other files", async () => {
    for (const id of ["..%2f..%2fpackage.json", "..%2F..%2F.env", "%2e%2e%2f%2e%2e%2fkeys%2fpublic.json", `0x${"g".repeat(64)}`]) {
      const res = await api(`/runs/${id}`);
      expect(res.status, id).toBe(400);
      expect(res.text).not.toContain("mnemonic");
      expect(res.text).not.toContain('"name": "evac"');
    }
  });

  test("API-05 a web page on another origin cannot call the orchestrator directly", async ({ page }) => {
    test.skip(!BASE.startsWith("http://localhost"), "the direct port is only exposed in a local stack");
    await page.goto("/");
    const outcome = await page.evaluate(async () => {
      try {
        await fetch("http://127.0.0.1:8800/runs", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
        return "allowed";
      } catch {
        return "blocked";
      }
    });
    expect(outcome).toBe("blocked");
  });

  test("API-06 a run is stored: read it back unchanged, from the real store", async ({ liveRun }) => {
    const res = await api(`/runs/${liveRun.id}`);
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(liveRun.id);
    expect(res.body.bundle.planHash).toBe(liveRun.bundle.planHash);
    expect(res.body.exposure.reachableUqor).toBe(liveRun.exposure.reachableUqor);
    expect(res.body.audits.map((a: any) => a.role)).toEqual(liveRun.audits.map((a: any) => a.role));
    if (BASE.startsWith("http://localhost")) expect(existsSync(`runs/${liveRun.id}.json`)).toBe(true);
  });
});
