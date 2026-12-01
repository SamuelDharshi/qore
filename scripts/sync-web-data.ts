// pnpm sync:web
// The web app bundles the deployment record and the last real drill, so a deployment
// needs nothing from outside apps/web. Run this after `pnpm deploy:testnet` or a new drill.
import { copyFileSync, existsSync } from "node:fs";

for (const name of ["diana.json", "drill.json"]) {
  const from = `deployments/${name}`;
  if (!existsSync(from)) {
    console.log(`skipped ${from} (not found)`);
    continue;
  }
  copyFileSync(from, `apps/web/data/${name}`);
  console.log(`copied ${from} -> apps/web/data/${name}`);
}
