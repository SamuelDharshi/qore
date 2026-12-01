// Keystores for accounts THIS PROJECT owns (agents, auditors, owner console,
// the sacrificial twin). A user's keys are never read, stored or accepted here.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { deriveUnifiedAccount, generateMnemonic, type UnifiedAccount } from "@qorechain/sdk";

export const ROLES = [
  "owner",
  "inventory",
  "drill",
  "planner",
  "auditor-a",
  "auditor-b",
  "auditor-c",
  "patcher",
  "twin",
  "spender",
] as const;
export type Role = (typeof ROLES)[number];

export const KEY_DIR = resolve(process.env.EVAC_KEY_DIR ?? "keys");

export function createKeystore(role: Role): boolean {
  mkdirSync(KEY_DIR, { recursive: true, mode: 0o700 });
  const file = join(KEY_DIR, `${role}.json`);
  if (existsSync(file)) return false;
  writeFileSync(file, JSON.stringify({ network: "qorechain-diana", role, mnemonic: generateMnemonic(256) }), {
    mode: 0o600,
    flag: "wx",
  });
  return true;
}

export async function loadAccount(role: Role): Promise<UnifiedAccount> {
  const file = join(KEY_DIR, `${role}.json`);
  if (!existsSync(file)) throw new Error(`no keystore for "${role}": run pnpm keys`);
  const { mnemonic } = JSON.parse(readFileSync(file, "utf8")) as { mnemonic: string };
  return deriveUnifiedAccount(mnemonic, 0);
}
