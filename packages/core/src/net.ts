// Testnet only. These are deliberately not configurable to a mainnet chain id.
export const CHAIN_ID = "qorechain-diana";
export const EVM_CHAIN_ID = 9800;
export const REST = process.env.QORE_REST_URL?.trim() || "https://api-testnet.qore.host";
export const RPC = process.env.QORE_RPC_URL?.trim() || "https://rpc-testnet.qore.host";
export const EVM_RPC = process.env.QORE_EVM_RPC_URL?.trim() || "https://evm-testnet.qore.host";
export const EXPLORER = "https://explore.qore.network";

export const WEI_PER_UQOR = 10n ** 12n;
export const formatQor = (uqor: bigint): string => {
  const whole = uqor / 1_000_000n;
  const frac = (uqor % 1_000_000n).toString().padStart(6, "0").replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : `${whole}`;
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** GET a REST path. A 404 is "nothing there". A slow or failing node is retried a
 *  few times, then reported as an error, so an outage is never read as "no exposure". */
export async function rest<T>(path: string): Promise<T | undefined> {
  const attempts = 4;
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(`${REST}${path}`, { signal: AbortSignal.timeout(45_000) });
      if (res.status === 404) return undefined;
      if (res.status >= 500 && attempt < attempts) {
        await sleep(1500 * attempt);
        continue;
      }
      if (!res.ok) throw new Error(`The chain's API answered HTTP ${res.status} for ${path}.`);
      return (await res.json()) as T;
    } catch (e) {
      const transient = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError" || e instanceof TypeError);
      if (transient && attempt < attempts) {
        await sleep(1500 * attempt);
        continue;
      }
      if (transient) throw new Error(`The chain's API did not answer in time for ${path}. Try again in a moment.`);
      throw e;
    }
  }
}

export async function latestHeight(): Promise<number> {
  const b = await rest<{ block: { header: { height: string } } }>("/cosmos/base/tendermint/v1beta1/blocks/latest");
  if (!b) throw new Error("no latest block");
  return Number(b.block.header.height);
}
