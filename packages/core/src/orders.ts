// ML-DSA-87-signed work orders. The byte layout mirrors EvacLedger.sol exactly.
import { pqcSign, pqcVerify } from "@qorechain/sdk";
import { encodeAbiParameters, keccak256, stringToHex, type Address, type Hex } from "viem";
import { EVM_CHAIN_ID } from "./net.ts";

export interface Order {
  v: 1;
  runId: Hex;
  task: Hex;
  parentHash: Hex;
  issuer: Address;
  holder: Address;
  inputHash: Hex;
  outputHash: Hex;
  budget: bigint;
  expiry: bigint;
  nonce: bigint;
}

export interface SignedOrder {
  /** bigint fields as decimal strings, so it survives JSON. */
  order: Record<keyof Order, string | number>;
  hash: Hex;
  signature: Hex;
  pubkey: Hex;
  task: string;
}

export const ZERO32: Hex = `0x${"00".repeat(32)}`;
export const ZERO_ADDRESS: Address = `0x${"00".repeat(20)}`;

export const ORDER_COMPONENTS = [
  { name: "v", type: "uint8" },
  { name: "runId", type: "bytes32" },
  { name: "task", type: "bytes32" },
  { name: "parentHash", type: "bytes32" },
  { name: "issuer", type: "address" },
  { name: "holder", type: "address" },
  { name: "inputHash", type: "bytes32" },
  { name: "outputHash", type: "bytes32" },
  { name: "budget", type: "uint256" },
  { name: "expiry", type: "uint64" },
  { name: "nonce", type: "uint64" },
] as const;

export const taskId = (name: string): Hex => keccak256(stringToHex(name));
export const hashJson = (value: unknown): Hex => keccak256(stringToHex(canonical(value)));

/** JSON with sorted keys and bigint support, so equal values hash equally. */
export function canonical(value: unknown): string {
  if (typeof value === "bigint") return JSON.stringify(value.toString());
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`)
      .join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

export function hashOrder(order: Order): Hex {
  return keccak256(encodeAbiParameters([{ type: "tuple", components: ORDER_COMPONENTS }], [order]));
}

export function orderMessage(ledger: Address, orderHash: Hex): Hex {
  return encodeAbiParameters(
    [{ type: "string" }, { type: "uint256" }, { type: "address" }, { type: "bytes32" }],
    ["EVAC/1", BigInt(EVM_CHAIN_ID), ledger, orderHash],
  );
}

export function planMessage(ledger: Address, runId: Hex, planHash: Hex, destination: Address): Hex {
  return encodeAbiParameters(
    [
      { type: "string" },
      { type: "uint256" },
      { type: "address" },
      { type: "bytes32" },
      { type: "bytes32" },
      { type: "address" },
    ],
    ["EVAC/1/PLAN", BigInt(EVM_CHAIN_ID), ledger, runId, planHash, destination],
  );
}

export const bytes = (hex: Hex): Uint8Array => Uint8Array.from(Buffer.from(hex.slice(2), "hex"));
export const hex = (b: Uint8Array): Hex => `0x${Buffer.from(b).toString("hex")}`;

export const signMessage = (secretKey: Uint8Array, message: Hex): Hex => hex(pqcSign(secretKey, bytes(message)));
export const verifyMessage = (pubkey: Hex, message: Hex, signature: Hex): boolean => {
  try {
    return pqcVerify(bytes(pubkey), bytes(message), bytes(signature));
  } catch {
    return false;
  }
};

export function signOrder(
  order: Order,
  task: string,
  ledger: Address,
  keypair: { publicKey: Uint8Array; secretKey: Uint8Array },
): SignedOrder {
  const hash = hashOrder(order);
  return {
    order: { ...order, budget: order.budget.toString(), expiry: order.expiry.toString(), nonce: order.nonce.toString() },
    hash,
    task,
    signature: signMessage(keypair.secretKey, orderMessage(ledger, hash)),
    pubkey: hex(keypair.publicKey),
  };
}

export function parseOrder(raw: SignedOrder["order"]): Order {
  return {
    ...(raw as unknown as Order),
    v: 1,
    budget: BigInt(raw.budget),
    expiry: BigInt(raw.expiry),
    nonce: BigInt(raw.nonce),
  };
}

/** The off-chain mirror of registerHop. Returns the reason it must be refused,
 *  or undefined. `expectedPubkey` comes from the chain or a trusted keystore,
 *  never from the order itself. */
export function checkOrder(
  signed: SignedOrder,
  ctx: { ledger: Address; expectedPubkey: Hex; parent?: SignedOrder; now: bigint },
): string | undefined {
  const order = parseOrder(signed.order);
  if (signed.order.v !== 1) return "bad version";
  const hash = hashOrder(order);
  if (hash !== signed.hash) return "hash mismatch";
  if (!verifyMessage(ctx.expectedPubkey, orderMessage(ctx.ledger, hash), signed.signature)) return "bad signature";
  if (order.expiry <= ctx.now) return "expired";
  if (order.parentHash !== ZERO32) {
    if (!ctx.parent || ctx.parent.hash !== order.parentHash) return "unknown parent";
    const p = parseOrder(ctx.parent.order);
    if (p.holder.toLowerCase() !== order.issuer.toLowerCase()) return "issuer is not the parent's holder";
    if (p.runId !== order.runId) return "run mismatch";
    if (order.budget > p.budget) return "budget above parent";
    if (order.expiry > p.expiry) return "expiry above parent";
  }
  return undefined;
}
