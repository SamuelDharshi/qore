import { existsSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";

// Removes the data the suite created in the real store: the run files the
// orchestrator wrote, and any QoreScan output left from this session.
// (Transactions on the public testnet cannot be deleted; the suite only
// sends any when E2E_ALLOW_CHAIN_WRITES=1, and only from project-owned accounts.)
export default async function teardown() {
  if (!existsSync("e2e/.state.json")) return;
  const state = JSON.parse(readFileSync("e2e/.state.json", "utf8")) as { startedAt: number; runs: string[] };
  let removed = 0;
  for (const id of new Set(state.runs)) {
    const file = join("runs", `${id}.json`);
    if (existsSync(file)) {
      rmSync(file);
      removed++;
    }
  }
  const cbom = join("runs", "cbom");
  if (existsSync(cbom)) {
    for (const f of readdirSync(cbom)) {
      const p = join(cbom, f);
      if (statSync(p).mtimeMs >= state.startedAt) rmSync(p, { force: true });
    }
  }
  rmSync("e2e/.state.json", { force: true });
  console.log(`e2e cleanup: removed ${removed} run file(s) created by the suite`);
}
