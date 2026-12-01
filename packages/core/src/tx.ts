// Native-lane signing and broadcasting that always produces evidence: either an
// included transaction (hash + height + code) or an admission rejection
// (code, raw log, hash of the exact bytes, height at the time).
import { createHash } from "node:crypto";
import { EthNativeSigner, type UnifiedAccount } from "@qorechain/sdk";
import type { EncodeObject } from "@cosmjs/proto-signing";
import { CHAIN_ID, REST, RPC, latestHeight, rest } from "./net.ts";

export interface TxRecord {
  kind: "included" | "admission-rejected" | "unconfirmed";
  txHash: string;
  code: number;
  rawLog: string;
  height: number;
  at: string;
}

export const accepted = (r: TxRecord) => r.kind === "included" && r.code === 0;

export async function accountSequence(address: string): Promise<{ accountNumber: bigint; sequence: bigint }> {
  const body = await rest<{ account: Record<string, unknown> }>(`/cosmos/auth/v1beta1/accounts/${address}`);
  if (!body) throw new Error(`${address} does not exist on chain yet: fund it from the testnet faucet`);
  const acc = (body.account.base_account ?? body.account) as Record<string, string>;
  return { accountNumber: BigInt(acc.account_number ?? "0"), sequence: BigInt(acc.sequence ?? "0") };
}

async function rpc<T>(method: string, params: Record<string, unknown>): Promise<T> {
  const res = await fetch(RPC, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(30_000),
  });
  const body = (await res.json()) as { result?: T; error?: { message: string; data?: string } };
  if (!body.result) throw new Error(`${method}: ${body.error?.message} ${body.error?.data ?? ""}`);
  return body.result;
}

export async function broadcastBytes(bytes: Uint8Array): Promise<TxRecord> {
  const txHash = createHash("sha256").update(bytes).digest("hex").toUpperCase();
  const check = await rpc<{ code: number; log: string }>("broadcast_tx_sync", {
    tx: Buffer.from(bytes).toString("base64"),
  });
  const at = new Date().toISOString();
  if (check.code !== 0) {
    return { kind: "admission-rejected", txHash, code: check.code, rawLog: check.log, height: await latestHeight(), at };
  }
  for (let i = 0; i < 20; i++) {
    await new Promise((r) => setTimeout(r, 3000));
    const found = await rest<{ tx_response: { code: number; raw_log: string; height: string } }>(
      `/cosmos/tx/v1beta1/txs/${txHash}`,
    ).catch(() => undefined);
    if (found) {
      const t = found.tx_response;
      return { kind: "included", txHash, code: t.code, rawLog: t.raw_log, height: Number(t.height), at };
    }
  }
  return { kind: "unconfirmed", txHash, code: -1, rawLog: "not found after 60s", height: await latestHeight(), at };
}

export async function sendNative(
  account: UnifiedAccount,
  messages: EncodeObject[],
  opts: { mode?: "hybrid" | "classical"; gas?: number; memo?: string } = {},
): Promise<TxRecord> {
  const signer = new EthNativeSigner(account, { signMode: opts.mode ?? "hybrid", rest: REST });
  const { accountNumber, sequence } = await accountSequence(account.cosmos);
  const gas = opts.gas ?? 800_000;
  // The network switches sign-bytes versions at its own upgrade height.
  const signBytesVersion = await signer.resolveSignBytesVersion(CHAIN_ID);
  const signed = await signer.sign({
    chainId: CHAIN_ID,
    signBytesVersion,
    accountNumber,
    sequence,
    memo: opts.memo,
    messages,
    fee: { amount: [{ denom: "uqor", amount: String(Math.ceil(gas * 0.15)) }], gas: String(gas) },
  });
  return broadcastBytes(signed.txRawBytes);
}
