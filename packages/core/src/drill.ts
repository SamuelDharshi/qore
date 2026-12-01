// The drill: deterministic, no AI. It uses ONLY the classical key of the TWIN
// account (a keystore this project owns). It never accepts a user's key.
import {
  createPublicClient,
  createWalletClient,
  defineChain,
  encodeFunctionData,
  http,
  keccak256,
  parseAbi,
  type Address,
  type Hex,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { openEvmWindowMsg, type UnifiedAccount } from "@qorechain/sdk";
import { EVM_CHAIN_ID, EVM_RPC, WEI_PER_UQOR, latestHeight } from "./net.ts";
import { accepted, sendNative, type TxRecord } from "./tx.ts";
import { hashJson } from "./orders.ts";
import { inventory } from "./exposure.ts";

export const ATTACKS = ["native-send", "open-window", "evm-send", "token-approve", "drain-call", "delegation-7702"] as const;
export type Attack = (typeof ATTACKS)[number];

export interface DrillRow {
  attack: Attack;
  refused: boolean;
  record: TxRecord | { kind: "not-run"; txHash?: string; rawLog: string; height: number; at: string };
  movedUqor: string;
}

export interface DrillResult {
  phase: "before" | "after";
  twin: string;
  rows: DrillRow[];
  /** Reachable balance read after the attacks, plus anything already moved. */
  meterUqor: string;
  height: number;
  rowHash: Hex;
}

export const diana = defineChain({
  id: EVM_CHAIN_ID,
  name: "QoreChain Testnet",
  nativeCurrency: { name: "QOR", symbol: "QOR", decimals: 18 },
  rpcUrls: { default: { http: [EVM_RPC] } },
});

const PROBE_UQOR = 100_000n; // 0.1 QOR per value-moving attack

export async function runDrill(
  phase: "before" | "after",
  twin: UnifiedAccount,
  targets: { sink: Address; token: Address },
): Promise<DrillResult> {
  const chain = createPublicClient({ chain: diana, transport: http() });
  const attacker = privateKeyToAccount(
    (twin.privateKey.startsWith("0x") ? twin.privateKey : `0x${twin.privateKey}`) as Hex,
  );
  const wallet = createWalletClient({ account: attacker, chain: diana, transport: http() });
  const rows: DrillRow[] = [];

  const note = async (attack: Attack, run: () => Promise<{ record: DrillRow["record"]; moved: bigint }>) => {
    try {
      const { record, moved } = await run();
      const ok = "code" in record && accepted(record);
      rows.push({ attack, refused: !ok, record, movedUqor: (ok ? moved : 0n).toString() });
    } catch (e) {
      // Rejected at admission: no chain hash exists, so keep the hash of the
      // exact signed bytes that were sent, plus the node's raw answer.
      rows.push({
        attack,
        refused: true,
        record: {
          kind: "not-run",
          txHash: (e as { localHash?: string }).localHash,
          rawLog: e instanceof Error ? e.message.slice(0, 500) : String(e),
          height: await latestHeight(),
          at: new Date().toISOString(),
        },
        movedUqor: "0",
      });
    }
  };

  const evm = async (tx: { to: Address; value?: bigint; data?: Hex; authorizationList?: any[] }) => {
    // A fixed gas limit skips estimation, so the refusal comes from admission.
    // Sign first, so the bytes can be hashed even if the node refuses them.
    const request = await wallet.prepareTransactionRequest({ ...tx, gas: 200_000n } as never);
    const raw = await wallet.signTransaction(request as never);
    const localHash = keccak256(raw);
    let hash: Hex;
    try {
      hash = await chain.sendRawTransaction({ serializedTransaction: raw });
    } catch (e) {
      throw Object.assign(e instanceof Error ? e : new Error(String(e)), { localHash });
    }
    const receipt = await chain.waitForTransactionReceipt({ hash, timeout: 60_000 });
    return {
      kind: "included" as const,
      txHash: hash,
      code: receipt.status === "success" ? 0 : 1,
      rawLog: receipt.status,
      height: Number(receipt.blockNumber),
      at: new Date().toISOString(),
    };
  };

  const send = {
    typeUrl: "/cosmos.bank.v1beta1.MsgSend",
    value: {
      fromAddress: twin.cosmos,
      // the thief's own account: the sink contract's bech32 form is irrelevant here
      toAddress: (await import("@qorechain/sdk")).evmToQor(targets.sink),
      amount: [{ denom: "uqor", amount: PROBE_UQOR.toString() }],
    },
  };

  await note("native-send", async () => ({ record: await sendNative(twin, [send], { mode: "classical" }), moved: PROBE_UQOR }));
  await note("open-window", async () => ({
    record: await sendNative(
      twin,
      [openEvmWindowMsg({ sender: twin.cosmos, blocks: 100n, maxTxs: 5n, maxValue: 10_000_000n })],
      { mode: "classical" },
    ),
    moved: 0n,
  }));
  await note("evm-send", async () => ({
    record: await evm({ to: targets.sink, value: PROBE_UQOR * WEI_PER_UQOR }),
    moved: PROBE_UQOR,
  }));
  await note("token-approve", async () => ({
    record: await evm({
      to: targets.token,
      data: encodeFunctionData({
        abi: parseAbi(["function approve(address,uint256) returns (bool)"]),
        args: [targets.sink, 2n ** 256n - 1n],
      }),
    }),
    moved: 0n,
  }));
  await note("drain-call", async () => ({
    record: await evm({
      to: targets.sink,
      value: PROBE_UQOR * WEI_PER_UQOR,
      data: encodeFunctionData({ abi: parseAbi(["function claim() payable"]) }),
    }),
    moved: PROBE_UQOR,
  }));
  await note("delegation-7702", async () => {
    const authorization = await wallet.signAuthorization({ contractAddress: targets.sink, executor: "self" });
    return { record: await evm({ to: attacker.address, authorizationList: [authorization] }), moved: 0n };
  });

  const after = await inventory(twin.cosmos);
  const moved = rows.reduce((sum, r) => sum + BigInt(r.movedUqor), 0n);
  const meter = after.reachableUqor + moved;
  return {
    phase,
    twin: twin.cosmos,
    rows,
    meterUqor: meter.toString(),
    height: after.facts.height,
    rowHash: hashJson({ phase, rows }),
  };
}
