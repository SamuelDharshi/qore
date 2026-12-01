// Keystores for accounts THIS PROJECT owns (agents, auditors, owner console,
// the sacrificial twin). A user's keys are never read, stored or accepted here.
//
// Two sources, never mixed:
//   keys/<role>.json   local development (git-ignored)
//   EVAC_KEYS_B64      a hosted server: base64 of {"<role>": "<mnemonic>", ...}, kept as a
//                      secret environment variable so nothing secret is written to disk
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

/** True when the keys come from the EVAC_KEYS_B64 secret rather than from files. */
export const keysFromEnv = (): boolean => !!process.env.EVAC_KEYS_B64?.trim();

/** The roles present in EVAC_KEYS_B64 (empty when keys come from files). */
export function envRoles(): Role[] {
  return Object.keys(envKeys() ?? {}) as Role[];
}

function envKeys(): Record<string, string> | null {
  const raw = process.env.EVAC_KEYS_B64?.trim();
  if (!raw) return null;
  try {
    return JSON.parse(Buffer.from(raw, "base64").toString("utf8")) as Record<string, string>;
  } catch {
    throw new Error("EVAC_KEYS_B64 is not valid base64 JSON");
  }
}

const cache = new Map<Role, Promise<UnifiedAccount>>();

async function derive(role: Role): Promise<UnifiedAccount> {
  const fromEnv = envKeys();
  if (fromEnv) {
    const mnemonic = fromEnv[role];
    if (!mnemonic) throw new Error(`no key for "${role}" in EVAC_KEYS_B64`);
    return deriveUnifiedAccount(mnemonic, 0);
  }
  const file = join(KEY_DIR, `${role}.json`);
  if (!existsSync(file)) throw new Error(`no keystore for "${role}": run pnpm keys`);
  const { mnemonic } = JSON.parse(readFileSync(file, "utf8")) as { mnemonic: string };
  return deriveUnifiedAccount(mnemonic, 0);
}

export function loadAccount(role: Role): Promise<UnifiedAccount> {
  let account = cache.get(role);
  if (!account) {
    account = derive(role);
    cache.set(role, account);
    account.catch(() => cache.delete(role)); // do not remember a failure
  }
  return account;
}
