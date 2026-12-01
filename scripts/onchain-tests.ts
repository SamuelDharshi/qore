// pnpm exec tsx --env-file=.env scripts/onchain-tests.ts
// The ledger's safety rules, run against the DEPLOYED contract on QoreChain
// testnet with the real precompiles. Every case is a real transaction.
import { writeFileSync } from "node:fs";
import { deriveUnifiedAccount, generateMnemonic } from "@qorechain/sdk";
import { keccak256, toHex, type Address, type Hex } from "viem";
import { loadAccount } from "../packages/core/src/keys.ts";
import { anchor, deployment, type Anchor } from "../packages/core/src/ledger.ts";
import {
  ZERO32,
  ZERO_ADDRESS,
  hashOrder,
  hex,
  parseOrder,
  planMessage,
  signMessage,
  signOrder,
  taskId,
  type Order,
} from "../packages/core/src/orders.ts";
import { latestHeight } from "../packages/core/src/net.ts";

const d = deployment();
if (!d) throw new Error("deploy first: pnpm deploy:testnet");
const [planner, inventory, auditorA, auditorB, auditorC] = await Promise.all(
  (["planner", "inventory", "auditor-a", "auditor-b", "auditor-c"] as const).map(loadAccount),
);
const stranger = (await deriveUnifiedAccount(generateMnemonic(256), 0)).evm as Address; // no PQC key

const REASON = { NotCrew: 2, BadSignature: 4, Replay: 5, Expired: 6, BudgetAboveParent: 9, Quorum: 12, DestinationUnproven: 13, NotAdmin: 15 } as const;
const now = BigInt(Math.floor(Date.now() / 1000));
const rand = () => BigInt(`0x${Buffer.from(crypto.getRandomValues(new Uint8Array(6))).toString("hex")}`);
const runId = keccak256(toHex(`onchain-tests-${Date.now()}`));

const order = (issuer: { evm: string }, holder: { evm: string }, over: Partial<Order> = {}): Order => ({
  v: 1,
  runId,
  task: taskId("test"),
  parentHash: ZERO32,
  issuer: issuer.evm as Address,
  holder: holder.evm as Address,
  inputHash: ZERO32,
  outputHash: ZERO32,
  budget: 100n,
  expiry: now + 3600n,
  nonce: rand(),
  ...over,
});
const send = (who: typeof planner, o: Order, signer: typeof planner) => {
  const s = signOrder(o, "test", d.ledger, signer.pqc);
  return anchor(who, "registerHop", [parseOrder(s.order), s.signature]);
};

interface Row { name: string; expect: string; got: Anchor; pass: boolean }
const rows: Row[] = [];
const check = (name: string, expect: string, got: Anchor, ok: (g: Anchor) => boolean) => {
  const pass = ok(got);
  rows.push({ name, expect, got, pass });
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}: ${got.status} ${got.detail ?? ""} ${got.txHash ?? ""}`);
};
const refusedWith = (n: number) => (g: Anchor) => g.status === "refused" && g.detail === `reason ${n}`;

// 1. a signature from the wrong key
check("Bad signature refused", "Refused BadSignature", await send(planner, order(planner, inventory), inventory), refusedWith(REASON.BadSignature));
// 2. an issuer that is not a crew key
check("Non-crew issuer refused", "Refused NotCrew", await send(planner, order(auditorA, inventory), auditorA), refusedWith(REASON.NotCrew));
// 3. a valid order is accepted, and the same order again is refused as a replay
const parent = order(planner, inventory);
check("Valid signed order accepted", "accepted", await send(planner, parent, planner), (g) => g.status === "accepted");
check("Replay refused", "Refused Replay", await send(planner, parent, planner), refusedWith(REASON.Replay));
// 4. a child asking for more budget than its parent
check(
  "Budget above parent refused",
  "Refused BudgetAboveParent",
  await send(planner, order(inventory, planner, { parentHash: hashOrder(parent), budget: 101n }), inventory),
  refusedWith(REASON.BudgetAboveParent),
);
// 5. an expired order
check("Expired order refused", "Refused Expired", await send(planner, order(planner, inventory, { expiry: now - 10n }), planner), refusedWith(REASON.Expired));

// 6-8. plan approval
const planHash = keccak256(toHex(`plan-${runId}`));
const sign = (a: typeof planner, dest: Address) => signMessage(a.pqc.secretKey, planMessage(d.ledger, runId, planHash, dest));
check(
  "One auditor is not a quorum",
  "Refused Quorum",
  await anchor(planner, "approvePlan", [runId, planHash, ZERO_ADDRESS, [sign(auditorA, ZERO_ADDRESS), "0x", "0x"]]),
  refusedWith(REASON.Quorum),
);
check(
  "Unproven destination refused even with all 3 auditors",
  "Refused DestinationUnproven",
  await anchor(planner, "approvePlan", [runId, planHash, stranger, [sign(auditorA, stranger), sign(auditorB, stranger), sign(auditorC, stranger)]]),
  refusedWith(REASON.DestinationUnproven),
);
check(
  "Two of three auditors approve",
  "accepted",
  await anchor(planner, "approvePlan", [runId, planHash, ZERO_ADDRESS, [sign(auditorA, ZERO_ADDRESS), "0x", sign(auditorC, ZERO_ADDRESS)]]),
  (g) => g.status === "accepted",
);

// 9. an admin call signed by a key that is not the owner's
const fakeAction = keccak256(toHex("not-the-owner"));
void fakeAction;
check(
  "Admin call from a non-owner key refused",
  "Refused NotAdmin",
  await anchor(planner, "setCrewKey", [stranger, true, hex(planner.pqc.publicKey), signMessage(planner.pqc.secretKey, "0x00" as Hex)]),
  refusedWith(REASON.NotAdmin),
);

const link = (h?: string) => (h ? `[${h.slice(0, 10)}…](https://explore.qore.network/tx/${h})` : "");
const md = [
  "# On-chain test results",
  "",
  `Generated ${new Date().toISOString()} at block ${await latestHeight()} by scripts/onchain-tests.ts.`,
  `Contract: [EvacLedger](https://explore.qore.network/address/${d.ledger}) \`${d.ledger}\` on qorechain-diana, real post-quantum precompiles, no mocks.`,
  "",
  "| Case | Expected | Result | Tx |",
  "|---|---|---|---|",
  ...rows.map((r) => `| ${r.name} | ${r.expect} | ${r.pass ? "PASS" : "FAIL"} (${r.got.status}${r.got.detail ? ", " + r.got.detail : ""}) | ${link(r.got.txHash)} |`),
  "",
  `${rows.filter((r) => r.pass).length} of ${rows.length} passed.`,
  "",
].join("\n");
writeFileSync("docs/ONCHAIN_TESTS.md", md);
if (rows.some((r) => !r.pass)) process.exitCode = 1;
