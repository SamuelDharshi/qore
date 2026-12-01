import { mkdirSync, writeFileSync } from "node:fs";

// Records what the suite creates so the teardown can remove exactly that.
export default async function setup() {
  mkdirSync("e2e", { recursive: true });
  writeFileSync("e2e/.state.json", JSON.stringify({ startedAt: Date.now(), runs: [] }));
  const base = process.env.E2E_BASE_URL ?? "http://localhost:3000";
  const health = await fetch(`${base}/api/health`).catch(() => undefined);
  if (!health?.ok) {
    throw new Error(`The crew is not reachable at ${base}/api/health. Start it with: pnpm agents`);
  }
}
