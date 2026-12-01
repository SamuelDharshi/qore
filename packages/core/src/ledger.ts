// EVM-lane access to the deployed contracts. Every send needs the sender to
// have a registered ML-DSA-87 key and a live window.
import { existsSync, readFileSync } from "node:fs";
import { createPublicClient, createWalletClient, http, parseAbi, parseEventLogs, type Address, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import type { UnifiedAccount } from "@qorechain/sdk";
import { diana } from "./drill.ts";

export interface Deployment {
  ledger: Address;
  factory: Address;
  token: Address;
  sink: Address;
}

export function deployment(): Deployment | null {
  const file = process.env.EVAC_DEPLOYMENT ?? "deployments/diana.json";
  if (!existsSync(file)) return null;
  const d = JSON.parse(readFileSync(file, "utf8")) as Partial<Deployment>;
  return d.ledger && d.factory && d.token && d.sink ? (d as Deployment) : null;
}

const ORDER =
  "(uint8 v, bytes32 runId, bytes32 task, bytes32 parentHash, address issuer, address holder, bytes32 inputHash, bytes32 outputHash, uint256 budget, uint64 expiry, uint64 nonce)";

export const ledgerAbi = parseAbi([
  `function registerHop(${ORDER} order, bytes sig) returns (bool)`,
  "function approvePlan(bytes32 runId, bytes32 planHash, address destination, bytes[3] sigs) returns (bool)",
  "function recordDrill(bytes32 runId, uint8 phase, bytes32 rowHash) returns (bool)",
  "function setCrewKey(address account, bool allowed, bytes ownerKey, bytes sig) returns (bool)",
  "function setAuditors(address[3] next, bytes ownerKey, bytes sig) returns (bool)",
  "function adminMessage(bytes32 actionHash) view returns (bytes)",
  "function planApproved(bytes32) view returns (bool)",
  "event HopRegistered(bytes32 indexed orderHash, bytes32 indexed runId, address indexed issuer, address holder)",
  "event PlanApproved(bytes32 indexed runId, bytes32 indexed planHash, address destination, uint8 signatures)",
  "event Refused(bytes32 indexed id, address indexed subject, uint8 reason)",
  "event DrillRow(bytes32 indexed runId, uint8 indexed phase, bytes32 rowHash)",
  "event CrewKeySet(address indexed account, bool allowed)",
  "event AuditorsSet(address[3] auditors)",
]);

export const publicClient = () => createPublicClient({ chain: diana, transport: http() });

export const privateKeyHex = (account: UnifiedAccount): Hex =>
  (account.privateKey.startsWith("0x") ? account.privateKey : `0x${account.privateKey}`) as Hex;

export const walletFor = (account: UnifiedAccount) =>
  createWalletClient({ account: privateKeyToAccount(privateKeyHex(account)), chain: diana, transport: http() });

/**
 * Gas limits, about twice what each call really needs (measured with eth_estimateGas:
 * registerHop 314k, approvePlan with three signatures 636k). The chain charges at least
 * half the limit, so an oversized limit is paid for even when it is not used.
 */
const GAS: Record<string, bigint> = {
  registerHop: 650_000n,
  approvePlan: 1_300_000n,
  recordDrill: 200_000n,
  setCrewKey: 1_200_000n,
  setAuditors: 1_200_000n,
};

export interface Anchor {
  /** "accepted" / "refused" come from the contract's own events. */
  status: "accepted" | "refused" | "failed" | "off-chain";
  txHash?: Hex;
  detail?: string;
}

/** Call a ledger function and report what the contract decided. */
export async function anchor(account: UnifiedAccount, functionName: string, args: readonly unknown[]): Promise<Anchor> {
  const d = deployment();
  if (!d) return { status: "off-chain", detail: "contracts are not deployed yet" };
  try {
    const hash = await walletFor(account).writeContract({
      address: d.ledger,
      abi: ledgerAbi,
      functionName: functionName as never,
      args: args as never,
      gas: GAS[functionName] ?? 3_000_000n,
    });
    const receipt = await publicClient().waitForTransactionReceipt({ hash, timeout: 60_000 });
    if (receipt.status !== "success") return { status: "failed", txHash: hash, detail: "reverted" };
    const events = parseEventLogs({ abi: ledgerAbi, logs: receipt.logs });
    const refused = events.find((e) => e.eventName === "Refused");
    if (refused) {
      return { status: "refused", txHash: hash, detail: `reason ${(refused.args as { reason: number }).reason}` };
    }
    return { status: "accepted", txHash: hash };
  } catch (e) {
    return { status: "failed", detail: e instanceof Error ? e.message.split("\n")[0] : String(e) };
  }
}
