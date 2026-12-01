import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { deriveUnifiedAccount, generateMnemonic } from "@qorechain/sdk";
import { encodeAbiParameters, keccak256 } from "viem";
import {
  ORDER_COMPONENTS,
  ZERO32,
  buildBundle,
  canonical,
  checkBundle,
  checkOrder,
  computeExposure,
  advise,
  hashOrder,
  hex,
  parse,
  planHashOf,
  scanContract,
  signOrder,
  stringify,
  taskId,
  type Order,
} from "../src/index.ts";
import { facts, openWindow } from "./fixtures.ts";

const account = async () => deriveUnifiedAccount(generateMnemonic(256), 0);

const order: Order = {
  v: 1,
  runId: `0x${"0".repeat(63)}1`,
  task: `0x${"0".repeat(63)}2`,
  parentHash: ZERO32,
  issuer: "0x0000000000000000000000000000000000001111",
  holder: "0x0000000000000000000000000000000000002222",
  inputHash: `0x${"0".repeat(63)}3`,
  outputHash: `0x${"0".repeat(63)}4`,
  budget: 100n,
  expiry: 2_000_000_000n,
  nonce: 7n,
};

test("order hash equals keccak256(abi.encode(fields)), as in EvacLedger", () => {
  const flat = encodeAbiParameters(
    ORDER_COMPONENTS,
    ORDER_COMPONENTS.map((c) => order[c.name]) as never,
  );
  assert.equal(hashOrder(order), keccak256(flat));
});

test("work orders: signature, attenuation and expiry", async () => {
  const a = await account();
  const ledger = "0x000000000000000000000000000000000000bEEF";
  const ctx = { ledger, expectedPubkey: hex(a.pqc.publicKey), now: 1n } as const;
  const parent = signOrder({ ...order, holder: order.issuer }, "plan", ledger, a.pqc);
  assert.equal(checkOrder(parent, ctx), undefined);
  assert.equal(checkOrder(parent, { ...ctx, now: 2_000_000_000n }), "expired");
  const other = await account();
  assert.equal(checkOrder(parent, { ...ctx, expectedPubkey: hex(other.pqc.publicKey) }), "bad signature");
  const child = (over: Partial<Order>) =>
    signOrder({ ...order, parentHash: parent.hash, task: taskId("x"), ...over }, "x", ledger, a.pqc);
  assert.equal(checkOrder(child({}), { ...ctx, parent }), undefined);
  assert.equal(checkOrder(child({ budget: 101n }), { ...ctx, parent }), "budget above parent");
  assert.equal(checkOrder(child({ expiry: 2_000_000_001n }), { ...ctx, parent }), "expiry above parent");
});

test("exposure: what the classical key alone reaches", async () => {
  const a = await account();
  assert.equal(computeExposure(facts(a.cosmos)).reachableUqor, 0n);
  const unregistered = facts(a.cosmos, { pqc: { registered: false, possessionProven: false } });
  assert.equal(computeExposure(unregistered).reachableUqor, 37_000_000n);
  assert.equal(computeExposure(facts(a.cosmos, { window: openWindow })).reachableUqor, 5_000_000n);
});

test("bundle: derived from facts, and the auditors' checks catch tampering", async () => {
  const [a, safe, evil] = [await account(), await account(), await account()];
  const exposure = computeExposure(
    facts(a.cosmos, {
      window: openWindow,
      grants: [{ grantee: evil.cosmos, msgTypeUrl: "/cosmos.bank.v1beta1.MsgSend" }],
      delegation: { consentLive: true, consentDelegate: evil.evm, currentDelegate: "" },
    }),
  );
  const bundle = buildBundle(exposure, { address: safe.cosmos, evm: safe.evm, possessionProven: true });
  assert.deepEqual(
    bundle.messages.map((m) => m.typeUrl.split(".").pop()),
    ["MsgCloseEVMWindow", "MsgRevoke", "MsgClearEVMDelegation", "MsgSend"],
  );
  assert.equal(bundle.amountUqor, "36000000");
  const ctx = { exposure, userDestinations: [safe.cosmos] };
  assert.deepEqual(checkBundle(bundle, ctx), []);

  const toEvil = buildBundle(exposure, { address: evil.cosmos, evm: evil.evm, possessionProven: false });
  assert.match(checkBundle(toEvil, ctx).join(), /not chosen by the user/);
  assert.match(checkBundle(toEvil, ctx).join(), /no proven post-quantum key/);

  // Same description, different bytes: the send secretly pays someone else.
  const swapped = structuredClone(bundle);
  swapped.messages[3]!.value = toEvil.messages[3]!.value;
  swapped.planHash = planHashOf(swapped);
  assert.match(checkBundle(swapped, ctx).join(), /bytes do not match/);

  const dropped = structuredClone(bundle);
  dropped.messages.splice(1, 1);
  dropped.planHash = planHashOf(dropped);
  assert.match(checkBundle(dropped, ctx).join(), /differ from the ones derived/);
});

test("contract scanner flags the sample vault and passes the template", () => {
  const read = (f: string) =>
    readFileSync(new URL(`../../../contracts/src/templates/${f}`, import.meta.url), "utf8");
  const bad = scanContract(read("OpenVault.sol"));
  assert.deepEqual(bad.findings.map((f) => f.id).sort(), ["eoa-admin", "fail-open-verify", "no-possession-check"]);
  assert.equal(bad.template, "GuardedVault");
  assert.deepEqual(scanContract(read("GuardedVault.sol")).findings, []);
});

test("wire format keeps bigints and canonical JSON ignores key order", () => {
  assert.equal(parse<{ a: bigint }>(stringify({ a: 2n ** 80n })).a, 2n ** 80n);
  assert.equal(canonical({ b: 1, a: [2n] }), canonical({ a: [2n], b: 1 }));
});

test("advisory: attack paths, risk level and what one signature closes", async () => {
  const a = await account();
  const clean = advise(computeExposure(facts(a.cosmos)));
  assert.equal(clean.level, "low");
  assert.deepEqual(clean.paths, []);

  const weak = advise(
    computeExposure(
      facts(a.cosmos, {
        pqc: { registered: false, possessionProven: false },
        publicKeyExposed: true,
        window: openWindow,
      }),
    ),
  );
  assert.equal(weak.level, "critical");
  assert.deepEqual(weak.paths.map((p) => p.id).sort(), ["no-pqc-key", "open-window", "public-key-exposed"]);
  assert.match(weak.summary, /3 ways in/);
  assert.match(weak.summary, /One signature closes 1/);
  assert.match(weak.summary, /2 need a step in your wallet/);

  // A registered key turns the exposed public key into a note, not a way in.
  const protectedAccount = advise(computeExposure(facts(a.cosmos, { publicKeyExposed: true })));
  assert.equal(protectedAccount.level, "medium");
  assert.equal(protectedAccount.paths[0]!.severity, "note");
});
