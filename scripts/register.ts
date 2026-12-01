// Register the owner's ML-DSA-87 key, fund the other project accounts from the
// owner (testnet faucet money), then register their keys. Safe to re-run.
import {
  buildRegisterPqcKeyMsg,
  clearPqcStatusCache,
  fetchPqcStatus,
  signProofOfPossession,
  type UnifiedAccount,
} from "@qorechain/sdk";
import { CHAIN_ID, REST, formatQor, rest } from "../packages/core/src/net.ts";
import { ROLES, loadAccount, type Role } from "../packages/core/src/keys.ts";
import { accepted, sendNative } from "../packages/core/src/tx.ts";

const ALLOCATION: Partial<Record<Role, bigint>> = {
  inventory: 6_000_000n,
  drill: 4_000_000n,
  planner: 15_000_000n,
  "auditor-a": 1_000_000n,
  "auditor-b": 1_000_000n,
  "auditor-c": 1_000_000n,
  patcher: 4_000_000n,
  twin: 10_000_000n,
  spender: 4_000_000n,
};

const balance = async (address: string) => {
  const b = await rest<{ balances: { denom: string; amount: string }[] }>(`/cosmos/bank/v1beta1/balances/${address}`);
  return BigInt(b?.balances.find((x) => x.denom === "uqor")?.amount ?? "0");
};

async function register(role: Role, account: UnifiedAccount) {
  clearPqcStatusCache();
  const status = await fetchPqcStatus({ rest: REST, address: account.cosmos });
  if (status.registered) return console.log(`${role}: key already registered`);
  const proofOfPossession = signProofOfPossession({ chainId: CHAIN_ID, account: account.cosmos, keypair: account.pqc });
  const msg = buildRegisterPqcKeyMsg(account.cosmos, { pqcKeypair: account.pqc, proofOfPossession });
  // Registration is the one message the chain accepts signed classically.
  const r = await sendNative(account, [msg], { mode: "classical" });
  console.log(`${role}: register ${accepted(r) ? "ok" : `FAILED code ${r.code} ${r.rawLog}`}  ${r.txHash}`);
}

const owner = await loadAccount("owner");
const funds = await balance(owner.cosmos);
console.log(`owner ${owner.cosmos} holds ${formatQor(funds)} QOR`);
if (funds === 0n) throw new Error("fund the owner address from the testnet faucet first");
await register("owner", owner);

for (const role of ROLES) {
  const want = ALLOCATION[role];
  if (!want) continue;
  const account = await loadAccount(role);
  if ((await balance(account.cosmos)) < want / 2n) {
    const r = await sendNative(owner, [
      {
        typeUrl: "/cosmos.bank.v1beta1.MsgSend",
        value: {
          fromAddress: owner.cosmos,
          toAddress: account.cosmos,
          amount: [{ denom: "uqor", amount: want.toString() }],
        },
      },
    ]);
    console.log(`${role}: fund ${formatQor(want)} QOR ${accepted(r) ? "ok" : `FAILED ${r.rawLog}`}  ${r.txHash}`);
  }
  await register(role, account);
}
