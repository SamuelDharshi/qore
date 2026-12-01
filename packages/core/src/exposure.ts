// What a thief holding ONLY the classical (secp256k1) key of an account could
// reach. `computeExposure` is pure; `inventory` reads the chain, read-only.
import { fetchEvmDelegationConsent, fetchPqcStatus, bech32ToHex, evmToQor } from "@qorechain/sdk";
import { evmWindowStatus } from "@qorechain/evm";
import { REST, formatQor, latestHeight, rest } from "./net.ts";

const ZERO = /^(0x0{40})?$/;

export interface AccountFacts {
  address: string;
  evm: string;
  height: number;
  balanceUqor: bigint;
  pqc: { registered: boolean; possessionProven: boolean };
  window: {
    live: boolean;
    remainingValueUqor: bigint;
    remainingTxs: bigint;
    remainingBlocks: bigint;
    allowedTargets: string[];
    nativeOnly: boolean;
  };
  delegation: { consentLive: boolean; consentDelegate: string; currentDelegate: string };
  grants: { grantee: string; msgTypeUrl: string; expiration?: string }[];
  feeGrants: { grantee: string }[];
  /** The classical public key is already visible on chain (the account has transacted). */
  publicKeyExposed?: boolean;
}

export interface Finding {
  id: "no-pqc-key" | "public-key-exposed" | "unproven-key" | "open-window" | "authz-grant" | "fee-grant" | "delegation-consent" | "delegated-code";
  severity: "critical" | "high" | "note";
  text: string;
}

export interface Exposure {
  facts: AccountFacts;
  findings: Finding[];
  /** Upper bound on native QOR reachable with the classical key alone. */
  reachableUqor: bigint;
  /** How that number was derived, shown next to the meter. */
  basis: string;
}

export function computeExposure(f: AccountFacts): Exposure {
  const findings: Finding[] = [];
  let reachable = 0n;
  let basis = "A registered post-quantum key and no live EVM window: the classical key alone cannot move native QOR.";
  const add = (id: Finding["id"], severity: Finding["severity"], text: string) => findings.push({ id, severity, text });

  if (!f.pqc.registered) {
    add("no-pqc-key", "critical", "No post-quantum key is registered. A thief with the classical key can register their own first.");
    reachable = f.balanceUqor;
    basis = "No post-quantum key: treat the whole balance as reachable.";
  } else if (!f.pqc.possessionProven) {
    add("unproven-key", "high", "A post-quantum key is registered without proof of possession.");
  }
  if (f.publicKeyExposed) {
    if (!f.pqc.registered) {
      add("public-key-exposed", "high", "Its classical public key is already on chain, so a quantum computer could derive the private key.");
    } else {
      add("public-key-exposed", "note", "Its classical public key is on chain. A post-quantum key is registered, so a classical signature alone is refused.");
    }
  }
  if (f.window.live && f.window.remainingTxs > 0n) {
    const scope = f.window.allowedTargets.length
      ? `limited to ${f.window.allowedTargets.length} target(s)`
      : f.window.nativeOnly
        ? "native transfers only"
        : "any target";
    add("open-window", "critical", `An EVM window is open (${scope}): ${f.window.remainingTxs} tx, up to ${formatQor(f.window.remainingValueUqor)} QOR, ${f.window.remainingBlocks} blocks left.`);
    if (f.pqc.registered) {
      const cap = f.window.remainingValueUqor < f.balanceUqor ? f.window.remainingValueUqor : f.balanceUqor;
      reachable = cap;
      basis = "Open EVM window: the smaller of the balance and the window's remaining value (fees included).";
    }
  }
  for (const g of f.grants) {
    add("authz-grant", "high", `authz grant to ${g.grantee} for ${g.msgTypeUrl.split(".").pop()}. The grantee can act without your key.`);
  }
  for (const g of f.feeGrants) add("fee-grant", "note", `Fee grant to ${g.grantee}.`);
  if (f.delegation.consentLive) {
    add("delegation-consent", "high", `A live EIP-7702 consent names ${f.delegation.consentDelegate}.`);
  }
  if (!ZERO.test(f.delegation.currentDelegate)) {
    add("delegated-code", "critical", `The account currently runs delegated code from ${f.delegation.currentDelegate}.`);
    reachable = f.balanceUqor;
    basis = "Delegated code can move the balance: treat all of it as reachable.";
  }
  return { facts: f, findings, reachableUqor: reachable, basis };
}

/** Accepts a qor1 or 0x address of the same unified account. */
export function normaliseAddress(input: unknown): { cosmos: string; evm: string } {
  if (typeof input !== "string") throw new Error("expected a qor1… or 0x… account address");
  const value = input.trim();
  if (/^0x[0-9a-fA-F]{40}$/.test(value)) return { cosmos: evmToQor(value), evm: value.toLowerCase() };
  if (/^qor1[a-z0-9]{38}$/.test(value)) return { cosmos: value, evm: bech32ToHex(value).toLowerCase() };
  throw new Error("expected a qor1… or 0x… account address");
}

export async function inventory(input: string): Promise<Exposure> {
  const { cosmos, evm } = normaliseAddress(input);
  const [height, balances, pqc, window, delegation, grants, feeGrants, account] = await Promise.all([
    latestHeight(),
    rest<{ balances: { denom: string; amount: string }[] }>(`/cosmos/bank/v1beta1/balances/${cosmos}`),
    fetchPqcStatus({ rest: REST, address: cosmos }),
    evmWindowStatus({ rest: REST, address: cosmos }),
    fetchEvmDelegationConsent({ rest: REST, address: cosmos }),
    rest<{ grants: { grantee: string; authorization: { msg?: string; "@type": string }; expiration?: string }[] }>(
      `/cosmos/authz/v1beta1/grants/granter/${cosmos}?pagination.limit=100`,
    ),
    rest<{ allowances: { grantee: string }[] }>(`/cosmos/feegrant/v1beta1/issued/${cosmos}?pagination.limit=100`),
    rest<{ account: { pub_key?: unknown; base_account?: { pub_key?: unknown } } }>(`/cosmos/auth/v1beta1/accounts/${cosmos}`),
  ]);
  const w = window as unknown as Record<string, unknown>;
  const big = (v: unknown) => BigInt((v as string | number | bigint | undefined) ?? 0);
  return computeExposure({
    address: cosmos,
    evm,
    height,
    balanceUqor: BigInt(balances?.balances.find((b) => b.denom === "uqor")?.amount ?? "0"),
    pqc: { registered: pqc.registered, possessionProven: pqc.possessionProven === true },
    window: {
      live: w.live === true,
      remainingValueUqor: big(w.remainingValue),
      remainingTxs: big(w.remainingTxs),
      remainingBlocks: big(w.remainingBlocks),
      allowedTargets: (w.allowedTargets as string[] | undefined) ?? [],
      nativeOnly: w.nativeOnly === true,
    },
    delegation: {
      consentLive: delegation.live,
      consentDelegate: delegation.delegate,
      currentDelegate: delegation.currentDelegate,
    },
    grants: (grants?.grants ?? []).map((g) => ({
      grantee: g.grantee,
      // GenericAuthorization names its msg; typed authorizations imply theirs.
      msgTypeUrl:
        g.authorization.msg ??
        (g.authorization["@type"].endsWith("SendAuthorization")
          ? "/cosmos.bank.v1beta1.MsgSend"
          : g.authorization["@type"]),
      expiration: g.expiration,
    })),
    feeGrants: (feeGrants?.allowances ?? []).map((a) => ({ grantee: a.grantee })),
    publicKeyExposed: !!(account?.account.pub_key ?? account?.account.base_account?.pub_key),
  });
}
