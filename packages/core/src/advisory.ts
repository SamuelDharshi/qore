// Turns an exposure scan into plain advice for the account's owner: how an
// attacker could get in, how serious it is, and what closes each path.
// Deterministic text; no model writes any of it.
import type { Exposure, Finding } from "./exposure.ts";
import { formatQor } from "./net.ts";

export type RiskLevel = "low" | "medium" | "high" | "critical";

export interface AttackPath {
  id: Finding["id"];
  severity: Finding["severity"];
  title: string;
  how: string;
  fix: string;
  /** True when the one-signature bundle closes it; false when it needs a step in the wallet. */
  closedByBundle: boolean;
}

export interface Advisory {
  level: RiskLevel;
  summary: string;
  paths: AttackPath[];
}

const PATHS: Record<Finding["id"], Pick<AttackPath, "title" | "how" | "fix" | "closedByBundle">> = {
  "no-pqc-key": {
    title: "Account takeover",
    how: "Anyone holding the classical key can register their own post-quantum key first and lock you out.",
    fix: "Register your own post-quantum key in QoreX now.",
    closedByBundle: false,
  },
  "unproven-key": {
    title: "Key not proven",
    how: "The registered key was never proven to belong to you, so its holder may not be you.",
    fix: "Register the key again with proof of possession.",
    closedByBundle: false,
  },
  "open-window": {
    title: "Drain through the EVM window",
    how: "While the window is open, EVM transactions signed with the classical key are accepted: sends, token approvals and drain calls.",
    fix: "Close the window.",
    closedByBundle: true,
  },
  "authz-grant": {
    title: "Spend through a grant",
    how: "The grantee can run the granted action from your account without your key.",
    fix: "Revoke the grant.",
    closedByBundle: true,
  },
  "fee-grant": {
    title: "Fee grant",
    how: "The grantee can spend your fee allowance.",
    fix: "Revoke the fee grant.",
    closedByBundle: true,
  },
  "delegation-consent": {
    title: "Delegation consent",
    how: "A live consent lets another contract's code be attached to your account (EIP-7702).",
    fix: "Clear the delegation.",
    closedByBundle: true,
  },
  "delegated-code": {
    title: "Account runs someone else's code",
    how: "That code can move your funds.",
    fix: "Clear the delegation.",
    closedByBundle: true,
  },
  "public-key-exposed": {
    title: "Public key is on chain",
    how: "A quantum computer running Shor's algorithm can turn a known public key into the private key.",
    fix: "Keep a post-quantum key registered, so a classical signature alone is refused.",
    closedByBundle: false,
  },
};

const ORDER: Record<Finding["severity"], number> = { critical: 0, high: 1, note: 2 };

export function advise(exposure: Exposure): Advisory {
  const paths: AttackPath[] = exposure.findings
    .map((f) => ({ id: f.id, severity: f.severity, ...PATHS[f.id] }))
    .sort((a, b) => ORDER[a.severity] - ORDER[b.severity]);

  const level: RiskLevel = paths.some((p) => p.severity === "critical")
    ? "critical"
    : paths.some((p) => p.severity === "high")
      ? "high"
      : paths.length
        ? "medium"
        : "low";

  const ways = paths.filter((p) => p.severity !== "note");
  const closable = ways.filter((p) => p.closedByBundle).length;
  const parts: string[] = [];
  if (!paths.length) {
    parts.push("No known way in. A classical key alone reaches nothing.");
  } else {
    parts.push(`${ways.length} way${ways.length === 1 ? "" : "s"} in.`);
    if (exposure.reachableUqor > 0n) parts.push(`Up to ${formatQor(exposure.reachableUqor)} QOR is reachable.`);
    if (closable) parts.push(`One signature closes ${closable}.`);
    const manual = ways.length - closable;
    if (manual > 0) parts.push(`${manual} need${manual === 1 ? "s" : ""} a step in your wallet.`);
  }
  return { level, summary: parts.join(" "), paths };
}
