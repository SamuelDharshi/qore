// Create keystores for the accounts this project owns, and print their public
// addresses. Mnemonics are written to keys/ (git-ignored) and never printed.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { KEY_DIR, ROLES, createKeystore, loadAccount } from "../packages/core/src/keys.ts";
import { hex } from "../packages/core/src/orders.ts";

const directory: Record<string, unknown> = {};
for (const role of ROLES) {
  const created = createKeystore(role);
  const a = await loadAccount(role);
  directory[role] = { evm: a.evm, cosmos: a.cosmos, pubkey: hex(a.pqc.publicKey) };
  console.log(`${role.padEnd(10)} ${a.cosmos}  ${a.evm}${created ? "  (new)" : ""}`);
}
writeFileSync(join(KEY_DIR, "public.json"), JSON.stringify(directory, null, 1));
console.log(`\nFund ONLY the owner address from https://dashboard.qorechain.io/faucet, then: pnpm register`);
