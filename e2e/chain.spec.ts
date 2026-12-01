import { existsSync, readFileSync } from "node:fs";
import { createPublicClient, http, parseAbi } from "viem";
import { test, expect, rest, rpc, receipt, deployments, readJson, EVM_RPC, REFUSED_TOPIC } from "./helpers";

const ledgerAbi = parseAbi([
  "function auditors(uint256) view returns (address)",
  "function isCrew(address) view returns (bool)",
  "function adminNonce() view returns (uint64)",
]);
const client = createPublicClient({ transport: http(EVM_RPC) });

test.describe("CHN: the deployed system on QoreChain", () => {
  test("CHN-01 the contracts are deployed on chain id 9800", async () => {
    const d = deployments();
    expect(parseInt(await rpc("eth_chainId"), 16)).toBe(9800);
    expect(d.chainId).toBe(9800);
    for (const address of [d.ledger, d.factory]) {
      const code = await rpc<string>("eth_getCode", [address, "latest"]);
      expect(code.length, `${address} has no code`).toBeGreaterThan(100);
    }
  });

  test("CHN-02 the ledger's auditors and crew are the project's accounts", async () => {
    test.skip(!existsSync("keys/public.json"), "needs keys/public.json from `pnpm keys`");
    const d = deployments();
    const accounts = readJson<Record<string, { evm: string }>>("keys/public.json");
    for (const [i, role] of ["auditor-a", "auditor-b", "auditor-c"].entries()) {
      const set = await client.readContract({ address: d.ledger as `0x${string}`, abi: ledgerAbi, functionName: "auditors", args: [BigInt(i)] });
      expect(set.toLowerCase()).toBe(accounts[role]!.evm.toLowerCase());
    }
    for (const [role, expected] of [["planner", true], ["inventory", true], ["drill", true], ["owner", false], ["twin", false]] as const) {
      const crew = await client.readContract({ address: d.ledger as `0x${string}`, abi: ledgerAbi, functionName: "isCrew", args: [accounts[role]!.evm as `0x${string}`] });
      expect(crew, `${role} crew flag`).toBe(expected);
    }
    // three crew keys and one auditor set, each an ML-DSA-87 signed admin action
    expect(await client.readContract({ address: d.ledger as `0x${string}`, abi: ledgerAbi, functionName: "adminNonce" })).toBe(4n);
  });

  test("CHN-03 every project account has a registered post-quantum key with proven possession", async () => {
    test.skip(!existsSync("keys/public.json"), "needs keys/public.json from `pnpm keys`");
    const accounts = readJson<Record<string, { cosmos: string }>>("keys/public.json");
    for (const [role, a] of Object.entries(accounts)) {
      const res = await rest(`/qorechain/pqc/v1/account/${a.cosmos}`);
      expect(res?.found, `${role} has no registered key`).toBe(true);
      expect(res.account.possession_proven, `${role} possession`).toBe(true);
      expect(res.account.algorithm_id, `${role} algorithm`).toBe(1); // ML-DSA-87
    }
  });

  test("CHN-04 every deployment transaction succeeded", async () => {
    for (const [name, hash] of Object.entries(deployments().transactions)) {
      if (hash.startsWith("0x")) {
        expect((await receipt(hash)).status, name).toBe("0x1");
      } else {
        const tx = await rest(`/cosmos/tx/v1beta1/txs/${hash}`);
        expect(tx?.tx_response.code, name).toBe(0);
      }
    }
  });

  test("CHN-05 every recorded on-chain test carries the reason the report claims", async () => {
    const report = readFileSync("docs/ONCHAIN_TESTS.md", "utf8");
    const rows = [...report.matchAll(/\| PASS \((accepted|refused, reason (\d+))\) \| \[[^\]]+\]\(https:\/\/explore\.qore\.network\/tx\/(0x[0-9a-f]{64})\)/g)];
    expect(rows.length).toBe(10);
    for (const [, outcome, reason, hash] of rows) {
      const r = await receipt(hash!);
      expect(r.status).toBe("0x1");
      const refused = r.logs.find((l: any) => l.topics[0] === REFUSED_TOPIC);
      if (outcome === "accepted") {
        expect(refused, `${hash} should have been accepted`).toBeUndefined();
        expect(r.logs.length).toBeGreaterThan(0);
      } else {
        expect(refused, `${hash} should have been refused`).toBeTruthy();
        expect(parseInt(refused.data, 16)).toBe(Number(reason));
      }
    }
  });
});

test("CHN-06 the crew can pay for its transactions", async () => {
  test.skip(!existsSync("keys/public.json"), "needs keys/public.json from `pnpm keys`");
  const accounts = readJson<Record<string, { cosmos: string }>>("keys/public.json");
  // each ledger call reserves its maximum gas cost up front, so a near-empty account fails
  for (const role of ["planner", "inventory", "drill", "patcher"]) {
    const res = await rest(`/cosmos/bank/v1beta1/balances/${accounts[role]!.cosmos}`);
    const uqor = BigInt(res?.balances?.find((b: any) => b.denom === "uqor")?.amount ?? "0");
    expect(uqor >= 2_000_000n, `${role} holds only ${Number(uqor) / 1e6} QOR; fund it with pnpm register`).toBe(true);
  }
  const health = await (await fetch(`${process.env.E2E_BASE_URL ?? "http://localhost:3000"}/api/health`)).json();
  expect(health.lowFunds, "the orchestrator reports no low crew balance").toEqual([]);
});

test("CHN-07 every crew window is live with room for several runs", async () => {
  test.skip(!existsSync("keys/public.json"), "needs keys/public.json from `pnpm keys`");
  const accounts = readJson<Record<string, { cosmos: string }>>("keys/public.json");
  const d = deployments();
  for (const role of ["planner", "inventory", "drill", "patcher"]) {
    const w = await rest(`/qorechain/pqc/v1/evm_window/${accounts[role]!.cosmos}`);
    expect(w?.live, `${role} has no live window; open one with pnpm window ${role} scoped`).toBe(true);
    // a run spends about six transactions
    expect(Number(w.remaining_txs), `${role} window is nearly used up`).toBeGreaterThanOrEqual(12);
    // the window may reach only the ledger and the factory
    expect([...w.allowed_targets].map((t: string) => t.toLowerCase()).sort()).toEqual([d.ledger, d.factory].sort());
  }
  const health = await (await fetch(`${process.env.E2E_BASE_URL ?? "http://localhost:3000"}/api/health`)).json();
  expect(health.lowWindow).toEqual([]);
});
