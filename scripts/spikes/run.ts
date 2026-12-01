// pnpm spike s1 | s2 | s3 | s5 | s6 | s7        (S4 is manual: see docs/TODO_HUMAN.md)
// Every result, pass or fail, is appended to docs/EVIDENCE.md.
import { appendFileSync, readFileSync } from "node:fs";
import { createPrivateKey, createPublicKey, randomBytes, sign as edSign } from "node:crypto";
import {
  abstractaccount,
  buildPhantomExecuteCosmos,
  fetchAuthNonce,
  generatePqcKeypair,
  linkAuthenticatorMsgs,
  openEvmWindowMsg,
  signAuthenticatorLinkEd25519,
} from "@qorechain/sdk";
import { evmWindowCost } from "@qorechain/evm";
import { decodeFunctionResult, encodeAbiParameters, encodeDeployData, encodeFunctionData, parseAbi, toHex, type Hex } from "viem";
import { CHAIN_ID, REST, latestHeight, rest } from "../../packages/core/src/net.ts";
import { loadAccount } from "../../packages/core/src/keys.ts";
import { accepted, sendNative } from "../../packages/core/src/tx.ts";
import { deployment, publicClient, walletFor } from "../../packages/core/src/ledger.ts";
import { hex, signMessage } from "../../packages/core/src/orders.ts";
import { mirrorTwin } from "../../packages/core/src/twin.ts";

async function record(spike: string, result: "PASS" | "FAIL", detail: string) {
  const line = `| ${spike} | ${result} | ${detail.replace(/[|\n]/g, " ")} | ${await latestHeight()} | ${new Date().toISOString()} |\n`;
  appendFileSync("docs/EVIDENCE.md", line);
  console.log(line.trim());
}

const send = (from: string, to: string, uqor: bigint) => ({
  typeUrl: "/cosmos.bank.v1beta1.MsgSend",
  value: { fromAddress: from, toAddress: to, amount: [{ denom: "uqor", amount: uqor.toString() }] },
});

const need = () => {
  const d = deployment();
  if (!d) throw new Error("deploy first: pnpm deploy:testnet");
  return d;
};

const spikes: Record<string, () => Promise<void>> = {
  /** pqcVerify: true, false, gas, layout. Read-only, needs no funds. */
  async s1() {
    const chain = publicClient();
    const abi = parseAbi(["function pqcVerify(bytes pubkey, bytes signature, bytes message) view returns (bool)"]);
    const key = generatePqcKeypair();
    const message = toHex("EVAC/1 spike S1");
    const signature = signMessage(key.secretKey, message);
    const to = "0x0000000000000000000000000000000000000a01";
    const results: boolean[] = [];
    let gas = 0n;
    for (const m of [message, toHex("EVAC/1 spike S1 tampered")]) {
      const data = encodeFunctionData({ abi, functionName: "pqcVerify", args: [hex(key.publicKey), signature, m] });
      const r = await chain.call({ to, data });
      results.push(r.data ? decodeFunctionResult({ abi, functionName: "pqcVerify", data: r.data }) : false);
      gas = await chain.estimateGas({ to, data });
    }
    const ok = results[0] === true && results[1] === false;
    await record(
      "S1 (eth_call, not yet from a contract)",
      ok ? "PASS" : "FAIL",
      `good=${results[0]} tampered=${results[1]} gas=${gas}; layout pqcVerify(bytes pubkey[2592], bytes sig[4627], bytes message)`,
    );
  },

  /** A spending rule refuses an overspend with code 5. */
  async s2() {
    const owner = await loadAccount("spender");
    const relayer = await loadAccount("planner");
    const seed = randomBytes(32);
    const secret = createPrivateKey({
      key: Buffer.concat([Buffer.from("302e020100300506032b657004220420", "hex"), seed]),
      format: "der",
      type: "pkcs8",
    });
    const publicKey = Uint8Array.from(createPublicKey(secret).export({ format: "der", type: "spki" }).subarray(-32));
    const wallet = {
      publicKey,
      async signMessage(m: Uint8Array) {
        return { signature: Uint8Array.from(edSign(null, m, secret)) };
      },
    };
    const proof = signAuthenticatorLinkEd25519({ chainId: CHAIN_ID, account: owner.cosmos, privateKey: seed });
    const link = await sendNative(
      owner,
      linkAuthenticatorMsgs({
        owner: owner.cosmos,
        chainId: CHAIN_ID,
        ...proof,
        permissions: ["send"],
        expiryUnix: Math.floor(Date.now() / 1000) + 3600,
        label: "evac crew allowance",
        spendingRule: { id: "crew", enabled: true, perTxLimit: "200000", dailyLimit: "500000", allowedDenoms: ["uqor"] },
      }),
    );
    if (!accepted(link)) return record("S2", "FAIL", `link refused code ${link.code} ${link.rawLog} ${link.txHash}`);

    const pay = async (amount: bigint) => {
      const { nonce } = await fetchAuthNonce({ rest: REST, address: owner.cosmos, pubkey: publicKey });
      const msg = await buildPhantomExecuteCosmos({
        wallet: wallet as never,
        relayer: relayer.cosmos,
        chainId: CHAIN_ID,
        account: owner.cosmos,
        to: relayer.cosmos,
        amount: `${amount}uqor`,
        nonce,
      });
      const r = await sendNative(relayer, [msg]);
      // The chain reports a refused spend as an event inside an included, code-0
      // transaction, not as a transaction-level error code.
      const tx = await rest<{ tx_response: { events: { type: string; attributes: { key: string; value: string }[] }[] } }>(
        `/cosmos/tx/v1beta1/txs/${r.txHash}`,
      ).catch(() => undefined);
      const failed = tx?.tx_response.events.find((e) => e.type === "abstractaccount_execution_failed");
      const reason = failed?.attributes.find((a) => a.key === "reason")?.value ?? "";
      return { ...r, executionFailed: !!failed, reason };
    };
    const good = await pay(100_000n);
    const over = await pay(900_000n);
    const ok = accepted(good) && !good.executionFailed && over.executionFailed && /spending limit exceeded/.test(over.reason);
    await record(
      "S2",
      ok ? "PASS" : "FAIL",
      `link ${link.txHash}; allowed ${good.txHash} code ${good.code}; overspend ${over.txHash} ${over.kind} code ${over.code} ${over.reason || over.rawLog}`,
    );
  },

  /** A scoped window refuses a non-target and allows a create via the factory. */
  async s3() {
    const d = need();
    // The patcher, so this spike's short window never replaces the planner's.
    const account = await loadAccount("patcher");
    const opened = await sendNative(account, [
      openEvmWindowMsg({
        sender: account.cosmos,
        blocks: 600n,
        maxTxs: 8n,
        maxValue: evmWindowCost({ gas: 3_000_000n, maxFeePerGas: 250_000_000_000n }) * 8n,
        allowedTargets: [d.ledger, d.factory],
      }),
    ]);
    if (!accepted(opened)) return record("S3", "FAIL", `window refused: ${opened.rawLog}`);
    const wallet = walletFor(account);
    let outside = "NOT refused";
    try {
      const hash = await wallet.sendTransaction({ to: d.sink, value: 0n, gas: 100_000n });
      const r = await publicClient().waitForTransactionReceipt({ hash, timeout: 45_000 });
      outside = `${r.status === "success" ? "NOT refused" : "refused in block"} ${hash}`;
    } catch (e) {
      outside = `refused: ${e instanceof Error ? e.message.split("\n").slice(0, 3).join(" ") : e}`;
    }
    const vault = JSON.parse(readFileSync("contracts/out/GuardedVault.sol/GuardedVault.json", "utf8"));
    const initCode = encodeDeployData({ abi: vault.abi, bytecode: vault.bytecode.object as Hex, args: [account.evm] });
    const hash = await wallet.writeContract({
      address: d.factory,
      abi: parseAbi(["function deploy(bytes32 salt, bytes initCode) returns (address)"]),
      functionName: "deploy",
      args: [toHex(randomBytes(32)), initCode],
      gas: 2_500_000n,
    });
    const receipt = await publicClient().waitForTransactionReceipt({ hash });
    const ok = receipt.status === "success" && outside.startsWith("refused");
    await record("S3", ok ? "PASS" : "FAIL", `window ${opened.txHash}; outside target ${outside}; factory create ${receipt.status} ${hash}`);
  },

  /** Give the twin the weaknesses the "before" drill is meant to show. */
  async s5() {
    const twin = await loadAccount("twin");
    const r = await mirrorTwin(
      twin,
      {
        window: { live: true, remainingValueUqor: 0n, remainingTxs: 0n, remainingBlocks: 0n, allowedTargets: [], nativeOnly: false },
        grants: [{ grantee: "", msgTypeUrl: "/cosmos.bank.v1beta1.MsgSend" }],
      },
      need().sink,
    );
    await record("S5", r ? "PASS" : "FAIL", `twin ${twin.cosmos}: window + authz grant ${r?.txHash}`);
  },

  /** Can a smart account be created? Needed, with a verified way to get funds
   *  back out, before the product ever moves funds into one. */
  async s7() {
    const owner = await loadAccount("spender");
    const created = await sendNative(owner, [
      abstractaccount.createAbstractAccount({ owner: owner.cosmos, accountType: "session_based" }),
    ]);
    if (!accepted(created)) return record("S7", "FAIL", `create code ${created.code} ${created.rawLog} ${created.txHash}`);
    const tx = await rest<{ tx_response: { events: unknown[] } }>(`/cosmos/tx/v1beta1/txs/${created.txHash}`);
    await record(
      "S7 (create only; withdrawal path unverified)",
      "PASS",
      `create ${created.txHash}; events ${JSON.stringify(tx?.tx_response.events).slice(0, 600)}`,
    );
  },

  /** Do refused transactions reach a block, or stop at admission? */
  async s6() {
    const twin = await loadAccount("twin");
    const other = await loadAccount("drill");
    const r = await sendNative(twin, [send(twin.cosmos, other.cosmos, 1n)], { mode: "classical" });
    const refused = !accepted(r);
    await record("S6", refused ? "PASS" : "FAIL", `classical-only send: ${r.kind} code ${r.code} tx-bytes-hash ${r.txHash} ${r.rawLog}`);
  },
};

const name = process.argv[2] ?? "";
if (!spikes[name]) throw new Error(`use: pnpm spike ${Object.keys(spikes).join(" | ")}`);
try {
  await spikes[name]!();
} catch (e) {
  await record(name.toUpperCase(), "FAIL", e instanceof Error ? e.message.split("\n")[0]! : String(e));
  process.exitCode = 1;
}
