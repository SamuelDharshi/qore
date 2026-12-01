// The one bundle the user signs in QoreX. Built deterministically from the
// exposure facts: no model output ever becomes a message field except the
// destination address, and that is checked by policy, auditors and the ledger.
import { authz, closeEvmWindowMsg, feegrant, pqcMsg, qorechainRegistry } from "@qorechain/sdk";
import type { EncodeObject } from "@cosmjs/proto-signing";
import type { Hex } from "viem";
import type { Exposure } from "./exposure.ts";
import { CHAIN_ID, formatQor } from "./net.ts";
import { hashJson } from "./orders.ts";

export const MAX_MESSAGES = 32;
/** Left on the source account so the bundle's own fee is covered. */
export const FEE_RESERVE_UQOR = 1_000_000n;

export const TYPE = {
  close: "/qorechain.pqc.v1.MsgCloseEVMWindow",
  revoke: "/cosmos.authz.v1beta1.MsgRevoke",
  revokeFee: "/cosmos.feegrant.v1beta1.MsgRevokeAllowance",
  clearDelegation: "/qorechain.pqc.v1.MsgClearEVMDelegation",
  send: "/cosmos.bank.v1beta1.MsgSend",
} as const;

export interface BundleMessage {
  typeUrl: string;
  /** Protobuf bytes, base64: exactly what QoreX is asked to sign. */
  value: string;
  summary: string;
}

export interface Destination {
  address: string;
  evm: string;
  possessionProven: boolean;
}

export interface Bundle {
  chainId: string;
  owner: string;
  destination: Destination | null;
  amountUqor: string;
  messages: BundleMessage[];
  /** Steps QoreX cannot do from a dApp. */
  manual: string[];
  planHash: Hex;
}

export function planHashOf(b: Pick<Bundle, "chainId" | "owner" | "messages" | "destination">): Hex {
  return hashJson({
    chainId: b.chainId,
    owner: b.owner,
    destination: b.destination?.address ?? null,
    messages: b.messages.map((m) => [m.typeUrl, m.value]),
  });
}

export function buildBundle(exposure: Exposure, destination: Destination | null): Bundle {
  const f = exposure.facts;
  const messages: BundleMessage[] = [];
  const manual: string[] = [];
  const push = (msg: EncodeObject, summary: string) =>
    messages.push({
      typeUrl: msg.typeUrl,
      value: Buffer.from(qorechainRegistry().encode(msg)).toString("base64"),
      summary,
    });

  if (!f.pqc.registered || !f.pqc.possessionProven) {
    // QoreX refuses key-management messages from dApps by design.
    manual.push("Register (or prove) your ML-DSA-87 key inside the QoreX wallet BEFORE signing this bundle.");
  }
  if (f.window.live) push(closeEvmWindowMsg(f.address), "Close the open EVM window");
  for (const g of f.grants) {
    push(
      authz.revoke({ granter: f.address, grantee: g.grantee, msgTypeUrl: g.msgTypeUrl }),
      `Revoke ${g.msgTypeUrl.split(".").pop()} grant to ${g.grantee}`,
    );
  }
  for (const g of f.feeGrants) {
    push(feegrant.revoke({ granter: f.address, grantee: g.grantee }), `Revoke fee grant to ${g.grantee}`);
  }
  if (f.delegation.consentLive || /[1-9a-fA-F]/.test(f.delegation.currentDelegate.slice(2))) {
    push(pqcMsg.clearEvmDelegation({ sender: f.address }), "Clear the EIP-7702 delegation");
  }
  let amount = 0n;
  if (destination) {
    amount = f.balanceUqor > FEE_RESERVE_UQOR ? f.balanceUqor - FEE_RESERVE_UQOR : 0n;
    if (amount > 0n) {
      push(
        {
          typeUrl: TYPE.send,
          value: {
            fromAddress: f.address,
            toAddress: destination.address,
            amount: [{ denom: "uqor", amount: amount.toString() }],
          },
        },
        `Send ${formatQor(amount)} QOR to ${destination.address}`,
      );
    }
  }
  if (messages.length > MAX_MESSAGES) {
    manual.push(`${messages.length - MAX_MESSAGES} more messages need a second bundle after this one.`);
    // Keep the transfer: drop revocations from the middle, not the end.
    const send = messages.filter((m) => m.typeUrl === TYPE.send);
    messages.splice(MAX_MESSAGES - send.length, Infinity, ...send);
  }
  const body = { chainId: CHAIN_ID, owner: f.address, destination, messages };
  return { ...body, amountUqor: amount.toString(), manual, planHash: planHashOf(body) };
}
