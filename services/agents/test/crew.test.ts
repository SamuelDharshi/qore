import { test } from "node:test";
import assert from "node:assert/strict";
import { startRun, type Call } from "../src/run.ts";
import { crew, newAddress } from "./harness.ts";

process.env.EVAC_ALLOW_STUB = "1";
process.env.EVAC_DEPLOYMENT = "does-not-exist.json";
delete process.env.MODEL_PLANNER;
const stubs = () => {
  for (const m of ["MODEL_A", "MODEL_B", "MODEL_C"]) process.env[m] = "stub";
};

test("an honest plan gets three auditor signatures", async () => {
  stubs();
  const [owner, safe] = [await newAddress(), await newAddress()];
  const { call } = await crew(new Set([owner, safe]));
  const run = await startRun(call, { address: owner, destination: safe });
  assert.equal(run.approvals, 3);
  assert.equal(run.signable, true);
});

test("a fully fooled planner still cannot get an injected destination signed", async () => {
  stubs();
  const [owner, safe, evil] = [await newAddress(), await newAddress(), await newAddress()];
  const { call } = await crew(new Set([owner, safe]));
  // The auditors' models are stubs that always say yes: only policy refuses.
  const run = await startRun(call, { address: owner, destination: safe, simulateFooledInto: evil });
  assert.equal(run.bundle.destination?.address, evil);
  assert.equal(run.approvals, 0);
  assert.equal(run.signable, false);
});

test("auditors without a model abstain, and one signature is not enough", async () => {
  stubs();
  delete process.env.MODEL_A;
  delete process.env.MODEL_B;
  const owner = await newAddress();
  const { call } = await crew(new Set([owner]));
  const run = await startRun(call, { address: owner });
  assert.equal(run.approvals, 1);
  assert.equal(run.signable, false);
});

test("an auditor refuses a bundle changed after the planner signed it", async () => {
  stubs();
  const owner = await newAddress();
  const { call } = await crew(new Set([owner]));
  const tampering = ((role: Parameters<Call>[0], task: Parameters<Call>[1], input: any) =>
    call(role, task, task === "audit" ? { ...input, bundle: { ...input.bundle, amountUqor: "999" } } : input)) as Call;
  const run = await startRun(tampering, { address: owner });
  assert.equal(run.approvals, 0);
  assert.match(run.audits[0]!.problems.join(), /bundle was changed/);
});
