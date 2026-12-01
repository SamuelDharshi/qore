// pnpm scan <qor1… | 0x…>   Read-only exposure report from the live testnet.
import { inventory } from "../packages/core/src/exposure.ts";
import { formatQor } from "../packages/core/src/net.ts";

const e = await inventory(process.argv[2] ?? "");
console.log(`${e.facts.address} (${e.facts.evm}) as of block #${e.facts.height}`);
console.log(`balance ${formatQor(e.facts.balanceUqor)} QOR, reachable ${formatQor(e.reachableUqor)} QOR`);
console.log(`basis: ${e.basis}`);
for (const f of e.findings) console.log(`  [${f.severity}] ${f.text}`);
