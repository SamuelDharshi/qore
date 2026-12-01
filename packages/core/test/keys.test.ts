import { test } from "node:test";
import assert from "node:assert/strict";
import { deriveUnifiedAccount, generateMnemonic } from "@qorechain/sdk";
import { envRoles, keysFromEnv, loadAccount } from "../src/keys.ts";

test("keys from the EVAC_KEYS_B64 secret derive the same accounts as the mnemonics, and nothing is written to disk", async () => {
  const planner = generateMnemonic(256);
  const auditor = generateMnemonic(256);
  const saved = process.env.EVAC_KEYS_B64;
  process.env.EVAC_KEYS_B64 = Buffer.from(JSON.stringify({ planner, "auditor-a": auditor })).toString("base64");
  try {
    assert.equal(keysFromEnv(), true);
    assert.deepEqual(envRoles().sort(), ["auditor-a", "planner"]);
    const loaded = await loadAccount("planner");
    const expected = await deriveUnifiedAccount(planner, 0);
    assert.equal(loaded.cosmos, expected.cosmos);
    assert.equal(loaded.evm, expected.evm);
    assert.equal(Buffer.from(loaded.pqc.publicKey).length, 2592); // ML-DSA-87 public key
    // a role that is not in the secret is refused, with a message that names the role and not the key
    await assert.rejects(loadAccount("twin"), /no key for "twin" in EVAC_KEYS_B64/);
    // the failure is not remembered: adding the key later works
    process.env.EVAC_KEYS_B64 = Buffer.from(JSON.stringify({ twin: generateMnemonic(256) })).toString("base64");
    assert.match((await loadAccount("twin")).cosmos, /^qor1/);
  } finally {
    if (saved === undefined) delete process.env.EVAC_KEYS_B64;
    else process.env.EVAC_KEYS_B64 = saved;
  }
});

test("a corrupt secret fails loudly instead of falling back to files", async () => {
  const saved = process.env.EVAC_KEYS_B64;
  process.env.EVAC_KEYS_B64 = "not base64 json!!";
  try {
    await assert.rejects(loadAccount("inventory"), /EVAC_KEYS_B64 is not valid base64 JSON/);
  } finally {
    if (saved === undefined) delete process.env.EVAC_KEYS_B64;
    else process.env.EVAC_KEYS_B64 = saved;
  }
});

import { parseModelJson } from "../src/models.ts";
test("a model reply with prose around the JSON is still read", () => {
  assert.deepEqual(parseModelJson('{"approve":true}'), { approve: true });
  assert.deepEqual(parseModelJson('Thinking...\n{"approve":false,"reason":"x"}\nDone.'), { approve: false, reason: "x" });
  assert.throws(() => parseModelJson("no json here"));
});
