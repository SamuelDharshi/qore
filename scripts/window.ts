// pnpm window <role> status | scoped | close
// "scoped" limits the account's EVM window to EvacLedger and the Factory.
// maxValue must be above 0 on this chain (it also covers gas), so it is sized
// to the fees of maxTxs transactions.
import { closeEvmWindowMsg, openEvmWindowMsg } from "@qorechain/sdk";
import { evmWindowCost, evmWindowStatus } from "@qorechain/evm";
import { REST } from "../packages/core/src/net.ts";
import { loadAccount, type Role } from "../packages/core/src/keys.ts";
import { sendNative } from "../packages/core/src/tx.ts";
import { deployment } from "../packages/core/src/ledger.ts";

export const windowBudget = (txs: bigint, gas = 3_000_000n) =>
  evmWindowCost({ gas, maxFeePerGas: 250_000_000_000n }) * txs;

const [role, command = "status"] = process.argv.slice(2) as [Role, string];
if (role) {
  const account = await loadAccount(role);
  if (command === "status") {
    console.log(await evmWindowStatus({ rest: REST, address: account.cosmos }));
  } else if (command === "close") {
    console.log(await sendNative(account, [closeEvmWindowMsg(account.cosmos)]));
  } else if (command === "scoped") {
    const d = deployment();
    if (!d) throw new Error("deploy first: pnpm deploy:testnet");
    const maxTxs = BigInt(process.env.EVAC_WINDOW_TXS ?? "500");
    const msg = openEvmWindowMsg({
      sender: account.cosmos,
      blocks: BigInt(process.env.EVAC_WINDOW_BLOCKS ?? "17280"),
      maxTxs,
      maxValue: windowBudget(maxTxs),
      allowedTargets: [d.ledger, d.factory],
    });
    console.log(await sendNative(account, [msg]));
  } else {
    throw new Error("use: pnpm window <role> status | scoped | close");
  }
}
