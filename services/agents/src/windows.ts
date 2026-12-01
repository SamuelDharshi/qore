// Keeps the crew's EVM windows open. A window lasts at most 17,280 blocks (about seven
// hours) and a scan spends about six of its transactions, so a server that runs by
// itself has to reopen them. Each account opens its own window, signed with its own key,
// and only ever for the ledger and the factory.
import { evmWindowCost } from "@qorechain/evm";
import { openEvmWindowMsg } from "@qorechain/sdk";
import { accepted, deployment, loadAccount, rest, sendNative, type Role } from "../../../packages/core/src/index.ts";
import { loadDirectory } from "./crew.ts";

const CREW: Role[] = ["planner", "inventory", "drill", "patcher"];
/** A scan needs about six transactions; keep room for several. */
const MIN_TXS = 12;
/** Do not start a scan with less than about 40 minutes of window left. */
const MIN_BLOCKS = 1_500;
const OPEN_TXS = 500n;
const OPEN_BLOCKS = 17_280n;
const RECHECK_MS = 60_000;

interface WindowStatus {
  live: boolean;
  remaining_txs: string;
  remaining_blocks: string;
}

export const windowIsHealthy = (w: WindowStatus | undefined): boolean =>
  !!w?.live && Number(w.remaining_txs) >= MIN_TXS && Number(w.remaining_blocks) >= MIN_BLOCKS;

let checkedAt = 0;
let inflight: Promise<Role[]> | undefined;

/** Opens a window for every crew account that needs one. Resolves with the roles it opened. */
export function ensureCrewWindows(): Promise<Role[]> {
  if (inflight) return inflight;
  if (Date.now() - checkedAt < RECHECK_MS) return Promise.resolve([]);
  inflight = (async () => {
    const opened: Role[] = [];
    const d = deployment();
    if (!d) return opened;
    const directory = await loadDirectory();
    for (const role of CREW) {
      const address = directory[role]?.cosmos;
      if (!address) continue;
      const status = await rest<WindowStatus>(`/qorechain/pqc/v1/evm_window/${address}`);
      if (windowIsHealthy(status)) continue;
      const account = await loadAccount(role);
      const record = await sendNative(account, [
        openEvmWindowMsg({
          sender: account.cosmos,
          blocks: OPEN_BLOCKS,
          maxTxs: OPEN_TXS,
          maxValue: evmWindowCost({ gas: 3_000_000n, maxFeePerGas: 250_000_000_000n }) * OPEN_TXS,
          allowedTargets: [d.ledger, d.factory],
        }),
      ]);
      if (!accepted(record)) throw new Error(`could not open the ${role} window: ${record.rawLog}`);
      opened.push(role);
      // the new window takes a block or two to be seen by EVM admission
      await new Promise((resolve) => setTimeout(resolve, 6_000));
    }
    checkedAt = Date.now();
    return opened;
  })().finally(() => {
    inflight = undefined;
  });
  return inflight;
}
