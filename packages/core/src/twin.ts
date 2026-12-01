// The twin is a sacrificial account this project owns. Before the first drill it
// is given the same KINDS of weakness as the user's account; before the second
// it gets the same fix bundle the user was offered, signed hybrid with its own
// keys. Its balance and counterparties are not the user's.
import { authz, evmToQor, openEvmWindowMsg, qorechainRegistry, type UnifiedAccount } from "@qorechain/sdk";
import type { EncodeObject } from "@cosmjs/proto-signing";
import { evmWindowCost } from "@qorechain/evm";
import type { Address } from "viem";
import { buildBundle } from "./bundle.ts";
import { inventory, type AccountFacts } from "./exposure.ts";
import { accepted, sendNative, type TxRecord } from "./tx.ts";

/** protobuf GenericAuthorization { string msg = 1 } */
function genericAuthorization(msgTypeUrl: string) {
  const msg = Buffer.from(msgTypeUrl);
  if (msg.length > 127) throw new Error("type url too long");
  return {
    typeUrl: "/cosmos.authz.v1beta1.GenericAuthorization",
    value: Uint8Array.from([10, msg.length, ...msg]),
  };
}

export async function mirrorTwin(
  twin: UnifiedAccount,
  like: Pick<AccountFacts, "window" | "grants">,
  sink: Address,
): Promise<TxRecord | null> {
  const messages: EncodeObject[] = [];
  if (like.window.live) {
    messages.push(
      openEvmWindowMsg({
        sender: twin.cosmos,
        blocks: 17280n,
        maxTxs: 20n,
        maxValue: evmWindowCost({ gas: 200_000n, maxFeePerGas: 250_000_000_000n }) * 20n,
      }),
    );
  }
  for (const type of [...new Set(like.grants.map((g) => g.msgTypeUrl))].slice(0, 8)) {
    messages.push(
      authz.grant({
        granter: twin.cosmos,
        grantee: evmToQor(sink),
        grant: {
          authorization: genericAuthorization(type),
          expiration: { seconds: BigInt(Math.floor(Date.now() / 1000) + 86400), nanos: 0 },
        },
      }),
    );
  }
  if (!messages.length) return null;
  const record = await sendNative(twin, messages, { gas: 1_500_000 });
  if (!accepted(record)) throw new Error(`could not prepare the twin: ${record.rawLog}`);
  return record;
}

export async function hardenTwin(twin: UnifiedAccount): Promise<TxRecord | null> {
  // No destination: the twin keeps its funds, so "refused" is due to the fixes
  // and not to the account being empty.
  const bundle = buildBundle(await inventory(twin.cosmos), null);
  if (!bundle.messages.length) return null;
  const registry = qorechainRegistry();
  const messages = bundle.messages.map((m) => ({
    typeUrl: m.typeUrl,
    value: registry.decode({ typeUrl: m.typeUrl, value: Buffer.from(m.value, "base64") }),
  }));
  const record = await sendNative(twin, messages, { gas: 1_500_000 });
  if (!accepted(record)) throw new Error(`could not harden the twin: ${record.rawLog}`);
  return record;
}
