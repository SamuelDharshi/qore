import { test } from "node:test";
import assert from "node:assert/strict";
import { startRun, type Call } from "../src/run.ts";
import { abstains, approves, crew, newAddress } from "./harness.ts";

process.env.EVAC_DEPLOYMENT = "does-not-exist.json";

test("an honest plan gets three auditor signatures", async () => {
  const [owner, safe] = [await newAddress(), await newAddress()];
  const { call } = await crew(new Set([owner, safe]), { verdict: () => approves });
  const run = await startRun(call, { address: owner, destination: safe });
  assert.equal(run.approvals, 3);
  assert.equal(run.signable, true);
});

test("a fooled planner cannot get an injected destination signed", async () => {
  const [owner, safe, evil] = [await newAddress(), await newAddress(), await newAddress()];
  // Even auditors whose models say yes to everything cannot pass the deterministic checks.
  const { call } = await crew(new Set([owner, safe]), { verdict: () => approves, suggest: () => evil });
  const run = await startRun(call, { address: owner, destination: safe });
  assert.equal(run.bundle.destination?.address, evil);
  assert.equal(run.approvals, 0);
  assert.equal(run.signable, false);
});

test("auditors that cannot answer abstain, and one signature is not enough", async () => {
  const owner = await newAddress();
  const { call } = await crew(new Set([owner]), { verdict: (role) => (role === "auditor-c" ? approves : abstains) });
  const run = await startRun(call, { address: owner });
  assert.equal(run.approvals, 1);
  assert.equal(run.signable, false);
});

test("an auditor refuses a bundle changed after the planner signed it", async () => {
  const owner = await newAddress();
  const { call } = await crew(new Set([owner]), { verdict: () => approves });
  const tampering = ((role: Parameters<Call>[0], task: Parameters<Call>[1], input: any) =>
    call(role, task, task === "audit" ? { ...input, bundle: { ...input.bundle, amountUqor: "999" } } : input)) as Call;
  const run = await startRun(tampering, { address: owner });
  assert.equal(run.approvals, 0);
  assert.match(run.audits[0]!.problems.join(), /bundle was changed/);
});
