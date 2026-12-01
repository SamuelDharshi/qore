import dianaJson from "../data/diana.json";
import drillJson from "../data/drill.json";

export const EXPLORER = "https://explore.qore.network";
export const txUrl = (hash: string) => `${EXPLORER}/tx/${hash}?network=testnet`;
export const addressUrl = (address: string) => `${EXPLORER}/address/${address}?network=testnet`;
export const short = (value: string) => `${value.slice(0, 8)}…${value.slice(-6)}`;

export interface Deployed {
  ledger: string;
  factory: string;
  transactions: Record<string, string>;
}

/** What `pnpm deploy:testnet` wrote (copied here by `pnpm sync:web`), or null before the first deployment. */
export function deployed(): Deployed | null {
  const d = dianaJson as unknown as Deployed;
  return d?.ledger && d?.factory ? d : null;
}

export interface DrillRow {
  attack: string;
  refused: boolean;
  record: { kind: string; txHash?: string; code?: number };
}
export interface DrillJson {
  twin: string;
  hardening: string | null;
  before: { meterUqor: string; rows: DrillRow[] };
  after: { meterUqor: string; rows: DrillRow[] };
}

/** The last real drill on the twin (scripts/drill-live.ts), or null. */
export function lastDrill(): DrillJson | null {
  const d = drillJson as unknown as DrillJson;
  return d?.before ? d : null;
}

export const qor = (uqor: string) => `${(Number(uqor) / 1e6).toLocaleString("en-US", { maximumFractionDigits: 3 })} QOR`;

export const ATTACK_LABEL: Record<string, string> = {
  "native-send": "Send with the classical key",
  "open-window": "Open an EVM window",
  "evm-send": "Send from EVM",
  "token-approve": "Approve a token",
  "drain-call": "Drain call",
  "delegation-7702": "EIP-7702 delegation",
};
