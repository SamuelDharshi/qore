// Deploy to qorechain-diana from the owner account, then set the crew keys and
// auditors with ML-DSA-87 signed admin calls. Run `pnpm contracts:test` first:
// it also builds the artifacts used here.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { closeEvmWindowMsg, openEvmWindowMsg } from "@qorechain/sdk";
import { evmWindowCost } from "@qorechain/evm";
import { encodeAbiParameters, keccak256, type Address, type Hex } from "viem";
import { loadAccount } from "../packages/core/src/keys.ts";
import { accepted, sendNative } from "../packages/core/src/tx.ts";
import { anchor, ledgerAbi, publicClient, walletFor } from "../packages/core/src/ledger.ts";
import { hex, signMessage } from "../packages/core/src/orders.ts";

const artifact = (file: string, name: string) => {
  const a = JSON.parse(readFileSync(`contracts/out/${file}.sol/${name}.json`, "utf8"));
  return { abi: a.abi, bytecode: a.bytecode.object as Hex };
};

const owner = await loadAccount("owner");
const chain = publicClient();
const wallet = walletFor(owner);
const pubkey = hex(owner.pqc.publicKey);

const txs = 12n;
const opened = await sendNative(owner, [
  openEvmWindowMsg({
    sender: owner.cosmos,
    blocks: 600n,
    maxTxs: txs,
    maxValue: evmWindowCost({ gas: 4_000_000n, maxFeePerGas: 250_000_000_000n }) * txs,
  }),
]);
if (!accepted(opened)) throw new Error(`could not open a window: ${opened.rawLog}`);

const hashes: Record<string, string> = { window: opened.txHash };
async function deploy(file: string, name: string, args: unknown[] = []): Promise<Address> {
  const { abi, bytecode } = artifact(file, name);
  const hash = await wallet.deployContract({ abi, bytecode, args, gas: 4_000_000n });
  const receipt = await chain.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success" || !receipt.contractAddress) throw new Error(`${name} failed: ${hash}`);
  console.log(`${name.padEnd(12)} ${receipt.contractAddress}  ${hash}`);
  hashes[name] = hash;
  return receipt.contractAddress;
}

const out = {
  chainId: 9800,
  ledger: await deploy("EvacLedger", "EvacLedger", [keccak256(pubkey)]),
  factory: await deploy("Factory", "Factory"),
  token: await deploy("DrillTargets", "DrillToken"),
  sink: await deploy("DrillTargets", "DrillSink"),
  transactions: hashes,
};
mkdirSync("deployments", { recursive: true });
writeFileSync("deployments/diana.json", JSON.stringify(out, null, 2));

async function admin(label: string, action: Hex, functionName: string, args: unknown[]) {
  const message = await chain.readContract({
    address: out.ledger,
    abi: ledgerAbi,
    functionName: "adminMessage",
    args: [action],
  });
  const result = await anchor(owner, functionName, [...args, pubkey, signMessage(owner.pqc.secretKey, message)]);
  console.log(`${label}: ${result.status} ${result.txHash ?? result.detail}`);
  if (result.status !== "accepted") throw new Error(`${label} was not accepted`);
  hashes[label] = result.txHash!;
}

for (const role of ["inventory", "planner", "drill"] as const) {
  const evm = (await loadAccount(role)).evm as Address;
  await admin(
    `crew-${role}`,
    keccak256(encodeAbiParameters([{ type: "string" }, { type: "address" }, { type: "bool" }], ["setCrewKey", evm, true])),
    "setCrewKey",
    [evm, true],
  );
}
const auditors = await Promise.all(
  (["auditor-a", "auditor-b", "auditor-c"] as const).map(async (r) => (await loadAccount(r)).evm as Address),
);
await admin(
  "auditors",
  keccak256(
    encodeAbiParameters([{ type: "string" }, { type: "address[3]" }], ["setAuditors", auditors as [Address, Address, Address]]),
  ),
  "setAuditors",
  [auditors],
);

writeFileSync("deployments/diana.json", JSON.stringify(out, null, 2));
await sendNative(owner, [closeEvmWindowMsg(owner.cosmos)]);
console.log("done: deployments/diana.json written, owner window closed");
